import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { maxPolarAngle, poseOf, type CameraPose, type CameraView } from './cameraViews';
import { FaintSole } from './faintSole';
import { createLeatherMaterial, finishKey, type LeatherMaterial } from './leatherMaterial';
import { installShoeShader } from './leatherShader';
import { LeatherTextures } from './leatherTextures';
import { loadShoe, type LoadedShoe } from './loadShoe';
import { LIGHT_COLOR, PartHighlight } from './partHighlight';
import { BuiltSole, type SoleMarks } from './sole/builtSole';
import { SOLE_PARTS, type SoleChoice } from './sole/soleData';
import { FLOOR_Y, Studio } from './studio';
import { softNeutralToneMapping } from './toneMapping';
import { Thread } from './thread';
import type { PartFinish, ShoeLight, ShoeModel, Vec3 } from './types';

/** Pixels of the stage covered by controls: the shoe is framed in the rest. */
export interface StageInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface StageEvents {
  /** Download of the model, 0–1. */
  onProgress?: (share: number) => void;
  onPick?: (part: string) => void;
  /** The user turned the shoe: no view button is right any more. */
  onTurned?: () => void;
  /** After every picture: where points of the shoe lie on the stage, in pixels. */
  onFrame?: (project: Projector) => void;
  /** The browser took the graphics context away (driver reset, too little memory). */
  onLost?: () => void;
}

/** A picture of the shoe for the order. */
export interface Snapshot {
  canvas: HTMLCanvasElement;
  /** A place on every part for its number, in % of the picture from the top left; hidden parts are left out. */
  spots: Record<string, { x: number; y: number }>;
}

/** The browser draws without a graphics chip: the processor would have to do all the work. */
export class SlowGraphicsError extends Error {}
/** The browser shows no 3D at all. */
export class NoGraphicsError extends Error {}

/** Pixel position of a point of the shoe; `onUpper`: it moves with the upper when the sole changes. */
export type Projector = (point: Vec3, onUpper?: boolean) => { x: number; y: number };

const FOV = 33;
const GLIDE_MS = 700;
/** Pixels of one picture: while the shoe turns, and once it stands still. */
const MOVING_PIXELS = 1.1e6;
const STILL_PIXELS = 2.4e6;
/** Resolutions while the shoe turns, from sharp to coarse; a slow graphics chip steps down. */
const MOVING_RATIOS = [1.25, 1, 0.75, 0.55];
/** A frame longer than this (ms) counts as slow; so many slow ones in a row step the resolution down. */
const SLOW_FRAME = 34;
const SLOW_FRAMES = 6;
/** Nothing moved for so long (ms): time for the sharp picture. */
const SETTLE_MS = 90;
/** Resolution where the processor draws: a picture takes it up to a second. */
const CAREFUL_RATIO = 0.75;
/** Changes of the sole that follow each other faster than this (ms) are a slider being dragged. */
const SLIDE_MS = 250;
/** The camera moved less than this (squared, scene units): it stands still. */
const STILL = 1e-12;
/** The floor under a sole just built lies this much (scene units, about 1 cm) off the one the view was made for. */
const FLOOR_MOVED = 0.08;
/** Pressed and moved up to this far (px) is still a click. */
const CLICK = 5;
/** Seen from no more than this (degrees) beside its own view, a place still counts as in sight. */
const IN_SIGHT = 60;
/** Parts of the shoe that are no leather. */
const NO_LEATHER = new Set([...SOLE_PARTS, 'laces', 'eyelets', 'lining']);
type Change = 'leathers' | 'sole' | 'faint' | 'thread';
/** So long (ms) the order's picture waits for a leather or sole just picked. */
const PICTURE_WAIT = 3000;

/** Drawn by the processor. Not every browser admits it (`failIfMajorPerformanceCaveat`): the name tells, too. */
function isSoftware(context: WebGL2RenderingContext) {
  let name = String(context.getParameter(context.RENDERER));
  if (/webkit/i.test(name)) {
    const info = context.getExtension('WEBGL_debug_renderer_info');
    if (info) name = String(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
  }
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
}

/** Three's own would write errors to the console where there is no WebGL. */
function openContext(canvas: HTMLCanvasElement, evenIfSlow: boolean) {
  const open = (failIfMajorPerformanceCaveat: boolean) =>
    canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
      failIfMajorPerformanceCaveat,
    });
  const fast = evenIfSlow ? null : open(true);
  if (fast && !isSoftware(fast)) return fast;
  const context = fast ?? open(false);
  if (!context) throw new NoGraphicsError();
  if (evenIfSlow) return context;
  context.getExtension('WEBGL_lose_context')?.loseContext();
  throw new SlowGraphicsError();
}

/** (a tab in the background draws no frames: go on without) */
const nextFrame = () =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, 250);
    requestAnimationFrame(() => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * The 3D shoe on the stage. Built for weak office computers:
 * - a picture is only drawn when something changed: standing still, the stage costs no GPU and no CPU;
 * - while the shoe turns it is drawn at a resolution the graphics chip keeps up with, then once sharp;
 * - download, photo decoding and shader compiling run beside the page, so it stays usable meanwhile;
 * - without a graphics chip (`evenIfSlow`) it only draws once the hand rests, nothing glides;
 * - `dispose` gives all memory back at once.
 */
export class ShoeStage {
  readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 40);
  private readonly controls: OrbitControls;
  private readonly studio: Studio;
  private readonly textures: LeatherTextures;
  private readonly highlight: PartHighlight;
  private readonly thread: Thread;
  /** Part → colour of its thread */
  private threads: Readonly<Record<string, string | null>> = {};
  /** The thread of files that have it as objects of its own, in the colour asked for */
  private readonly yarn = new Map<string, THREE.MeshStandardMaterial>();
  private readonly abort = new AbortController();
  /** Done once no shaders are being compiled any more. */
  private compiling: Promise<unknown> = Promise.resolve();
  /** From the world to where the shoe stands as delivered (its leather pattern is read there). */
  private readonly rest = new THREE.Matrix4();

  private loaded: LoadedShoe | null = null;
  /** Everything is on the graphics chip: from here on pictures are drawn. */
  private shown = false;
  private finishes = new Map<string, Promise<LeatherMaterial>>();
  private wanted: Record<string, PartFinish | undefined> = {};
  /** The choice the shoe wears now. */
  private dressed: Record<string, PartFinish | undefined> | null = null;
  private worn = new Map<string, string>();
  /** The latest change of each kind, while it is still on its way to the shoe. */
  private changes = new Map<Change, Promise<unknown>>();
  /** Shaders that are ready to draw (see compileOneByOne). */
  private linked = new WeakSet<object>();
  private mirrors = new Set<THREE.MeshPhysicalMaterial>();
  /** The sole built to typed heights, made when first asked for. */
  private sole: Promise<BuiltSole> | null = null;
  private soleChoice: SoleChoice | null = null;
  /** The sole the shoe stands on; null: the delivered one. */
  private built: BuiltSole | null = null;
  /** Time of its last change, and whether that followed the one before quickly: a slider is being dragged. */
  private soleChanged = -SLIDE_MS;
  private slides = false;
  private shadowsDue = false;
  private faint: FaintSole | null = null;
  private soleFaded = false;
  private heel: [Vec3, Vec3] | null = null;
  private readonly zips = new Map<boolean, Vec3[]>();

  /** The floor the camera was last placed for. */
  private framedFloor = FLOOR_Y;

  private size = { width: 0, height: 0 };
  private insets: StageInsets = { top: 0, right: 0, bottom: 0, left: 0 };
  private view: CameraView = 'ganz';
  private turned = false;
  /** A hand is on the shoe: pressed, or at the wheel. */
  private hand = false;
  /** The camera goes somewhere by itself. */
  private placing = false;
  /** Where the camera was when it last moved. */
  private readonly seen = { position: new THREE.Vector3(Infinity), target: new THREE.Vector3() };
  private glide: { from: CameraPose; to: CameraPose; start: number } | null = null;

  private readonly careful: boolean;
  private readonly lightColor: string;
  private raf = 0;
  private dirty = false;
  private active = true;
  private closed = false;
  private lastFrame = 0;
  private slow = 0;
  private level = 0;
  private ratio = 0;
  private pickable: boolean | ReadonlySet<string> = false;
  private light: ShoeLight = { parts: [], seams: [] };
  private hovered: string | null = null;
  /** `moved`: pressed and moved so far that it turns the shoe, not just a click with an unsteady hand */
  private pointer: { x: number; y: number; dragging: boolean; moved: boolean; downX: number; downY: number } | null = null;
  private reading = false;
  private frames = 0;

  constructor(
    host: HTMLElement,
    private readonly shoe: ShoeModel,
    private readonly events: StageEvents = {},
    /** `lightColor`: of the line round the selected parts, the part under the pointer and the lit up stitches */
    { evenIfSlow = false, lightColor = LIGHT_COLOR } = {}
  ) {
    this.careful = evenIfSlow;
    this.lightColor = lightColor;
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, context: openContext(this.canvas, evenIfSlow) });
    if (import.meta.env.PROD) this.renderer.debug.checkShaderErrors = false;
    this.renderer.toneMapping = softNeutralToneMapping();
    this.renderer.setClearColor(0x000000, 0);
    this.canvas.style.cssText = 'display:block;width:100%;height:100%;outline:none';
    host.appendChild(this.canvas);

    this.studio = new Studio(this.renderer, this.scene);
    this.textures = new LeatherTextures(this.renderer);
    this.highlight = new PartHighlight(this.renderer, lightColor);
    this.thread = new Thread(shoe.stitches, this.textures);

    // (the controls listen for keys on the document, too. To take that back they look for it from the canvas,
    // which may be out of the page by then: the listener would keep the whole stage in memory)
    this.canvas.getRootNode = () => document;
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enablePan = false;
    this.controls.enableDamping = !this.careful;
    this.controls.dampingFactor = 0.09;
    this.controls.rotateSpeed = 0.9;
    this.controls.addEventListener('change', this.onCameraMoved);
    this.controls.addEventListener('start', this.onHandOn);
    this.controls.addEventListener('end', this.onHandOff);

    this.canvas.addEventListener('webglcontextlost', this.onContextLost);
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    this.canvas.addEventListener('pointerup', this.onPointerUp);
    this.canvas.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('pointerleave', this.onPointerLeave);
    this.setTurnable(true);
    this.resize(host.clientWidth, host.clientHeight);
  }

  /**
   * Loads the model and shows it dressed in `finishes` (or in what `setFinishes` asked for meanwhile).
   * Rejects if it cannot be shown. In small steps with a frame between them, so the page never stops.
   */
  async load(finishes: Record<string, PartFinish | undefined> = {}): Promise<void> {
    this.wanted = finishes;
    const download = loadShoe(this.shoe, this.thread, this.abort.signal, (share) => this.events.onProgress?.(share));
    // (handled below; a failed download must not count as unhandled while the studio is set up)
    download.catch(() => undefined);
    await nextFrame();
    if (this.closed) return;
    await (this.compiling = this.studio.prepare());
    const loaded = await download;
    if (this.closed) return;
    this.loaded = loaded;
    for (const texture of loaded.textures) {
      this.renderer.initTexture(texture);
      // (its pixels are on the graphics chip now)
      (texture.image as { close?: () => void } | null)?.close?.();
      await nextFrame();
      if (this.closed) return;
    }
    this.scene.add(loaded.root);
    for (const { mesh, part } of loaded.meshes) this.highlight.add(mesh, part);
    this.place(false);
    // (built beside the leathers; should that fail, the delivered sole shows)
    const sole = this.soleChoice && this.changeSole(this.soleChoice).catch(() => undefined);

    let materials: Map<string, LeatherMaterial>;
    let asked: typeof this.wanted;
    do {
      asked = this.wanted;
      materials = await this.materialsFor(asked);
      if (this.closed) return;
    } while (asked !== this.wanted);
    this.wear(materials);
    this.dressed = asked;
    await this.compile(this.scene);
    await sole;
    await this.showSoleFaded();
    if (this.closed) return;
    this.castShadows();
    await nextFrame();
    if (this.closed) return;
    this.shown = true;
    if (asked !== this.wanted) await this.setFinishes(this.wanted);
    this.invalidate();
  }

  /** Compiles an object's shaders beside the page. */
  private async compile(object: THREE.Object3D) {
    const { renderer, camera, scene, compiling } = this;
    const ready = renderer.extensions.has('KHR_parallel_shader_compile')
      ? renderer.compileAsync(object, camera, scene)
      : compiling.then(() => this.compileOneByOne(object));
    this.compiling = Promise.all([compiling, ready]);
    await ready;
  }

  /**
   * A browser that cannot tell when a shader is compiled (Firefox) waits for it at its first use, with the page
   * standing still: one shader per frame then, not all of them in the first picture.
   */
  private async compileOneByOne(object: THREE.Object3D) {
    const meshes: THREE.Object3D[] = [];
    object.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) meshes.push(child);
    });
    for (const mesh of meshes) {
      if (this.closed) return;
      this.renderer.compile(mesh, this.camera, this.scene);
      for (const program of [...(this.renderer.info.programs ?? [])]) {
        if (this.linked.has(program)) continue;
        this.linked.add(program);
        await nextFrame();
        if (this.closed) return;
        program.getUniforms();
      }
    }
  }

  /** Keeps a change of the look in `changes` until it is on the shoe. */
  private track(what: Change, change: Promise<void>): Promise<void> {
    this.changes.set(what, change);
    const done = () => {
      if (this.changes.get(what) === change) this.changes.delete(what);
    };
    change.then(done, done);
    return change;
  }

  // ---------------------------------------------------------------------------
  // Leathers
  // ---------------------------------------------------------------------------

  /** Dresses the parts; a part left out keeps the look the model was delivered with. */
  async setFinishes(finishes: Record<string, PartFinish | undefined>): Promise<void> {
    this.wanted = finishes;
    // (while loading, `load` dresses the shoe in the latest choice)
    if (this.shown) await this.track('leathers', this.dress(finishes));
  }

  private async dress(finishes: Record<string, PartFinish | undefined>) {
    const materials = await this.materialsFor(finishes);
    // (another choice was made while this one was getting ready)
    if (this.closed || this.wanted !== finishes) return;
    this.wear(materials);
    this.dressed = finishes;
    this.invalidate();
  }

  /** The materials of all parts, photos loaded and shaders compiled; what a part wears stays until then. */
  private async materialsFor(finishes: Record<string, PartFinish | undefined>) {
    const result = new Map<string, LeatherMaterial>();
    await Promise.all(
      Object.entries(finishes).map(async ([part, finish]) => {
        if (!finish) return;
        const key = this.keyOf(part, finish);
        let material = this.finishes.get(key);
        if (!material) {
          material = this.makeMaterial(part, finish);
          this.finishes.set(key, material);
          material.catch(() => this.finishes.delete(key));
        }
        result.set(part, await material);
      })
    );
    return result;
  }

  /** Parts share a material where leather, thread and (with `ownRelief`) the delivered relief are the same. */
  private keyOf(part: string, finish: PartFinish) {
    return `${finishKey(finish)}|${this.thread.key(part) || (finish.look.ownRelief ? part : '')}`;
  }

  private async makeMaterial(part: string, finish: PartFinish): Promise<LeatherMaterial> {
    const thread = this.thread.of(part);
    const made = await createLeatherMaterial(finish, this.textures, this.studio.environment, this.rest, thread);
    // (the delivered maps belong to the shoe: the material only borrows them, see LeatherMaterial.dispose)
    const delivered = this.loaded?.meshes.find((entry) => entry.part === part && !entry.seam)?.own;
    const own = (delivered ?? this.loaded?.ownMaterial) as THREE.MeshStandardMaterial | undefined;
    if (finish.look.ownRelief && own?.isMeshStandardMaterial) {
      made.material.normalMap = own.normalMap;
      made.material.normalScale.copy(own.normalScale);
      made.material.metalnessMap = own.metalnessMap;
      made.material.roughnessMap = own.roughnessMap;
      if (finish.look.ownShine) made.material.roughness = own.roughness;
      // (a map says which of it is metal; all of it as metal would only mirror the dark)
      if (!own.metalnessMap) made.material.metalness = Math.min(made.material.metalness, 0.15);
      made.material.needsUpdate = true;
    }
    const mesh = this.loaded?.meshes[0]?.mesh;
    if (mesh && !this.closed) {
      const probe = new THREE.Mesh(mesh.geometry, made.material);
      probe.receiveShadow = true;
      await this.compile(probe);
    }
    return made;
  }

  private wear(materials: Map<string, LeatherMaterial>) {
    if (!this.loaded) return;
    this.worn.clear();
    for (const { mesh, part, own, seam } of this.loaded.meshes) {
      // (thread has its own colour, see wearThreads)
      if (seam) continue;
      // (the sole's look is its own business, see below)
      if (part && SOLE_PARTS.has(part) && this.shown) continue;
      const leather = part ? materials.get(part) : undefined;
      mesh.material = leather?.material ?? own;
      const finish = part ? this.wanted[part] : undefined;
      if (part && finish) this.worn.set(part, this.keyOf(part, finish));
    }
    // leathers no part wears any more are let go (their photos stay a while, see LeatherTextures)
    const inUse = new Set(this.worn.values());
    for (const [key, material] of this.finishes) {
      if (inUse.has(key)) continue;
      this.finishes.delete(key);
      void material.then((m) => {
        this.mirrors.delete(m.material);
        m.dispose();
      }).catch(() => undefined);
    }
    this.mirrors = new Set([...materials.values()].filter((m) => m.mirrors).map((m) => m.material));
  }

  /** Colour of each part's thread; null or left out: its stitches stay as the leather and the delivered model show them. */
  setThreads(threads: Readonly<Record<string, string | null>>) {
    if (threads === this.threads) return;
    this.threads = threads;
    this.sew();
  }

  private sew() {
    const parts = [...Object.keys(this.threads).filter((part) => this.threads[part]), ...this.light.seams];
    // (at once: thread that needs no picture, or has it already)
    this.invalidate();
    this.track('thread', this.thread.load(parts, this.invalidate)).catch(() => undefined);
  }

  /** The thread's colours in the next picture, on the stage with the ones lit up. */
  private wearThreads(lit: boolean) {
    const colorOf = (part: string) => (lit && this.light.seams.includes(part) ? this.lightColor : this.threads[part]);
    this.thread.wear(colorOf);
    for (const { mesh, part, own, seam } of this.loaded?.meshes ?? []) {
      if (!seam || !part) continue;
      const color = colorOf(part);
      mesh.material = color ? this.yarnOf(part, own as THREE.MeshStandardMaterial, color) : own;
    }
  }

  /** The delivered thread in another colour: its relief stays, its picture (the old colour) goes. */
  private yarnOf(part: string, own: THREE.MeshStandardMaterial, color: string) {
    const key = `${own.uuid}|${part}`;
    let yarn = this.yarn.get(key);
    if (!yarn) {
      yarn = own.clone();
      yarn.map = null;
      installShoeShader(yarn);
      this.yarn.set(key, yarn);
    }
    yarn.color.set(color);
    return yarn;
  }

  // ---------------------------------------------------------------------------
  // Sole
  // ---------------------------------------------------------------------------

  /** Shows the shoe on a sole built to these measures; null: the sole it was delivered with. */
  async setSole(choice: SoleChoice | null): Promise<void> {
    this.soleChoice = choice;
    // (before the shoe is there, `load` builds the latest choice)
    if (this.loaded && !this.closed) await this.track('sole', this.changeSole(choice));
  }

  /** At heel, ball and toe the top and the bottom of the EVA on the shoe's outer side, in the world. */
  soleMarks(): SoleMarks | null {
    return this.built?.marks ?? null;
  }

  /** The shoe on a faint sole: only its shaft is ordered. */
  setSoleFaded(on: boolean) {
    if (on === this.soleFaded) return;
    this.soleFaded = on;
    if (this.shown) void this.track('faint', this.showSoleFaded()).then(this.invalidate, () => undefined);
  }

  private async showSoleFaded() {
    if (!this.loaded || this.closed) return;
    if (this.soleFaded && !this.faint) {
      const { meshes, ownMaterial } = this.loaded;
      const sole = meshes.filter(({ part }) => part && SOLE_PARTS.has(part)).map(({ mesh }) => mesh);
      const faint = (this.faint = new FaintSole(sole, ownMaterial));
      const probe = new THREE.Mesh(sole[0].geometry, faint.look);
      probe.receiveShadow = true;
      await this.compile(probe);
      if (this.closed) return;
    }
    this.faint?.show(this.soleFaded);
  }

  /** At the heel the shaft's top edge and where it meets the sole, on the shoe as delivered (`onUpper`, see Projector). */
  shaftMarks(): [Vec3, Vec3] | null {
    if (!this.loaded || !this.shown) return null;
    return (this.heel ??= heelOf(this.loaded, this.shoe));
  }

  /** Where a zipper runs down a side of the shaft, on the shoe as delivered (`onUpper`, see Projector). */
  zipMarks(outer: boolean): Vec3[] | null {
    if (!this.loaded || !this.shown) return null;
    let line = this.zips.get(outer);
    if (!line) this.zips.set(outer, (line = zipOf(this.loaded, this.shoe, outer)));
    return line.length > 1 ? line : null;
  }

  private get floorY() {
    return this.built?.floorY ?? FLOOR_Y;
  }

  private async changeSole(choice: SoleChoice | null) {
    let dressed: Promise<void> | undefined;
    if (choice) {
      if (!this.sole) {
        this.sole = this.makeSole(choice);
        this.sole.catch(() => (this.sole = null));
      }
      const sole = await this.sole;
      // (another choice was made while it was getting ready)
      if (this.closed || this.soleChoice !== choice) return;
      sole.shape(choice);
      dressed = sole.wear(choice);
      this.built = sole;
    } else {
      this.built?.hide();
      this.built = null;
    }
    const { root, tilt } = this.loaded!;
    this.rest.copy(tilt.matrixWorld).invert().premultiply(root.matrixWorld);
    this.shadowsDue = true;
    // (a sole much higher than the one the camera was placed for would stand out of the picture)
    if (!this.turned && Math.abs(this.floorY - this.framedFloor) > FLOOR_MOVED) this.place(this.shown);
    const now = performance.now();
    this.slides = now - this.soleChanged < SLIDE_MS;
    this.soleChanged = now;
    this.invalidate();
    // (another tread shows once its picture is there)
    await dressed;
    this.invalidate();
  }

  /** What a built sole needs, its shaders compiled beside the page: the sole before stays until then. */
  private async makeSole(choice: SoleChoice): Promise<BuiltSole> {
    // (measuring the shoe takes a moment: the page shows what was clicked first)
    await nextFrame();
    if (this.closed || !this.loaded) throw new Error('stage closed');
    const sole = new BuiltSole(this.loaded, this.shoe, this.textures);
    for (const { mesh, part } of sole.bodies) this.highlight.add(mesh, part);
    await sole.wear(choice);
    if (!this.closed) await this.compile(sole.group);
    return sole;
  }

  // ---------------------------------------------------------------------------
  // Views
  // ---------------------------------------------------------------------------

  /** Glides to a view (again, if the user turned the shoe away from it). */
  setView(view: CameraView, animate = true) {
    if (view === this.view && !this.turned) return;
    this.view = view;
    this.turned = false;
    this.place(animate);
  }

  /** What a view is made for is in sight already, or the camera is on its way there. */
  shows(view: CameraView): boolean {
    if (view === this.view && !this.turned) return true;
    const pose = this.poseFor(view);
    if (!pose) return false;
    const { camera, controls } = this;
    const own = pose.position.clone().sub(pose.target);
    const now = camera.position.clone().sub(controls.target);
    if (THREE.MathUtils.radToDeg(now.angleTo(own)) > IN_SIGHT || now.length() < 0.8 * own.length()) return false;
    const { x, y } = pose.target.project(camera);
    return Math.max(Math.abs(x), Math.abs(y)) < 0.8;
  }

  setInsets(insets: StageInsets) {
    const old = this.insets;
    if (old.top === insets.top && old.right === insets.right && old.bottom === insets.bottom && old.left === insets.left) return;
    this.insets = insets;
    this.project();
    if (!this.turned) this.place(false);
    this.invalidate();
  }

  resize(width: number, height: number) {
    if (!(width > 0) || !(height > 0) || (width === this.size.width && height === this.size.height)) return;
    this.size = { width, height };
    this.ratio = 0;
    this.project();
    if (!this.turned) this.place(false);
    this.invalidate();
  }

  /** The room left free by the controls over the stage. */
  private room() {
    const { width, height } = this.size;
    const { top, right, bottom, left } = this.insets;
    const w = Math.max(width * 0.4, width - left - right);
    const h = Math.max(height * 0.4, height - top - bottom);
    return { w, h, x: left + (width - left - right - width) / 2, y: top + (height - top - bottom - height) / 2 };
  }

  private project() {
    const { width, height } = this.size;
    if (!width) return;
    const { x, y } = this.room();
    this.camera.aspect = width / height;
    // the picture moves into the free room, the viewing angle stays
    this.camera.setViewOffset(width, height, -x, -y, width, height);
    this.camera.updateProjectionMatrix();
    this.highlight.stale = true;
  }

  private poseFor(view: CameraView): CameraPose | null {
    const box = this.loaded?.box;
    if (!box || !this.size.width) return null;
    const { w, h } = this.room();
    // (the field of view is the whole stage's height: a lower room needs a wider look)
    const roomFov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(FOV) / 2) * (h / this.size.height)));
    return poseOf(view, this.shoe, box, roomFov, w / h, this.floorY);
  }

  private place(animate: boolean) {
    const to = this.poseFor(this.view);
    if (!to) return;
    this.framedFloor = this.floorY;
    const distance = to.position.distanceTo(to.target);
    this.controls.minDistance = Math.min(1.2, distance * 0.5);
    this.controls.maxDistance = Math.max(5.2, distance * 1.3);
    this.controls.maxPolarAngle = maxPolarAngle(this.view);
    if (animate && !this.careful && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.glide = {
        from: { position: this.camera.position.clone(), target: this.controls.target.clone() },
        to,
        start: performance.now(),
      };
      // (on the way from below the floor the camera passes angles the new view does not allow)
      this.controls.maxPolarAngle = Math.PI;
    } else {
      this.glide = null;
      this.camera.position.copy(to.position);
      this.controls.target.copy(to.target);
      this.followCamera();
    }
    this.invalidate();
  }

  /** The controls take over where the camera was put. */
  private followCamera() {
    this.placing = true;
    this.controls.update();
    this.placing = false;
  }

  private moveGlide(now: number) {
    const { from, to, start } = this.glide!;
    const k = Math.min(1, (now - start) / GLIDE_MS);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    const a = new THREE.Spherical().setFromVector3(from.position.clone().sub(from.target));
    const b = new THREE.Spherical().setFromVector3(to.position.clone().sub(to.target));
    // the short way round
    const turn = THREE.MathUtils.euclideanModulo(b.theta - a.theta + Math.PI, 2 * Math.PI) - Math.PI;
    const at = new THREE.Spherical(
      THREE.MathUtils.lerp(a.radius, b.radius, e),
      THREE.MathUtils.lerp(a.phi, b.phi, e),
      a.theta + turn * e
    );
    this.controls.target.lerpVectors(from.target, to.target, e);
    this.camera.position.setFromSpherical(at).add(this.controls.target);
    this.followCamera();
    if (k >= 1) {
      this.glide = null;
      this.controls.maxPolarAngle = maxPolarAngle(this.view);
    }
    this.dirty = true;
  }

  // ---------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------

  /** Asks for a new picture. */
  invalidate = () => {
    this.dirty = true;
    this.highlight.stale = true;
    this.schedule();
  };

  private schedule() {
    if (this.raf || !this.active || this.closed || !this.shown) return;
    this.raf = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.raf = 0;
    if (this.closed) return;
    const since = now - this.lastFrame;
    this.lastFrame = now;
    const asked = this.dirty;
    this.dirty = false;
    if (this.glide) this.moveGlide(now);
    // (the controls' glide after letting go reports itself through their "change" event)
    else this.controls.update();

    const turns = this.dirty || this.pointer?.dragging;
    const slides = this.slides && now - this.soleChanged < SLIDE_MS;
    if (this.careful && (turns || slides)) {
      this.settle();
    } else if (turns || slides) {
      this.measureSpeed(since);
      // (a slow hand on a slider gives fewer pictures than frames: only the frames' pace tells a slow graphics chip)
      if (turns || asked) this.draw(this.movingRatio());
      if (this.dirty || slides) this.schedule();
      else this.settle();
    } else {
      this.draw(this.stillRatio());
    }
  };

  private settleTimer = 0;
  /** Once nothing moves for a moment: one sharp picture. */
  private settle() {
    window.clearTimeout(this.settleTimer);
    this.settleTimer = window.setTimeout(() => {
      if (!this.closed && !this.raf && !this.pointer?.dragging) this.schedule();
    }, SETTLE_MS);
  }

  private stillRatio() {
    if (this.careful) return CAREFUL_RATIO;
    const { width, height } = this.size;
    const wanted = Math.min(2, Math.max(1.25, window.devicePixelRatio * 1.25));
    return Math.min(wanted, Math.sqrt(STILL_PIXELS / (width * height)));
  }

  private movingRatio() {
    const { width, height } = this.size;
    return Math.min(MOVING_RATIOS[this.level], this.stillRatio(), Math.sqrt(MOVING_PIXELS / (width * height)));
  }

  private measureSpeed(since: number) {
    // (a pause between two pictures is no slow frame)
    if (since > 250) {
      this.slow = 0;
      return;
    }
    this.slow = since > SLOW_FRAME ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow >= SLOW_FRAMES && this.level < MOVING_RATIOS.length - 1) {
      this.level += 1;
      this.slow = 0;
    }
  }

  private draw(ratio: number) {
    const { width, height } = this.size;
    if (!width) return;
    // (a new size waits for the graphics chip, up to 0.3 s if that is busy: not for a difference nobody sees)
    if (Math.abs(ratio - this.ratio) > 0.1) {
      this.ratio = ratio;
      this.renderer.setPixelRatio(ratio);
      this.renderer.setSize(width, height, false);
      this.highlight.setSize(width, height, ratio);
    }
    this.camera.updateMatrixWorld();
    if (this.shadowsDue) this.castShadows();
    this.studio.showGround(this.camera.position.y > this.floorY + 0.02);
    this.studio.follow(this.camera, this.mirrors);
    this.wearThreads(true);
    this.renderer.render(this.scene, this.camera);
    this.highlight.draw(this.camera, this.pickable ? this.hovered : null);
    this.frames += 1;
    this.events.onFrame?.(this.projector);
  }

  private castShadows() {
    this.studio.castShadows(this.floorY);
    this.shadowsDue = false;
  }

  private readonly spot = new THREE.Vector3();
  private projector: Projector = (point, onUpper) => {
    this.spot.set(...point);
    if (onUpper) this.spot.applyMatrix4(new THREE.Matrix4().copy(this.rest).invert());
    this.spot.project(this.camera);
    return { x: ((this.spot.x + 1) / 2) * this.size.width, y: ((1 - this.spot.y) / 2) * this.size.height };
  };

  /** The camera looks at the shoe's outer side: only there measures stand beside it. */
  showsOuterSide(): boolean {
    const { x, y, z } = this.camera.position.clone().sub(this.controls.target).normalize();
    return Math.abs(y) < 0.6 && z * this.shoe.outerZ > 0.35 * Math.hypot(x, z);
  }

  /** The side of the shoe the camera looks at; null: from its end, from above or below. */
  sideInSight(): 'outer' | 'inner' | null {
    const { x, y, z } = this.camera.position.clone().sub(this.controls.target).normalize();
    if (Math.abs(y) > 0.7 || Math.abs(z) < 0.35 * Math.hypot(x, z)) return null;
    return z * this.shoe.outerZ > 0 ? 'outer' : 'inner';
  }

  /** The shoe for the order, in the leathers and on the sole picked last; null: they do not get ready in time. */
  async picture(): Promise<Snapshot | null> {
    const end = performance.now() + PICTURE_WAIT;
    while (this.changes.size) {
      const left = end - performance.now();
      if (left <= 0) return null;
      await Promise.race([Promise.allSettled(this.changes.values()), new Promise((resolve) => setTimeout(resolve, left))]);
    }
    return this.dressed === this.wanted ? this.snapshot() : null;
  }

  /** The shoe as it is dressed now, whatever the stage shows of it. The stage's own picture does not change. */
  snapshot(width = 1200, height = 780): Snapshot | null {
    const { loaded, renderer, canvas: own } = this;
    if (!loaded || !this.shown || this.closed || !this.size.width || renderer.getContext().isContextLost()) return null;
    const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.1, 40);
    const { position, target } = poseOf('ganz', this.shoe, loaded.box, FOV, width / height, this.floorY);
    camera.position.copy(position);
    camera.lookAt(target);
    camera.updateMatrixWorld();

    // (drawn larger than it is kept: smooth edges in the reflections)
    renderer.setPixelRatio(this.careful ? 1 : Math.min(2, Math.sqrt(STILL_PIXELS / (width * height))));
    renderer.setSize(width, height, false);
    if (this.shadowsDue) this.castShadows();
    this.studio.showGround(true);
    this.studio.follow(camera, this.mirrors);
    this.wearThreads(false);
    renderer.render(this.scene, camera);
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    const pen = canvas.getContext('2d');
    if (pen) {
      pen.fillStyle = '#ffffff';
      pen.fillRect(0, 0, width, height);
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(own, 0, 0, width, height);
    }
    const spots = this.highlight.spots(camera, 420, Math.round((420 * height) / width));
    // (the stage again, before the browser shows anything)
    this.ratio = 0;
    this.draw(this.stillRatio());
    return pen && { canvas, spots };
  }

  /** Off screen or in the background the stage rests; back on, it draws one picture. */
  setActive(active: boolean) {
    if (this.active === active) return;
    this.active = active;
    if (active) this.invalidate();
    else {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    }
  }

  /** Turning by mouse or finger on or off (the small stage beside the form only shows the shoe). */
  setTurnable(on: boolean) {
    this.controls.enabled = on;
    this.canvas.style.touchAction = on ? 'pan-y' : 'auto';
    this.showCursor();
  }

  /** Coming nearer with the wheel; off where the wheel has to scroll the page. */
  setZoomable(on: boolean) {
    this.controls.enableZoom = on;
  }

  private showCursor() {
    const { enabled } = this.controls;
    this.canvas.style.cursor = this.pointer?.dragging && enabled ? 'grabbing' : this.hovered ? 'pointer' : enabled ? 'grab' : '';
  }

  // ---------------------------------------------------------------------------
  // Picking
  // ---------------------------------------------------------------------------

  /** What is lit up on the shoe, and what can be picked there: every part, these, or nothing. */
  setLight(light: ShoeLight, pickable: boolean | ReadonlySet<string>) {
    if (light === this.light && pickable === this.pickable) return;
    const sewn = light.seams !== this.light.seams;
    this.light = light;
    this.highlight.setLight(light.parts);
    this.pickable = pickable;
    if (!pickable) this.setHovered(null);
    if (sewn) this.sew();
    this.dirty = true;
    this.schedule();
  }

  private setHovered(part: string | null) {
    if (part === this.hovered) return;
    this.hovered = part;
    this.showCursor();
    this.dirty = true;
    this.schedule();
  }

  private place01(event: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height };
  }

  private onPointerDown = (event: PointerEvent) => {
    this.pointer = { ...this.place01(event), dragging: true, moved: false, downX: event.clientX, downY: event.clientY };
    this.setHovered(null);
    this.showCursor();
  };

  /** The browser took the finger over to scroll the page. */
  private onPointerCancel = () => {
    this.pointer = null;
    this.showCursor();
    this.settle();
  };

  private onPointerMove = (event: PointerEvent) => {
    const { dragging = false, moved = false, downX = 0, downY = 0 } = this.pointer ?? {};
    const far = dragging && Math.hypot(event.clientX - downX, event.clientY - downY) > CLICK;
    this.pointer = { ...this.place01(event), dragging, moved: moved || far, downX, downY };
    if (dragging || !this.pickable || this.careful || event.pointerType === 'touch') return;
    void this.readPointer();
  };

  /** The part at a point of the stage, if it can be picked. */
  private async pickAt(x: number, y: number) {
    const part = await this.highlight.partAt(x, y, this.camera);
    const { pickable } = this;
    return part && (typeof pickable === 'boolean' ? pickable : pickable.has(part)) ? part : null;
  }

  /** Looks up the part under the pointer, one request at a time. */
  private async readPointer() {
    if (this.reading || !this.loaded || this.glide) return;
    this.reading = true;
    try {
      for (;;) {
        const at = this.pointer;
        if (!at || at.dragging) break;
        const part = await this.pickAt(at.x, at.y);
        if (this.closed) return;
        if (this.pointer && !this.pointer.dragging) this.setHovered(part);
        // (the pointer moved on meanwhile: once more)
        if (!this.pointer || (this.pointer.x === at.x && this.pointer.y === at.y)) break;
      }
    } finally {
      this.reading = false;
    }
  }

  private onPointerUp = async (event: PointerEvent) => {
    const down = this.pointer;
    if (!down) return;
    this.pointer = event.pointerType === 'touch' ? null : { ...down, dragging: false };
    this.showCursor();
    this.settle();
    // a click, not the end of a turn
    if (!this.pickable || down.moved) return;
    const { x, y } = this.place01(event);
    const part = await this.pickAt(x, y);
    if (part && !this.closed) this.events.onPick?.(part);
  };

  private onPointerLeave = () => {
    if (this.pointer?.dragging) return;
    this.pointer = null;
    this.setHovered(null);
  };

  private onHandOn = () => void (this.hand = true);
  private onHandOff = () => void (this.hand = false);

  private onCameraMoved = () => {
    const { position } = this.camera;
    const { target } = this.controls;
    const { seen } = this;
    // (at a zoom limit the controls report their own rounding as a change, for ever)
    if (position.distanceToSquared(seen.position) < STILL && target.distanceToSquared(seen.target) < STILL) return;
    seen.position.copy(position);
    seen.target.copy(target);
    // turned by hand; a mere click is none, even if the mouse gives a little
    if (this.hand && !this.placing && !(this.pointer?.dragging && !this.pointer.moved)) {
      this.glide = null;
      this.controls.maxPolarAngle = Math.max(maxPolarAngle(this.view), this.controls.getPolarAngle());
      if (!this.turned) {
        this.turned = true;
        this.events.onTurned?.();
      }
    }
    this.invalidate();
  };

  private onContextLost = (event: Event) => {
    event.preventDefault();
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.active = false;
    if (!this.closed) this.events.onLost?.();
  };

  /** Numbers for tests. */
  stats() {
    const { memory, render, programs } = this.renderer.info;
    return {
      frames: this.frames,
      level: this.level,
      ratio: this.ratio,
      canvas: [this.canvas.width, this.canvas.height],
      geometries: memory.geometries,
      textures: memory.textures,
      programs: programs?.length ?? 0,
      triangles: render.triangles,
    };
  }

  dispose() {
    if (this.closed) return;
    this.closed = true;
    this.abort.abort();
    cancelAnimationFrame(this.raf);
    window.clearTimeout(this.settleTimer);
    this.canvas.removeEventListener('webglcontextlost', this.onContextLost);
    this.controls.dispose();
    this.canvas.remove();
    // (three keeps asking whether the shaders being compiled are ready: it must not find them gone)
    void this.compiling.catch(() => undefined).then(() => this.free());
  }

  private free() {
    for (const material of this.finishes.values()) void material.then((m) => m.dispose()).catch(() => undefined);
    void this.sole?.then((sole) => sole.dispose()).catch(() => undefined);
    this.faint?.dispose();
    this.textures.dispose();
    this.thread.dispose();
    for (const yarn of this.yarn.values()) yarn.dispose();
    this.highlight.dispose();
    this.studio.dispose();
    if (this.loaded) {
      for (const { mesh } of this.loaded.meshes) mesh.geometry.dispose();
      for (const own of new Set(this.loaded.meshes.map(({ own }) => own))) own.dispose();
      this.loaded.textures.forEach((t) => t.dispose());
      this.loaded = null;
    }
    this.renderer.dispose();
    // the browser keeps a removed canvas' context for a while; this frees its memory now
    this.renderer.forceContextLoss();
  }
}

/** The highest point of a part near the heel, in the world. */
function heelOf({ meshes, box }: LoadedShoe, { toeX, edge = 'collar' }: ShoeModel): [Vec3, Vec3] {
  const x = toeX > 0 ? box.min.x : box.max.x;
  const z = (box.min.z + box.max.z) / 2;
  const spot = new THREE.Vector3();
  const topOf = (wanted: (part: string | null) => boolean, share: number) => {
    let top = -Infinity;
    for (const { mesh, part } of meshes) {
      if (!wanted(part)) continue;
      const place = mesh.geometry.getAttribute('position');
      for (let i = 0; i < place.count; i++) {
        spot.fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld);
        if (Math.abs(spot.x - x) < share * (box.max.x - box.min.x)) top = Math.max(top, spot.y);
      }
    }
    return top;
  };
  /** The first of these that the shoe has at its heel (not every model has a collar or a foxing) */
  const firstTop = (share: number, ...tops: ((part: string | null) => boolean)[]) =>
    tops.map((wanted) => topOf(wanted, share)).find(Number.isFinite) ?? box.min.y;
  const is = (wanted: string) => (part: string | null) => part === wanted;
  return [
    [x, firstTop(0.2, is(edge), (part) => part !== null && !NO_LEATHER.has(part)), z],
    [x, firstTop(0.05, is('foxing'), is('midsole'), is('outsole')), z],
  ];
}

/** From the top edge, behind the laces, down to the sole: on the outermost leather of that side. */
function zipOf({ meshes, box }: LoadedShoe, { toeX, outerZ }: ShoeModel, outer: boolean): Vec3[] {
  const STEPS = 24;
  const [length, height] = [box.max.x - box.min.x, box.max.y - box.min.y];
  const middle = (box.min.z + box.max.z) / 2;
  const side = outer ? outerZ : -outerZ;
  const heelX = toeX > 0 ? box.min.x : box.max.x;
  /** Of every level how far the leather stands out to the side */
  const width: number[] = Array(STEPS).fill(0);
  let [top, bottom] = [-Infinity, Infinity];
  const spot = new THREE.Vector3();
  const levelOf = (y: number) => ((box.max.y - y) / height) * (STEPS - 1);
  /** (slanting forward on its way down) */
  const xOf = (level: number) => heelX + toeX * length * (0.2 + (0.16 * level) / (STEPS - 1));
  for (const { mesh, part } of meshes) {
    if (!part || NO_LEATHER.has(part)) continue;
    const place = mesh.geometry.getAttribute('position');
    for (let i = 0; i < place.count; i++) {
      spot.fromBufferAttribute(place, i).applyMatrix4(mesh.matrixWorld);
      const level = levelOf(spot.y);
      const out = (spot.z - middle) * side;
      if (out <= 0 || Math.abs(spot.x - xOf(level)) > 0.02 * length) continue;
      const row = Math.round(level);
      width[row] = Math.max(width[row], out);
      [top, bottom] = [Math.max(top, spot.y), Math.min(bottom, spot.y)];
    }
  }
  const line: Vec3[] = [];
  width.forEach((out, level) => {
    if (!out) return;
    // (the vertices beside the line lie a little nearer or further: evened out)
    const near = width.slice(Math.max(0, level - 2), level + 3).filter(Boolean);
    const y = THREE.MathUtils.clamp(box.max.y - (level / (STEPS - 1)) * height, bottom, top);
    line.push([xOf(level), y, middle + (side * near.reduce((sum, value) => sum + value, 0)) / near.length]);
  });
  return line;
}
