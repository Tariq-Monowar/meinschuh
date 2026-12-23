import * as THREE from 'three';

/** Leathers kept on the GPU while no part wears them (a 1024 px photo with its mip levels is 5.6 MB). */
const SPARE_TEXTURES = 4;

export type TextureKind = 'color' | 'height' | 'mask';

interface Entry {
  texture: Promise<THREE.Texture>;
  /** Materials using it now. */
  uses: number;
}

/**
 * The leather photos of one stage. Decoded by the browser off the main thread, uploaded once, their pixels in
 * RAM freed right after; photos no part wears any more leave the GPU, the oldest first.
 */
export class LeatherTextures {
  private entries = new Map<string, Entry>();
  private closed = false;

  constructor(private renderer: THREE.WebGLRenderer) {}

  /** The photo at `url`, ready on the GPU. Every `use` needs a `release` with the same arguments. */
  async use(url: string, kind: TextureKind, mirrored = false): Promise<THREE.Texture> {
    const key = `${kind}|${mirrored}|${url}`;
    let entry = this.entries.get(key);
    if (!entry) {
      entry = { texture: this.load(url, kind, mirrored), uses: 0 };
      this.entries.set(key, entry);
      entry.texture.catch(() => this.entries.delete(key));
    } else {
      // (the most recently used stay longest)
      this.entries.delete(key);
      this.entries.set(key, entry);
    }
    entry.uses += 1;
    return entry.texture;
  }

  release(url: string, kind: TextureKind, mirrored = false) {
    const entry = this.entries.get(`${kind}|${mirrored}|${url}`);
    if (entry) entry.uses -= 1;
    const spare = [...this.entries].filter(([, e]) => e.uses <= 0);
    for (const [key, e] of spare.slice(0, Math.max(0, spare.length - SPARE_TEXTURES))) {
      this.entries.delete(key);
      void e.texture.then((t) => t.dispose()).catch(() => undefined);
    }
  }

  private async load(url: string, kind: TextureKind, mirrored: boolean): Promise<THREE.Texture> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} ${url}`);
    const bitmap = await createImageBitmap(await response.blob(), {
      colorSpaceConversion: 'none',
      premultiplyAlpha: 'none',
    });
    const texture = new THREE.Texture(bitmap as unknown as HTMLImageElement);
    texture.flipY = false;
    // (one byte per pixel instead of four)
    if (kind === 'mask') texture.format = THREE.RedFormat;
    texture.colorSpace = kind === 'color' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    if (this.closed) {
      bitmap.close();
      throw new Error('stage closed');
    }
    this.renderer.initTexture(texture);
    bitmap.close();
    return texture;
  }

  dispose() {
    this.closed = true;
    for (const { texture } of this.entries.values()) void texture.then((t) => t.dispose()).catch(() => undefined);
    this.entries.clear();
  }
}
