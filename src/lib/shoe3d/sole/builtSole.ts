import * as THREE from 'three';
import type { LeatherTextures } from '../leatherTextures';
import type { LoadedShoe } from '../loadShoe';
import type { ShoeModel, Vec3 } from '../types';
import { WALL_STEP, WELT_FACE_MM, measureSole, type MeasuredSole } from './measureSole';
import type { Outline } from './outline';
import { BALL_POINT, HEEL_BREAST, HEEL_POINT, sideProfile, smooth, type SideProfile } from './sideProfile';
import { MAX_LAYERS, WELT_MM, resolveHeights, type EvaLayer, type SoleChoice, type Welt } from './soleData';
import { createLoft, type Loft, type Point } from './soleLoft';
import { SoleMaterials } from './soleMaterials';

const STATIONS = 141;
/** The cut edge of every layer is slightly broken: so they read as layers glued on each other. */
const BREAK_MM = 0.35;
/**
 * The welt's cross-section, from the inside over its rounded top, down its face and in under it: mm outside
 * the sole's edge, and mm under its top (null: its foot, on the EVA). Its foot twice: a sharp edge.
 */
const WELT: [out: number, down: number | null][] = [
  [-7, 0],
  [-2.2, 0],
  [-0.5, 0],
  [0.2, 0.25],
  [WELT_FACE_MM, 0.9],
  [WELT_FACE_MM, null],
  [WELT_FACE_MM, null],
  [-7, null],
];
/** Points down the edge at every station: of a layer of EVA, and of the outsole. */
const LAYER_ROWS = 5;
const RUBBER_ROWS = 6;
/** A Verschalung / Gürtel: rows up its face; how far up the upper it blends from the welt's face, mm. */
const BELT_ROWS = 18;
const BELT_BLEND_MM = 3;
/** The decorative seam on the welt. */
const MAX_STITCHES = 220;
const STITCH_MM = 4.6;
const STITCH_COLOR = '#E9DFC8';

type EdgePoint = (s: number, side: 1 | -1, y: number, inset?: number) => Point;
interface Body {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.Material | THREE.Material[]>;
  loft: Loft;
  part: string;
}

/** Stations over the whole sole: dense at both rounded ends. */
const full = (q: number) => (1 - Math.cos(Math.PI * q)) / 2;
/** Stations over a piece of the sole: dense where it ends round (heel or toe). */
const stations = (from: number, to: number) => (q: number) =>
  from === 0 && to === 1
    ? full(q)
    : from === 0
      ? to * (1 - Math.cos((Math.PI / 2) * q))
      : from + (to - from) * Math.sin((Math.PI / 2) * q);

const heelZone = (s: number) => 1 - smooth(0.34, 0.52, s);
/** How far down from an area's top each of its layers ends, mm; the last one takes up the rest. */
function layerEnds(layers: EvaLayer[], total: number): number[] {
  const share = Math.max(0, total) / layers.length;
  let down = 0;
  return layers.map(({ mm }, i) => (i === layers.length - 1 ? Infinity : (down += mm ?? share)));
}

/** Top and bottom of the EVA where its heights are typed, on the side in sight, in world space. */
export type SoleMarks = Record<'heel' | 'ball' | 'toe', [top: Vec3, bottom: Vec3]>;

/**
 * A sole built to what is chosen, under the shoe: welt or belt, layers of midsole and heel, outsole with its
 * tread. Taken over from the 3D configurator (its components/customizer/sole/). The upper is never changed: the
 * shoe is turned to stand on its new sole.
 */
export class BuiltSole {
  /** Its bodies, with the parts of the shoe they stand in for. */
  readonly bodies: Body[] = [];
  readonly group = new THREE.Group();
  /** As it stands now. */
  marks: SoleMarks | null = null;
  /** The floor under it, in world space. */
  floorY = 0;

  private readonly at: MeasuredSole;
  private readonly materials: SoleMaterials;
  private readonly welt: Body;
  private readonly belt: Body;
  private readonly midsole: Body[];
  private readonly heel: Body[];
  private readonly outsole: Body;
  private readonly heelOutsole: Body;
  private readonly stitches: THREE.InstancedMesh;
  private readonly spot = new THREE.Vector3();
  /** Thickness of the welt as it lies now. */
  private weltMm = 0;
  /** The side of the sole the camera looks at. */
  private readonly seen: 1 | -1;

  /** Throws where the model has no sole that could be measured. */
  constructor(
    private readonly shoe: LoadedShoe,
    private readonly model: ShoeModel,
    textures: LeatherTextures
  ) {
    const measured = measureSole(shoe, model);
    if (!measured) throw new Error('3D model: no sole to measure');
    const at = (this.at = measured);
    this.seen = model.outerZ * at.innerZ > 0 ? 1 : -1;
    const materials = (this.materials = new SoleMaterials(textures));

    const strip = { strip: true };
    this.welt = this.body('foxing', materials.welt, WELT.length, strip);
    this.belt = this.body('foxing', materials.welt, BELT_ROWS + 4, strip);
    const layers = (part: string) =>
      Array.from({ length: MAX_LAYERS }, () => {
        const eva = materials.layer();
        return this.body(part, [eva, eva], LAYER_ROWS);
      });
    this.midsole = layers('midsole');
    this.heel = layers('heel');
    const rubber = () =>
      this.body('outsole', [materials.rubber, materials.rubber], RUBBER_ROWS, {
        across: 15,
      });
    this.outsole = rubber();
    this.heelOutsole = rubber();
    // (the ground shadow is made of what is drawn last over a spot of the floor: this has to be the lowest)
    this.outsole.mesh.renderOrder = this.heelOutsole.mesh.renderOrder = 1;

    this.stitches = new THREE.InstancedMesh(
      new THREE.CapsuleGeometry(0.5, 2.6, 3, 6).rotateZ(Math.PI / 2),
      new THREE.MeshPhysicalMaterial({
        color: STITCH_COLOR,
        roughness: 0.7,
        specularIntensity: 0.5,
      }),
      MAX_STITCHES
    );
    this.stitches.frustumCulled = false;

    // the seam follows the upper, whatever the heights: placed once
    this.sew();

    const { group } = this;
    group.position.x = at.heelX;
    group.scale.set(at.toeX, 1, at.innerZ).multiplyScalar(at.unitsPerMm);
    group.visible = false;
    group.add(...this.bodies.map(({ mesh }) => mesh), this.stitches);
    shoe.tilt.add(group);
  }

  private body(
    part: string,
    material: THREE.Material | THREE.Material[],
    rows: number,
    opts?: { strip?: boolean; across?: number }
  ): Body {
    const loft = createLoft({ stations: STATIONS, rows, ...opts });
    const mesh: Body['mesh'] = new THREE.Mesh(loft.geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    // (its bounds would have to be measured again after every change)
    mesh.frustumCulled = false;
    const body = { mesh, loft, part };
    this.bodies.push(body);
    return body;
  }

  // ---------------------------------------------------------------------------
  // Look
  // ---------------------------------------------------------------------------

  /** Colours it. Done once the picture of the Laufsohle's tread is there: until then the one before stays. */
  async wear({ midsole, heel, welt, outsole }: SoleChoice): Promise<void> {
    const { materials } = this;
    const paint = (bodies: Body[], layers: EvaLayer[]) =>
      bodies.forEach(({ mesh }, i) => {
        const [eva] = mesh.material as THREE.MeshPhysicalMaterial[];
        eva.color.set((layers[i] ?? layers[layers.length - 1]).color);
      });
    paint(this.midsole, midsole);
    paint(this.heel, outsole.heelMm ? [{ color: outsole.color, mm: null }] : heel);
    materials.dressWelt(welt ?? { color: midsole[0].color, material: 'eva', style: 'glatt' });
    const tread = await materials.setOutsole(outsole);
    for (const { mesh } of [this.outsole, this.heelOutsole]) mesh.material = [materials.rubber, tread];
  }

  // ---------------------------------------------------------------------------
  // Shape
  // ---------------------------------------------------------------------------

  /** Builds it to this choice and stands the shoe on it, in place of the delivered sole. */
  shape(choice: SoleChoice) {
    const { at, spot } = this;
    const { feather, edge, pull, lift } = at;
    const { outsole, heelInnerMm, heelOuterMm, frontRoll } = choice;
    // (the EVA under it keeps its heights: on a thinner welt the shoe stands that much lower)
    const weltMm = (choice.welt && WELT_MM[choice.welt.material]) ?? at.weltMm;
    this.layWelt(weltMm);
    const heights = resolveHeights(choice, at.heights);
    // (a sole with a heel of its own: that is a block, as high as the sole brings it along)
    const ownHeel = outsole.heelMm !== undefined;
    const heelShape = ownHeel ? 'block' : choice.heelShape;
    if (ownHeel && choice.heelMm === null) heights.heel = heights.ball + Math.max(0, outsole.heelMm! - outsole.mm);
    const heelRollMm = choice.heelRoll ? Math.max(2, Math.min(8, Math.round(heights.heel * 0.3))) : 0;
    const block = heelShape === 'block';
    const top = (s: number) => feather(s) - weltMm;
    const p = sideProfile(heights, { heelShape, frontRoll, heelRollMm }, top);

    /** How much wider one side of the build-up stands on the floor at `s`, mm. */
    const widening = (s: number, side: 1 | -1) =>
      (side > 0 ? heelInnerMm : heelOuterMm) *
      heelZone(s) *
      // at the very heel both sides are one point: no widening there
      smooth(0, 0.5, 2 * Math.sqrt(Math.max(0, s * (1 - s))));
    /** Where a point at height y on the edge lies; `inset`: moved in from the edge, mm. */
    const edgeAt: EdgePoint = (s, side, y, inset = 0) => {
      const depth = Math.max(0, top(s) - y);
      const whole = Math.max(4, top(s) - (s < p.contact ? p.floor(s) : p.bottom(s)));
      const down = Math.pow(Math.min(1, depth / whole), 0.8);
      // a wedge is ground slightly under at the back
      const back = block ? 0 : 0.1 * Math.min(depth, 40) * (1 - smooth(0, 0.16, s));
      const [nx, nz] = edge.out(s, side);
      // (in with the welt at the top, out to the outline on the floor)
      const i = inset + pull(s, side) * (1 - down);
      return [edge.x(s) + back - nx * i, y, edge.z(s, side) + side * widening(s, side) * down - nz * i];
    };

    // Zwischensohle and Absatz, layer by layer from the top down
    const stack = (
      bodies: Body[],
      layers: EvaLayer[],
      total: number,
      sOf: (q: number) => number,
      upper: (s: number) => number,
      lower: (s: number) => number,
      underWelt: boolean
    ) => {
      const ends = layerEnds(layers.slice(0, MAX_LAYERS), total);
      bodies.forEach(({ mesh, loft }, i) => {
        mesh.visible = i < ends.length;
        if (!mesh.visible) return;
        const from = (s: number) => (i ? Math.max(lower(s), upper(s) - ends[i - 1]) : upper(s));
        const to = (s: number) => Math.max(lower(s), upper(s) - ends[i]);
        loft.update({
          roundEnd: underWelt,
          shape: (q, side, r) => {
            const s = sOf(q);
            const y0 = from(s);
            const y1 = Math.min(y0, to(s));
            const h = y0 - y1;
            const step = Math.min(0.5, h * 0.25);
            const y = [y0, y0 - step, (y0 + y1) / 2, y1 + step, y1][r];
            // (under the welt the edge rises with it and stays square: broken, it reads as a dark gap)
            if (r === 0 && underWelt && !i) return edgeAt(s, side, y + lift(s, side));
            return edgeAt(s, side, y, r === 0 || r === 4 ? BREAK_MM * Math.min(1, h / 1.5) : 0);
          },
        });
      });
    };
    const heelLayers = ownHeel ? [{ color: outsole.color, mm: null }] : choice.heel;
    // (one piece: the lowest midsole layer goes down under the heel; a heel chosen in another colour stays one of its own)
    const joined =
      Boolean(this.model.heelOnePiece) &&
      !ownHeel &&
      heelLayers.every(({ color }) => color.toLowerCase() === choice.midsole[choice.midsole.length - 1].color.toLowerCase());
    stack(this.midsole, choice.midsole, heights.ball, full, p.top, joined ? p.bottom : p.mid, true);
    stack(this.heel, heelLayers, heights.heel - heights.ball, stations(0, p.heelEnd), p.mid, p.bottom, false);
    if (joined) for (const { mesh } of this.heel) mesh.visible = false;

    // the outsole glued under it, its lower edge rounded
    const O = outsole.mm;
    const bend = Math.min(1.2, O * 0.25);
    const drops = [0, 0.4, O / 2, O - bend, O - bend * 0.3, O];
    const insets = [BREAK_MM, 0, 0, 0, bend * 0.3, bend];
    const rubber =
      (sOf: (q: number) => number, under: (s: number) => number) =>
      (q: number, side: 1 | -1, r: number): Point => {
        const s = sOf(q);
        const y = under(s);
        const [x, , z] = edgeAt(s, side, y, insets[r]);
        return [x, y - drops[r], z];
      };
    const front = stations(block ? HEEL_BREAST : 0, 1);
    this.outsole.loft.update({
      shape: rubber(front, block ? p.mid : p.bottom),
      roundStart: !block,
      sOf: front,
    });
    this.heelOutsole.mesh.visible = block;
    if (block) {
      const back = stations(0, HEEL_BREAST);
      this.heelOutsole.loft.update({
        shape: rubber(back, p.bottom),
        roundEnd: false,
        sOf: back,
      });
    }

    // a belt covers the welt and its seam
    const { welt } = choice;
    const outlines = welt?.belt ? at.upperOutlines() : [];
    const belted = outlines.length > 1;
    if (belted) this.shapeBelt(welt!.belt!, outlines, p, edgeAt, block);
    this.belt.mesh.visible = belted;
    this.welt.mesh.visible = !belted;
    this.stitches.visible = !belted && welt?.style === 'ziernaht';

    // turned round its middle the upper moves least; it stays, and the floor goes to where the sole ends
    const { tilt } = this.shoe;
    const [x, y] = at.middle;
    tilt.rotation.z = -Math.atan((at.toeX * (p.floor(1) - p.floor(0))) / at.lengthMm);
    tilt.position.set(x, y, 0).sub(spot.set(x, y, 0).applyEuler(tilt.rotation));
    this.show(true);
    const world = ([px, py, pz]: Point): Vec3 => this.group.localToWorld(spot.set(px, py, pz)).toArray();
    // (a hair lower: the ground shadow is taken from the floor upwards and would miss a sole level with it)
    this.floorY = world([HEEL_POINT * at.lengthMm, p.floor(HEEL_POINT) - O - 0.2, 0])[1];
    const mark = (s: number): [Vec3, Vec3] => [
      world(edgeAt(s, this.seen, p.top(s))),
      world(edgeAt(s, this.seen, p.bottom(s))),
    ];
    this.marks = {
      heel: mark(HEEL_POINT),
      ball: mark(BALL_POINT),
      toe: mark(1),
    };
  }

  /** Puts the shoe on its delivered sole again. */
  hide() {
    this.shoe.tilt.rotation.z = 0;
    this.shoe.tilt.position.set(0, 0, 0);
    this.marks = null;
    this.show(false);
  }

  private show(on: boolean) {
    this.group.visible = on;
    for (const { mesh, part } of this.shoe.meshes) if (this.bodies.some((b) => b.part === part)) mesh.visible = !on;
    for (const { geometry, whole, cut } of this.at.scraps) geometry.setIndex(on ? cut : whole);
    this.shoe.tilt.updateMatrixWorld(true);
  }

  /** The welt follows the upper, whatever the heights: only another thickness changes it. */
  private layWelt(mm: number) {
    if (mm === this.weltMm) return;
    this.weltMm = mm;
    const { feather, lift } = this.at;
    this.welt.loft.update({
      shape: (q, side, r) => {
        const s = full(q);
        const [out, down] = WELT[r];
        return this.onWelt(s, side, feather(s) + lift(s, side) - (down ?? mm), out);
      },
    });
  }

  /** Point on the welt, `out` mm outside the sole's edge. */
  private onWelt(s: number, side: 1 | -1, y: number, out: number): Point {
    const { edge, pull } = this.at;
    const [nx, nz] = edge.out(s, side);
    const o = out - pull(s, side);
    return [edge.x(s) + nx * o, y, edge.z(s, side) + nz * o];
  }

  /** Point `h` mm over the feather edge and `out` mm outside the upper. */
  private onUpper(outlines: Outline[], s: number, side: 1 | -1, h: number, out: number): Point {
    const { feather, lengthMm: L } = this.at;
    const k = Math.min(outlines.length - 1.001, Math.max(0, h) / WALL_STEP);
    const [lo, hi, t] = [outlines[Math.floor(k)], outlines[Math.floor(k) + 1], k - Math.floor(k)];
    const [nx, nz] = lo.out(s, side);
    const x = lo.x(s) * (1 - t) + hi.x(s) * t + nx * out;
    const z = lo.z(s, side) * (1 - t) + hi.z(s, side) * t + nz * out;
    return [x, feather(Math.min(1, Math.max(0, x / L))) + h, z];
  }

  /** The seam: evenly spaced stitches round the shoe, on the welt. */
  private sew() {
    const { feather, lift, lengthMm: L } = this.at;
    const track: Point[] = [];
    /** How far the welt rises at each point of the track (round a bumper). */
    const rises: number[] = [];
    for (const side of [1, -1] as const)
      for (let k = 0; k <= 400; k++) {
        const s = full(side > 0 ? k / 400 : 1 - k / 400);
        const [x, , z] = this.onWelt(s, side, 0, -1.5);
        rises.push(lift(s, side));
        track.push([x, feather(Math.min(1, Math.max(0, x / L))) + lift(s, side) + 0.1, z]);
      }
    const way = [0];
    for (let k = 1; k < track.length; k++)
      way.push(way[k - 1] + Math.hypot(track[k][0] - track[k - 1][0], track[k][2] - track[k - 1][2]));
    const total = way[way.length - 1];
    const n = Math.min(MAX_STITCHES, Math.round(total / STITCH_MM));
    const m = new THREE.Matrix4();
    const [ahead, up, across] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let j = 1;
    for (let k = 0; k < n; k++) {
      const d = ((k + 0.5) / n) * total;
      while (j < way.length - 1 && way[j] < d) j++;
      const t = (d - way[j - 1]) / (way[j] - way[j - 1] || 1);
      const [a, b] = [track[j - 1], track[j]];
      const x = a[0] + (b[0] - a[0]) * t;
      const s = Math.min(1, Math.max(0, x / L));
      ahead.set(b[0] - a[0], 0, b[2] - a[2]).normalize();
      ahead.y = ((feather(Math.min(1, s + 0.01)) - feather(Math.max(0, s - 0.01))) / (0.02 * L)) * ahead.x;
      // (where the welt rises round a bumper the seam climbs with it)
      ahead.y += (rises[j] - rises[j - 1]) / (Math.hypot(b[0] - a[0], b[2] - a[2]) || 1);
      ahead.normalize();
      across.crossVectors(ahead, up.set(0, 1, 0)).normalize();
      up.crossVectors(across, ahead);
      m.makeBasis(ahead, up, across).setPosition(x, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      this.stitches.setMatrixAt(k, m);
    }
    this.stitches.count = n;
    this.stitches.instanceMatrix.needsUpdate = true;
  }

  /**
   * A Verschalung / Gürtel: a strip of its height round the shoe (round the toe, the upper sloping in, less
   * high), hugging what it covers: the EVA's edge, the welt's face and the upper. Am Oberleder it starts at the
   * welt's foot; über den gesamten Aufbau on the outsole, and there it reaches at least 2 mm over the welt.
   */
  private shapeBelt(
    { heightMm: height, thickMm: thick, run }: NonNullable<Welt['belt']>,
    outlines: Outline[],
    p: SideProfile,
    at: EdgePoint,
    block: boolean
  ) {
    const { feather, lift } = this.at;
    const top = (s: number) => feather(s) - this.weltMm;
    const whole = run === 'gesamt';
    /** A point `out` mm outside what the band covers at height y (the band ending at `end`). */
    const surface = (s: number, side: 1 | -1, y: number, out: number, end: number): Point => {
      const foot = top(s) + lift(s, side);
      const crown = feather(s) + lift(s, side);
      // the welt's face stands 0.45 out of the EVA's edge
      const face = (yy: number) => at(s, side, yy, -(out + 0.45 * Math.min(1, Math.max(0, yy - foot + 1))));
      if (y <= crown) return face(y);
      const onUpper = (h: number) => this.onUpper(outlines, s, side, h, out);
      // the outline at y: its height over the welt is the welt's where it lies (round the toe, the welt
      // rising steeply, not the welt's at s)
      let h = y - feather(s);
      let [x, wy, z] = onUpper(h);
      for (let i = 0; i < 3; i++) [x, wy, z] = onUpper((h += y - wy));
      // (from the welt's face onto the upper over a few mm, as the rubber lies: on it where it ends)
      const t = smooth(0, 1, (y - crown) / Math.min(BELT_BLEND_MM, Math.max(0.6, end - crown)));
      const [x0, , z0] = face(crown);
      return [x0 + (x - x0) * t, y, z0 + (z - z0) * t];
    };
    const n = BELT_ROWS;
    /** How far along what it covers the band's way off it is squared: it bridges a tighter step, never folding. */
    const reach = Math.max(3, thick * 1.5);
    const columns = new Map<string, { length: number; at: (d: number, out: number) => Point }>();
    /**
     * One cross-section of the band (at s, on one side) from its foot `low`, `width` mm up: by height
     * over the sole's edge and the welt, then along the leather (a strip as wide all round: round the toe,
     * where the upper slopes in, it reaches less high), and at least to `atLeast`: the point `d` mm along what it covers, `out` mm off it, square to it (over
     * the toe the band lies on the upper, not out over it).
     */
    const column = (s: number, side: 1 | -1, low: number, width: number, atLeast: number) => {
      const key = `${s}|${side}`;
      const known = columns.get(key);
      if (known) return known;
      const span = width + 25;
      const onLeather = feather(s) + lift(s, side) + BELT_BLEND_MM;
      let high = low + width;
      for (let k = 1, way = 0, last = surface(s, side, low, 0, Infinity); k <= 40; k++) {
        const y = low + (span * k) / 40;
        const pt = surface(s, side, y, 0, Infinity);
        // (the step in from the welt's face onto the upper takes none of it)
        const d = y <= onLeather ? pt[1] - last[1] : Math.hypot(pt[0] - last[0], pt[1] - last[1], pt[2] - last[2]);
        if (way + d >= width) {
          high = y - (span / 40) * (1 - (width - way) / (d || 1));
          break;
        }
        way += d;
        last = pt;
      }
      high = Math.max(high, atLeast);
      const K = 60;
      const on: Point[] = [];
      const away: Point[] = [];
      const way = [0];
      for (let k = 0; k <= K; k++) {
        const y = low + ((high - low) * k) / K;
        const [pt, o] = [surface(s, side, y, 0, high), surface(s, side, y, 1, high)];
        if (k) way.push(way[k - 1] + Math.hypot(pt[0] - on[k - 1][0], pt[1] - on[k - 1][1], pt[2] - on[k - 1][2]));
        on.push(pt);
        away.push([o[0] - pt[0], o[1] - pt[1], o[2] - pt[2]]);
      }
      const square = on.map((_, k): Point => {
        let [lo, hi] = [k, k];
        while (lo > 0 && way[k] - way[lo - 1] <= reach) lo--;
        while (hi < K && way[hi + 1] - way[k] <= reach) hi++;
        if (lo === hi) [lo, hi] = [Math.max(0, k - 1), Math.min(K, k + 1)];
        const up = [0, 1, 2].map((i) => on[hi][i] - on[lo][i]);
        const o = away[k];
        const along = (o[0] * up[0] + o[1] * up[1] + o[2] * up[2]) / (up[0] ** 2 + up[1] ** 2 + up[2] ** 2 || 1);
        const v = [0, 1, 2].map((i) => o[i] - along * up[i]);
        const l = Math.hypot(v[0], v[1], v[2]) || 1;
        return [v[0] / l, v[1] / l, v[2] / l];
      });
      const length = way[K];
      const at = (d: number, out: number): Point => {
        const target = Math.min(length, Math.max(0, d));
        let k = 1;
        while (k < K && way[k] < target) k++;
        const u = Math.min(1, Math.max(0, (target - way[k - 1]) / (way[k] - way[k - 1] || 1)));
        const [pt, q] = [
          [0, 1, 2].map((i) => on[k - 1][i] + (on[k][i] - on[k - 1][i]) * u),
          [0, 1, 2].map((i) => square[k - 1][i] + (square[k][i] - square[k - 1][i]) * u),
        ];
        const l = Math.hypot(q[0], q[1], q[2]) || 1;
        return [pt[0] + (q[0] / l) * out, pt[1] + (q[1] / l) * out, pt[2] + (q[2] / l) * out];
      };
      const c = { length, at };
      columns.set(key, c);
      return c;
    };
    this.belt.loft.update({
      shape: (q, side, row) => {
        const s = full(q);
        // (top down, as the welt's rows run: so its faces look outwards)
        const r = n + 3 - row;
        const low = whole ? (block && s > HEEL_BREAST ? p.mid(s) : p.bottom(s)) : top(s) + lift(s, side);
        // (über den gesamten Aufbau at least 2 mm onto the upper)
        const crown = feather(s) + lift(s, side);
        const c = column(s, side, low, height, whole ? crown + 2 : -Infinity);
        // r: 0 inside at its foot, 1 its lower edge, up its face, n + 2 its upper edge, n + 3 inside at the top
        if (r === 0) return c.at(0, -0.6);
        if (r === 1) return c.at(0, thick - 0.5);
        if (r === n + 2) return c.at(c.length, thick - 0.5);
        if (r === n + 3) return c.at(c.length, -0.6);
        return c.at(0.3 + (c.length - 0.6) * ((r - 2) / (n - 1)), thick);
      },
    });
  }
  dispose() {
    for (const { geometry, whole } of this.at.scraps) geometry.setIndex(whole);
    for (const { mesh } of this.bodies) mesh.geometry.dispose();
    this.stitches.geometry.dispose();
    (this.stitches.material as THREE.Material).dispose();
    this.stitches.dispose();
    this.materials.dispose();
  }
}
