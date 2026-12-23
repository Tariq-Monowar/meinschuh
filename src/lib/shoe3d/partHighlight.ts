import * as THREE from 'three';
import type { ShoeLight } from './types';

/** Colour of the line round the selected part: the portal's green, with a white rim to stand out on every leather. */
export const LIGHT_COLOR = '#2e9e63';

const ID_VERTEX = 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }';
/** red: number of the part, green: it is lit up */
const ID_FRAGMENT = 'uniform vec2 uId; void main() { gl_FragColor = vec4( uId, 0.0, 1.0 ); }';

const LINE_FRAGMENT = /* glsl */ `
uniform sampler2D tIds;
uniform vec2 uTexel;
uniform float uLit;
uniform float uHovered;
uniform float uWidth;
uniform vec3 uColor;
varying vec2 vUv;
float lit( vec2 away ) { return step( 0.5, texture2D( tIds, vUv + away ).g ); }
vec4 over( vec4 top, vec4 under ) {
	float a = top.a + under.a * ( 1.0 - top.a );
	return vec4( ( top.rgb * top.a + under.rgb * under.a * ( 1.0 - top.a ) ) / max( a, 0.001 ), a );
}
void main() {
	vec2 here = texture2D( tIds, vUv ).rg;
	float line = 0.0;
	float rim = 0.0;
	if ( uLit > 0.5 && here.g < 0.5 ) {
		// how much of a small disc round the pixel lies on the part: a soft-edged line outside of it
		float gap = 0.0;
		for ( int i = 0; i < 8; i ++ ) {
			float a = float( i ) * 0.3926991;
			vec2 d = vec2( cos( a ), sin( a ) ) * uTexel * uWidth;
			line += lit( d * 0.55 ) + lit( - d * 0.55 ) + lit( d ) + lit( - d );
			vec2 outer = vec2( lit( d * 1.7 ), lit( - d * 1.7 ) );
			rim += outer.x + outer.y;
			gap += outer.x * outer.y;
		}
		// (the part on both sides: a slit in it, the hole of an eyelet, the room between two laces)
		float open = 1.0 - smoothstep( 0.55, 0.75, gap / 8.0 );
		// (one pixel of the part coming through its neighbour draws no ring)
		line = open * smoothstep( 0.05, 0.18, line / 32.0 );
		rim = open * smoothstep( 0.1, 0.26, rim / 16.0 ) * 0.75;
	}
	float hover = uHovered > 0.0 && here.g * uLit < 0.5 && abs( here.r * 255.0 - uHovered ) < 0.5 ? 0.2 : 0.0;
	vec4 ink = over( vec4( uColor, line ), over( vec4( vec3( 1.0 ), rim ), vec4( uColor, hover ) ) );
	if ( ink.a < 0.004 ) discard;
	gl_FragColor = ink;
}`;

/**
 * Which part lies where on the picture, drawn by the GPU into a hidden image with one number per part. It
 * serves the line round the selected parts, the light on the part under the pointer, and the picking: a click
 * reads a few pixels of it. (Casting a ray against the shoe's 290,000 triangles on every pointer move kept
 * the processor busy.)
 */
export class PartHighlight {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    generateMipmaps: false,
  });
  private readonly ids = new THREE.Scene();
  private readonly proxies: { proxy: THREE.Mesh; mesh: THREE.Mesh }[] = [];
  private readonly materials: THREE.ShaderMaterial[] = [];
  private readonly parts: string[] = [];
  private readonly lineScene = new THREE.Scene();
  private readonly lineCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly line: THREE.ShaderMaterial;
  private readonly sheet = new THREE.PlaneGeometry(2, 2);
  private light: ShoeLight['parts'] = [];
  /** The camera or the shoe changed since the image was drawn. */
  stale = true;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    color: string
  ) {
    this.ids.matrixWorldAutoUpdate = false;
    this.line = new THREE.ShaderMaterial({
      uniforms: {
        tIds: { value: this.target.texture },
        uTexel: { value: new THREE.Vector2(1, 1) },
        uLit: { value: 0 },
        uHovered: { value: 0 },
        uWidth: { value: 3 },
        uColor: { value: new THREE.Color(color).convertLinearToSRGB() },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      fragmentShader: LINE_FRAGMENT,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    const quad = new THREE.Mesh(this.sheet, this.line);
    quad.frustumCulled = false;
    this.lineScene.add(quad);
  }

  /** Adds a mesh; part null: it only covers what lies behind it. */
  add(mesh: THREE.Mesh, part: string | null) {
    let id = part ? this.parts.indexOf(part) + 1 : 0;
    if (part && !id) id = this.parts.push(part);
    this.materials[id] ??= new THREE.ShaderMaterial({
      uniforms: { uId: { value: new THREE.Vector2(id / 255, part && this.light.includes(part) ? 1 : 0) } },
      vertexShader: ID_VERTEX,
      fragmentShader: ID_FRAGMENT,
      side: THREE.DoubleSide,
    });
    const proxy = new THREE.Mesh(mesh.geometry, this.materials[id]);
    proxy.matrixWorldAutoUpdate = false;
    this.ids.add(proxy);
    this.proxies.push({ proxy, mesh });
  }

  remove(meshes: THREE.Mesh[]) {
    for (const mesh of meshes) {
      const i = this.proxies.findIndex((p) => p.mesh === mesh);
      if (i >= 0) this.ids.remove(this.proxies.splice(i, 1)[0].proxy);
    }
  }

  /** The parts with a line round them. */
  setLight(parts: ShoeLight['parts']) {
    this.light = parts;
    this.parts.forEach((part, i) => (this.materials[i + 1].uniforms.uId.value.y = parts.includes(part) ? 1 : 0));
    this.stale = true;
  }

  setSize(width: number, height: number, ratio: number) {
    this.target.setSize(Math.max(1, Math.round(width * ratio)), Math.max(1, Math.round(height * ratio)));
    this.line.uniforms.uTexel.value.set(1 / this.target.width, 1 / this.target.height);
    this.line.uniforms.uWidth.value = 2.9 * ratio;
    this.stale = true;
  }

  private drawIds(camera: THREE.Camera) {
    if (!this.stale) return;
    this.stale = false;
    for (const { proxy, mesh } of this.proxies) {
      proxy.visible = mesh.visible && (mesh.parent?.visible ?? true);
      proxy.matrixWorld.copy(mesh.matrixWorld);
    }
    const { renderer } = this;
    const [color, alpha] = [renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.ids, camera);
    renderer.setRenderTarget(null);
    renderer.setClearColor(color, alpha);
  }

  /** Draws the line and the light over the picture just rendered. */
  draw(camera: THREE.Camera, hovered: string | null) {
    const lit = this.light.length > 0;
    const under = hovered ? this.parts.indexOf(hovered) + 1 : 0;
    if (!lit && !under) return;
    this.drawIds(camera);
    this.line.uniforms.uLit.value = lit ? 1 : 0;
    this.line.uniforms.uHovered.value = under;
    this.renderer.autoClear = false;
    this.renderer.render(this.lineScene, this.lineCamera);
    this.renderer.autoClear = true;
  }

  /** The part at a point of the stage (shares of its width and height from the top left), or null. */
  async partAt(x: number, y: number, camera: THREE.Camera): Promise<string | null> {
    this.drawIds(camera);
    const { width, height } = this.target;
    // a few pixels round the pointer, the nearest part wins: laces and eyelets are thin
    const reach = 2;
    const side = 2 * reach + 1;
    if (width < side || height < side) return null;
    const left = THREE.MathUtils.clamp(Math.floor(x * width) - reach, 0, width - side);
    const top = THREE.MathUtils.clamp(Math.floor((1 - y) * height) - reach, 0, height - side);
    const pixels = new Uint8Array(side * side * 4);
    await this.renderer.readRenderTargetPixelsAsync(this.target, left, top, side, side, pixels);
    let best = 0;
    let nearest = Infinity;
    for (let i = 0; i < side * side; i++) {
      const id = pixels[i * 4];
      const d = ((i % side) - reach) ** 2 + (Math.floor(i / side) - reach) ** 2;
      if (id && d < nearest) [best, nearest] = [id, d];
    }
    return best ? this.parts[best - 1] : null;
  }

  /** For every part in sight a place well inside it, in % of a picture taken with `camera`. Waits for the GPU. */
  spots(camera: THREE.Camera, width: number, height: number): Record<string, { x: number; y: number }> {
    this.setSize(width, height, 1);
    this.drawIds(camera);
    const pixels = new Uint8Array(width * height * 4);
    this.renderer.readRenderTargetPixels(this.target, 0, 0, width, height, pixels);

    // how far every pixel is from the border of its part (in thirds of a pixel): once down, once up
    const far = new Uint16Array(width * height);
    const id = (i: number) => pixels[i * 4];
    const reach = (i: number, to: number, step: number) => (id(i) === id(to) ? far[to] + step : 0);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const up = i - width;
        far[i] = Math.min(reach(i, i - 1, 3), reach(i, up - 1, 4), reach(i, up, 3), reach(i, up + 1, 4));
      }
    }
    const best = this.parts.map(() => ({ at: -1, far: -1 }));
    for (let y = height - 2; y > 0; y--) {
      for (let x = width - 2; x > 0; x--) {
        const i = y * width + x;
        const down = i + width;
        far[i] = Math.min(far[i], reach(i, i + 1, 3), reach(i, down + 1, 4), reach(i, down, 3), reach(i, down - 1, 4));
        const part = id(i) && best[id(i) - 1];
        if (part && far[i] > part.far) Object.assign(part, { at: i, far: far[i] });
      }
    }
    const percent = (share: number) => Math.round(share * 1000) / 10;
    return Object.fromEntries(
      best.flatMap(({ at }, i) =>
        at < 0
          ? []
          : // (the image's first row is the lowest)
            [[this.parts[i], { x: percent(((at % width) + 0.5) / width), y: percent(1 - (Math.floor(at / width) + 0.5) / height) }]]
      )
    );
  }

  dispose() {
    this.target.dispose();
    this.sheet.dispose();
    this.line.dispose();
    this.materials.forEach((m) => m?.dispose());
  }
}
