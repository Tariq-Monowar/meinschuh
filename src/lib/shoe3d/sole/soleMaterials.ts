import * as THREE from 'three';
import type { LeatherTextures } from '../leatherTextures';
import type { Outsole, OutsoleId } from './soleData';

const FOLDER = '/konfigurator/sohle';

/** 1 mm on the shoe in scene units. */
const MM = 0.0076;

/** The Laufsohlen are sheet rubber: one picture of the tread covers this many mm and repeats. */
interface Tread {
  width: number;
  height: number;
  /** A drawn picture repeats as it is; a photo is tiled mirrored, so its edges meet. */
  seamless?: true;
}
const TREADS: Record<OutsoleId, Tread> = {
  'astro-star': { width: 56, height: 48.49, seamless: true },
  'safe-walking-7120': { width: 48, height: 41.56, seamless: true },
  trekking: { width: 76, height: 56.7 },
  netzprofil: { width: 90, height: 67.5 },
};

/** Fine closed-cell grain of ground EVA; one tile is 26 mm wide. */
function foamGrain(): THREE.DataTexture {
  const size = 256;
  const height = new Uint8Array(size * size);
  let seed = 7;
  for (let i = 0; i < height.length; i++) {
    seed = (seed * 16807) % 2147483647;
    height[i] = 120 + (seed % 70);
  }
  const texture = new THREE.DataTexture(height, size, size, THREE.RedFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.repeat.setScalar(1 / 26);
  texture.needsUpdate = true;
  return texture;
}

/**
 * The pictures show the tread in grey: its light and dark is laid on the rubber's colour. (The 3D configurator
 * paints a new picture for every colour, pixel by pixel; on the graphics chip a colour costs nothing.)
 */
const TREAD_FRAGMENT = /* glsl */ `
	float lug = texture2D( map, vMapUv ).r;
	vec3 rubber = uRubber * mix( uGroove, 1.04, lug ) + uShine * max( 0.0, lug - 0.32 );
	diffuseColor.rgb *= sRGBTransferEOTF( vec4( clamp( rubber, 0.0, 1.0 ), 1.0 ) ).rgb;`;

/** EVA and rubber of the built sole. */
export class SoleMaterials {
  /** The midsole. */
  readonly eva: THREE.MeshPhysicalMaterial;
  /** Of the same EVA, for colours of their own. */
  readonly welt: THREE.MeshPhysicalMaterial;
  readonly heel: THREE.MeshPhysicalMaterial;
  /** The outsole's cut edge. */
  readonly rubber: THREE.MeshPhysicalMaterial;
  private readonly tread = new THREE.MeshPhysicalMaterial({ roughness: 0.72, specularIntensity: 0.7, bumpScale: 1.6 * MM });
  private readonly grain = foamGrain();
  private readonly paint = {
    /** The colour as its hex says it, not as linear light. */
    uRubber: { value: new THREE.Vector3() },
    uGroove: { value: 0 },
    uShine: { value: 0 },
  };
  private id: OutsoleId | null = null;
  private underside: Promise<THREE.Material> = Promise.resolve(this.tread);
  private release: (() => void) | null = null;

  constructor(private readonly textures: LeatherTextures) {
    const bumpMap = this.grain;
    this.eva = new THREE.MeshPhysicalMaterial({ roughness: 0.82, specularIntensity: 0.55, bumpMap, bumpScale: 0.05 * MM });
    this.welt = this.eva.clone();
    this.heel = this.eva.clone();
    this.rubber = new THREE.MeshPhysicalMaterial({ roughness: 0.7, specularIntensity: 0.7, bumpMap, bumpScale: 0.03 * MM });
    this.tread.customProgramCacheKey = () => 'tread';
    this.tread.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.paint);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uRubber;\nuniform float uGroove;\nuniform float uShine;')
        .replace('#include <map_fragment>', TREAD_FRAGMENT);
    };
  }

  /** Colours the rubber; gives the underside's material once its picture is there (none: the plain rubber). */
  setOutsole({ id, color }: Outsole): Promise<THREE.Material> {
    this.rubber.color.set(color);
    // The pictures show black rubber, with nearly black grooves, and little light reaches the underside: white
    // rubber turned grey. So the lighter the rubber, the shallower the grooves and the brighter the tread; on
    // black rubber the light on the raised lugs shows it.
    const { uRubber, uGroove, uShine } = this.paint;
    const hex = parseInt(color.slice(1), 16);
    uRubber.value.set(hex >> 16, (hex >> 8) & 255, hex & 255).divideScalar(255);
    const light = 0.2126 * uRubber.value.x + 0.7152 * uRubber.value.y + 0.0722 * uRubber.value.z;
    uGroove.value = 0.62 + 0.2 * light * light;
    uShine.value = 0.3725 * (1 - light) * (1 - light);
    this.tread.color.setScalar(1 + 0.8 * light * light);
    if (id !== this.id) {
      this.id = id;
      this.underside = this.load(id);
    }
    return this.underside;
  }

  private async load(id: OutsoleId): Promise<THREE.Material> {
    const { width, height, seamless } = TREADS[id];
    const args = [`${FOLDER}/${id}-v1.webp`, 'height', !seamless] as const;
    const picture = await this.textures.use(...args).catch(() => null);
    const release = () => this.textures.release(...args);
    if (id !== this.id) {
      // (another one was picked meanwhile)
      if (picture) release();
      return this.underside;
    }
    if (!picture) {
      this.id = null;
      return this.rubber;
    }
    // (in the engine pictures lie upside down, see LeatherTextures)
    picture.repeat.set(1 / width, -1 / height);
    picture.offset.y = 1;
    this.tread.map = this.tread.bumpMap = picture;
    this.release?.();
    this.release = release;
    return this.tread;
  }

  dispose() {
    this.release?.();
    for (const thing of [this.eva, this.welt, this.heel, this.rubber, this.tread, this.grain]) thing.dispose();
  }
}
