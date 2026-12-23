import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';

/**
 * The light the shoe stands in (values of the 3D configurator, tuned there against photos):
 * - an even fill does most of the lighting, so no side of the shoe falls dark;
 * - a studio of light boxes gives leather its highlights. The boxes turn with the camera, like a shoe on a
 *   turntable under fixed lamps, so the side facing the viewer always has its sheen;
 * - one light from almost straight above casts the shoe's own shadows.
 * Everything here is drawn once; per frame only the direction of the light boxes changes.
 */
const ENVIRONMENT_INTENSITY = 0.173;
const ENVIRONMENT_SIZE = 128;

/** Where the shoe stands: the floor under the delivered sole. */
export const FLOOR_Y = -0.72;

interface LightBox {
  color?: string;
  intensity: number;
  position: [number, number, number];
  size: [number, number];
}
const LIGHT_BOXES: LightBox[] = [
  // overhead, the key light up and to the left behind the viewer, two rim strips behind the shoe, the floor
  { intensity: 8, position: [0, 6, 0], size: [8, 6] },
  { intensity: 20, position: [-4, 3, 4], size: [3.5, 2.8] },
  { intensity: 20, position: [-5, 1.5, -4], size: [0.8, 5] },
  { intensity: 20, position: [5, 1.5, -4], size: [0.8, 5] },
  { color: '#575757', intensity: 1, position: [0, -2, 0], size: [12, 12] },
];

function bakeEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#a0a0a0');
  const plane = new THREE.PlaneGeometry();
  const materials: THREE.Material[] = [];
  for (const { color = '#ffffff', intensity, position, size } of LIGHT_BOXES) {
    const material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false });
    material.color.set(color).multiplyScalar(intensity);
    materials.push(material);
    const box = new THREE.Mesh(plane, material);
    box.position.set(...position);
    box.scale.set(size[0], size[1], 1);
    // (straight above and below lookAt has no up direction of its own)
    if (position[0] === 0 && position[2] === 0) box.rotation.x = position[1] > 0 ? Math.PI / 2 : -Math.PI / 2;
    else box.lookAt(0, 0, 0);
    room.add(box);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(room, 0, 0.1, 100, { size: ENVIRONMENT_SIZE });
  pmrem.dispose();
  plane.dispose();
  materials.forEach((m) => m.dispose());
  return target;
}

/** The soft shadow under the shoe: its depth seen from the floor, blurred. Drawn when the shoe changes height. */
class GroundShadow {
  readonly group = new THREE.Group();
  private readonly size = 6;
  private readonly plane = new THREE.PlaneGeometry(this.size, this.size).rotateX(Math.PI / 2);
  private readonly target = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: false });
  private readonly blurred = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: false, depthBuffer: false });
  private readonly camera: THREE.OrthographicCamera;
  private readonly depth = new THREE.MeshDepthMaterial({ depthTest: false, depthWrite: false });
  private readonly blurH = new THREE.ShaderMaterial({ ...HorizontalBlurShader, depthTest: false });
  private readonly blurV = new THREE.ShaderMaterial({ ...VerticalBlurShader, depthTest: false });
  private readonly floor: THREE.MeshBasicMaterial;
  private readonly sheet = new THREE.Mesh(this.plane);

  constructor() {
    const half = this.size / 2;
    this.camera = new THREE.OrthographicCamera(-half, half, half, -half, 0, 2.5);
    this.blurH.uniforms = THREE.UniformsUtils.clone(HorizontalBlurShader.uniforms);
    this.blurV.uniforms = THREE.UniformsUtils.clone(VerticalBlurShader.uniforms);
    this.depth.onBeforeCompile = (shader) => {
      shader.uniforms.ucolor = { value: new THREE.Color('#181512') };
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', 'uniform vec3 ucolor;\nvoid main() {')
        .replace('vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'vec4( ucolor * fragCoordZ * 2.0, 1.0 - fragCoordZ );');
    };
    this.floor = new THREE.MeshBasicMaterial({
      map: this.target.texture,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.plane, this.floor);
    mesh.scale.set(1, -1, 1);
    mesh.rotation.x = -Math.PI / 2;
    this.group.rotation.x = Math.PI / 2;
    this.group.position.y = FLOOR_Y;
    this.group.add(mesh, this.camera);
  }

  /** Compiles the shadow's shaders beside the page, so the first shadow does not wait for them. */
  async prepare(renderer: THREE.WebGLRenderer) {
    const { plane, camera, target } = this;
    const warm = new THREE.Scene();
    for (const material of [this.depth, this.blurH, this.blurV]) warm.add(new THREE.Mesh(plane, material));
    // (a material drawn into a target is another program than on the canvas)
    renderer.setRenderTarget(target);
    const ready = renderer.compileAsync(warm, camera);
    renderer.setRenderTarget(null);
    await ready;
  }

  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, floorY: number) {
    const { group, camera, target, blurred, sheet } = this;
    group.position.y = floorY;
    group.updateMatrixWorld(true);
    const background = scene.background;
    group.visible = false;
    scene.background = null;
    scene.overrideMaterial = this.depth;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    scene.background = background;
    group.visible = true;
    for (const strength of [2.2, 0.88]) {
      sheet.material = this.blurH;
      this.blurH.uniforms.tDiffuse.value = target.texture;
      this.blurH.uniforms.h.value = strength / 256;
      renderer.setRenderTarget(blurred);
      renderer.render(sheet, camera);
      sheet.material = this.blurV;
      this.blurV.uniforms.tDiffuse.value = blurred.texture;
      this.blurV.uniforms.v.value = strength / 256;
      renderer.setRenderTarget(target);
      renderer.render(sheet, camera);
    }
    renderer.setRenderTarget(null);
  }

  dispose() {
    this.plane.dispose();
    this.target.dispose();
    this.blurred.dispose();
    for (const m of [this.depth, this.blurH, this.blurV, this.floor]) m.dispose();
  }
}

export class Studio {
  /** The light boxes as leathers mirror them; there once `prepare` has run. */
  environment: THREE.Texture | null = null;
  private environmentTarget: THREE.WebGLRenderTarget | null = null;
  private readonly ground = new GroundShadow();
  private readonly rotation = new THREE.Euler();

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene
  ) {
    const fill = new THREE.HemisphereLight('#ffffff', '#e6e6e6', 1.58);
    const top = new THREE.DirectionalLight('#ffffff', 0.47);
    top.position.set(0.6, 8, 1.5);
    top.castShadow = true;
    top.shadow.mapSize.set(1024, 1024);
    top.shadow.bias = -0.0001;
    scene.add(fill, top, this.ground.group);

    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the shoe stands still, only the camera moves: shadows are drawn when the shoe changes
    renderer.shadowMap.autoUpdate = false;
  }

  /** Draws the light boxes' environment (once, about 0.1 s on an office computer). */
  async prepare() {
    this.environmentTarget = bakeEnvironment(this.renderer);
    this.environment = this.environmentTarget.texture;
    this.scene.environment = this.environment;
    this.scene.environmentIntensity = ENVIRONMENT_INTENSITY;
    await this.ground.prepare(this.renderer);
  }

  /** Draws both shadows again (the shoe came in, or its sole changed). */
  castShadows(floorY: number) {
    this.renderer.shadowMap.needsUpdate = true;
    this.ground.draw(this.renderer, this.scene, floorY);
  }

  /** From below the floor the ground shadow would cover the sole. */
  showGround(on: boolean) {
    this.ground.group.visible = on;
  }

  /** Turns the light boxes with the camera. */
  follow(camera: THREE.Camera, mirrors: Iterable<THREE.MeshPhysicalMaterial>) {
    this.rotation.set(0, Math.atan2(camera.position.x, camera.position.z), 0);
    this.scene.environmentRotation.copy(this.rotation);
    for (const material of mirrors) material.envMapRotation.copy(this.rotation);
  }

  dispose() {
    this.environmentTarget?.dispose();
    this.ground.dispose();
  }
}
