import * as THREE from 'three';
import type { LeatherTextures } from '../leatherTextures';
import type { Outsole, OutsoleId, Welt } from './soleData';

const FOLDER = '/konfigurator/sohle';

/** 1 mm on the shoe in scene units. */
const MM = 0.0076;

/** Sheet rubber: one picture of the tread covers this many mm and repeats. null: the picture is the whole sole. */
interface Sheet {
  width: number;
  height: number;
  /** The picture is one exact repeat of the sheet; any other is tiled mirrored, so its edges meet. */
  seamless?: true;
}
const TREADS: Record<OutsoleId, Sheet | null> = {
  'astro-star': { width: 56, height: 48.49, seamless: true },
  'safe-walking-7120': { width: 48, height: 41.56, seamless: true },
  trekking: { width: 48.36, height: 45.95, seamless: true },
  netzprofil: { width: 33.36, height: 35.26, seamless: true },
  'zeus-su621': null,
  friedrich: null,
  zegama: null,
  'jumping-519': null,
  'roccia-newflex': null,
  'roccia-1136': null,
  'roccia-1136-caramel': null,
  'gloxi-cut-9105': null,
  'eton-2055': null,
};

/**
 * Pictures rendered from the tread's real geometry (scripts/); trekking and netzprofil are one exact
 * repeat cut from the catalogue's photo; the others are that photo.
 */
const VERSION: Partial<Record<OutsoleId, number>> = {
  'astro-star': 2,
  'safe-walking-7120': 2,
  zegama: 3,
  'jumping-519': 3,
  trekking: 2,
  netzprofil: 2,
  'roccia-newflex': 2,
  'roccia-1136': 2,
  'roccia-1136-caramel': 2,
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
 * Ribbed welt: even notches across the strip, wheeled in; one is this wide, mm. Light and dark from `low` to 255;
 * the higher `edge`, the narrower the light on top of each rib.
 */
const RIB_MM = 2.4;
function ribs(low: number, colour: boolean, edge = 0.5): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const v = low + (255 - low) * Math.sin((Math.PI * (i + 0.5)) / size) ** edge;
    data.set([v, v, v, 255], i * 4);
  }
  const texture = new THREE.DataTexture(data, size, 1);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.repeat.setScalar(1 / RIB_MM);
  if (colour) texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Shade does not show on black: there the light on top of the ribs draws the notches, as on real black leather.
 * Leather darker than this (0–1) counts as black; so much white is in the light on its ribs.
 */
const BLACK = 0.1;
const RIB_SHINE = 0.1;
const WHITE = new THREE.Color('#ffffff');

/** How light a colour looks as its hex says it, 0–1. */
function lightness(color: string) {
  const hex = parseInt(color.slice(1), 16);
  return (0.2126 * (hex >> 16) + 0.7152 * ((hex >> 8) & 255) + 0.0722 * (hex & 255)) / 255;
}

const WELT_LOOK: Record<Welt['material'], { roughness: number; specular: number; grain: number }> = {
  leder: { roughness: 0.46, specular: 1, grain: 0.02 },
  eva: { roughness: 0.82, specular: 0.55, grain: 0.05 },
  gummi: { roughness: 0.62, specular: 0.8, grain: 0.01 },
};

/**
 * The pictures show the tread in grey: its light and dark is laid on the rubber's colour. (The 3D configurator
 * paints a new picture for every colour, pixel by pixel; on the graphics chip a colour costs nothing.)
 */
const TREAD_FRAGMENT = /* glsl */ `
	vec3 picture = texture2D( map, vMapUv ).rgb;
	float lug = picture.r;
	vec3 rubber = uRubber * mix( uGroove, 1.04, lug ) + uShine * max( 0.0, lug - 0.32 );
	// (the maker's yellow badge keeps its colour on every rubber)
	rubber = mix( rubber, picture, smoothstep( 0.25, 0.45, picture.r - picture.b ) );
	diffuseColor.rgb *= sRGBTransferEOTF( vec4( clamp( rubber, 0.0, 1.0 ), 1.0 ) ).rgb;`;

/** EVA and rubber of the built sole. */
export class SoleMaterials {
  readonly welt: THREE.MeshPhysicalMaterial;
  /** The outsole's cut edge. */
  readonly rubber: THREE.MeshPhysicalMaterial;
  private readonly tread = new THREE.MeshPhysicalMaterial({
    roughness: 0.6,
    specularIntensity: 0.7,
    bumpScale: 1.6 * MM,
  });
  private readonly grain = foamGrain();
  private ribs: { notches: THREE.Texture; shade: THREE.Texture; shine: THREE.Texture } | null = null;
  private readonly layers: THREE.MeshPhysicalMaterial[] = [];
  private readonly paint = {
    /** The colour as its hex says it, not as linear light. */
    uRubber: { value: new THREE.Vector3() },
    uGroove: { value: 0 },
    uShine: { value: 0 },
  };
  /** The tread on the sole now: its picture and size */
  private worn: string | null = null;
  private underside: Promise<THREE.Material> = Promise.resolve(this.tread);
  private release: (() => void) | null = null;

  constructor(private readonly textures: LeatherTextures) {
    const bumpMap = this.grain;
    this.welt = this.layer();
    this.rubber = new THREE.MeshPhysicalMaterial({
      roughness: 0.7,
      specularIntensity: 0.7,
      bumpMap,
      bumpScale: 0.03 * MM,
    });
    this.tread.customProgramCacheKey = () => 'tread';
    this.tread.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.paint);
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uRubber;\nuniform float uGroove;\nuniform float uShine;'
        )
        .replace('#include <map_fragment>', TREAD_FRAGMENT);
    };
  }

  /** One more layer of EVA, with a colour of its own. */
  layer(): THREE.MeshPhysicalMaterial {
    const bumpMap = this.grain;
    const eva = new THREE.MeshPhysicalMaterial({
      roughness: 0.82,
      specularIntensity: 0.55,
      bumpMap,
      bumpScale: 0.05 * MM,
    });
    this.layers.push(eva);
    return eva;
  }

  dressWelt({ color, material, style }: Welt) {
    const { welt } = this;
    const look = WELT_LOOK[material];
    const ribbed = style === 'gerippt';
    const black = ribbed && lightness(color) < BLACK;
    if (ribbed) this.ribs ??= { notches: ribs(42, false), shade: ribs(140, true), shine: ribs(40, true, 2) };
    const map = ribbed ? this.ribs![black ? 'shine' : 'shade'] : null;
    if (map !== welt.map) welt.needsUpdate = true;
    welt.map = map;
    welt.bumpMap = ribbed ? this.ribs!.notches : this.grain;
    welt.bumpScale = (ribbed ? 0.7 : look.grain) * MM;
    welt.roughness = look.roughness;
    welt.specularIntensity = look.specular;
    welt.color.set(color);
    if (black) welt.color.lerp(WHITE, RIB_SHINE);
  }

  /** Colours the rubber; gives the underside's material once its picture is there (none: the plain rubber). */
  setOutsole({ id, tread, color }: Outsole): Promise<THREE.Material> {
    this.rubber.color.set(color);
    if (!tread && !id) {
      this.worn = null;
      return Promise.resolve(this.rubber);
    }
    // The pictures show black rubber, with nearly black grooves, and little light reaches the underside: white
    // rubber turned grey. So the lighter the rubber, the shallower the grooves and the brighter the tread; on
    // black rubber the light on the raised lugs shows it.
    const { uRubber, uGroove, uShine } = this.paint;
    const hex = parseInt(color.slice(1), 16);
    uRubber.value.set(hex >> 16, (hex >> 8) & 255, hex & 255).divideScalar(255);
    const light = 0.2126 * uRubber.value.x + 0.7152 * uRubber.value.y + 0.0722 * uRubber.value.z;
    uGroove.value = 0.62 + 0.2 * light * light;
    uShine.value = 0.3725 * (1 - light) * (1 - light);
    // (hardly any light comes from the floor: black rubber takes more of it, or its tread is not to be seen)
    this.tread.color.setScalar(1 + 0.8 * light * light + 1.6 * (1 - light) ** 4);
    const key = tread ? `${tread.url}|${tread.tile}` : id!;
    if (key !== this.worn) {
      this.worn = key;
      this.underside = tread
        ? this.load(key, tread.url, tread.tile ? { width: tread.tile[0], height: tread.tile[1], seamless: true } : null)
        : this.load(key, `${FOLDER}/${id}-v${VERSION[id!] ?? 1}.webp`, TREADS[id!]);
    }
    return this.underside;
  }

  private async load(key: string, url: string, sheet: Sheet | null): Promise<THREE.Material> {
    const { width, height, seamless } = sheet ?? {
      width: 1,
      height: 1,
      seamless: true,
    };
    const args = [url, 'height', !seamless] as const;
    const picture = await this.textures.use(...args).catch(() => null);
    const release = () => this.textures.release(...args);
    if (key !== this.worn) {
      // (another one was picked meanwhile)
      if (picture) release();
      return this.worn ? this.underside : this.rubber;
    }
    if (!picture) {
      this.worn = null;
      return this.rubber;
    }
    // (in the engine pictures lie upside down, see LeatherTextures)
    picture.repeat.set(1 / width, -1 / height);
    picture.offset.y = 1;
    // (the underside's places in mm, or as shares of the whole sole: see soleLoft)
    picture.channel = sheet ? 1 : 0;
    if (this.tread.map?.channel !== picture.channel) this.tread.needsUpdate = true;
    this.tread.map = this.tread.bumpMap = picture;
    this.release?.();
    this.release = release;
    return this.tread;
  }

  dispose() {
    this.release?.();
    this.ribs?.notches.dispose();
    this.ribs?.shade.dispose();
    this.ribs?.shine.dispose();
    for (const thing of [...this.layers, this.rubber, this.tread, this.grain]) thing.dispose();
  }
}
