import * as THREE from 'three';
import type { LeatherTextures } from './leatherTextures';
import type { ShoeModel } from './types';

/** Read by the shader of a leather: the thread of the part it is on. */
export interface ThreadUniforms {
  /** Where the stitches are, on the model's own texture coordinates */
  uThreadMap: { value: THREE.Texture };
  uThread: { value: THREE.Color };
  /** 0: the stitches stay as the leather or the delivered model shows them */
  uThreadOn: { value: number };
}

/**
 * The thread of the seams, a colour of its own for every part. The pictures of the stitches (one of the whole shoe,
 * or one per part) are only loaded once a colour is asked for.
 */
export class Thread {
  private readonly spools = new Map<string, ThreadUniforms>();
  private readonly none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private readonly loading = new Map<string, Promise<void>>();
  private readonly maps = new Map<string, THREE.Texture>();

  constructor(
    private readonly pictures: ShoeModel['stitches'],
    private readonly textures: LeatherTextures
  ) {
    this.none.needsUpdate = true;
  }

  private pictureOf(part: string | null): string | undefined {
    if (!part) return undefined;
    return typeof this.pictures === 'string' ? this.pictures : this.pictures?.[part];
  }

  /** Parts with the same key can share one material; "" is a part without stitches. */
  key(part: string | null): string {
    return part && this.pictureOf(part) ? part : '';
  }

  /** The thread of a part, for its materials. */
  of(part: string | null): ThreadUniforms {
    const key = this.key(part);
    let spool = this.spools.get(key);
    if (!spool) {
      const map = this.maps.get(this.pictureOf(key) ?? '') ?? this.none;
      spool = { uThreadMap: { value: map }, uThread: { value: new THREE.Color() }, uThreadOn: { value: 0 } };
      this.spools.set(key, spool);
    }
    return spool;
  }

  /** Gets the pictures of the stitches of these parts. `onPicture`: after each one; one that fails holds up no other. */
  async load(parts: Iterable<string>, onPicture: () => void): Promise<void> {
    const wanted = new Set([...parts].map((part) => this.pictureOf(part)).filter((url) => url !== undefined));
    await Promise.all(
      [...wanted].map((url) => {
        let loading = this.loading.get(url);
        if (!loading) {
          loading = this.textures.use(url, 'mask').then((map) => {
            this.maps.set(url, map);
            // (every part with this picture, also one that gets its colour later)
            for (const [part, spool] of this.spools) if (this.pictureOf(part) === url) spool.uThreadMap.value = map;
          });
          this.loading.set(url, loading);
          loading.catch(() => this.loading.delete(url));
        }
        return loading.then(onPicture, () => undefined);
      })
    );
  }

  /** The colours in the next picture; null: the part's stitches stay as they are. */
  wear(colorOf: (part: string) => string | null | undefined) {
    for (const [part, spool] of this.spools) {
      const color = part ? colorOf(part) : null;
      spool.uThreadOn.value = color ? 1 : 0;
      if (color) spool.uThread.value.set(color);
    }
  }

  dispose() {
    this.none.dispose();
  }
}
