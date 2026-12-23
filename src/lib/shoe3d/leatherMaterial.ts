import * as THREE from 'three';
import { installShoeShader } from './leatherShader';
import type { LeatherTextures } from './leatherTextures';
import type { ThreadUniforms } from './thread';
import type { PartFinish } from './types';

const WHITE = new THREE.Color(1, 1, 1);

/** Under a lacquer the leather's own gloss: only the thin lacquer shines, in sharp glints. */
const LACQUERED_SPECULAR = 0.1;

export interface LeatherMaterial {
  material: THREE.MeshPhysicalMaterial;
  /** Mirrors the studio at its own strength: its environment has to turn with the light (see studio.ts). */
  mirrors: boolean;
  dispose(): void;
}

/** One finish as a material, its photos already on the GPU. Never changed later: a new finish is a new material. */
export async function createLeatherMaterial(
  { look, color }: PartFinish,
  textures: LeatherTextures,
  environment: THREE.Texture | null,
  rest: THREE.Matrix4,
  thread: ThreadUniforms
): Promise<LeatherMaterial> {
  const mirrored = Boolean(look.mirrored);
  // a photo that does not load (network) leaves the leather in its plain colour
  const photo = (url: string | undefined, kind: 'color' | 'height') =>
    url ? textures.use(url, kind, mirrored).catch(() => null) : null;
  const [map, relief] = await Promise.all([photo(look.texture, 'color'), photo(look.relief, 'height')]);
  const height = map ? relief : null;
  const bump = height ?? map;

  const material = new THREE.MeshPhysicalMaterial({
    color,
    map,
    bumpMap: bump,
    bumpScale: bump ? look.bump ?? 0.05 : 0,
    roughness: look.roughness,
    metalness: look.metalness ?? 0,
    specularIntensity: look.lacquer ? LACQUERED_SPECULAR : look.specular ?? 1,
  });
  if (look.sheen) {
    material.sheen = look.sheen.strength;
    material.sheenRoughness = look.sheen.roughness;
    material.sheenColor.copy(material.color).lerp(WHITE, look.sheen.tint);
  }
  if (look.lacquer) {
    material.clearcoat = look.lacquer.strength;
    material.clearcoatRoughness = look.lacquer.roughness;
    // with an environment of its own, three takes the material's strength instead of the scene's
    material.envMap = environment;
    material.envMapIntensity = look.lacquer.mirror;
  }
  installShoeShader(
    material,
    thread,
    map
      ? {
          mode: look.mode ?? 'grain',
          repeat: look.repeat ?? 1.5,
          contrast: look.contrast ?? 1,
          deepRelief: Boolean(height),
          rest,
        }
      : undefined
  );

  return {
    material,
    mirrors: Boolean(look.lacquer),
    dispose() {
      material.dispose();
      if (look.texture && map) textures.release(look.texture, 'color', mirrored);
      if (look.relief && relief) textures.release(look.relief, 'height', mirrored);
    },
  };
}

/** Two parts with the same key share one material. */
export const finishKey = ({ look, color }: PartFinish) => `${color.toLowerCase()}|${JSON.stringify(look)}`;
