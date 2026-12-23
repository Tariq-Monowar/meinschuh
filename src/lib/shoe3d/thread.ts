import * as THREE from 'three';
import type { LeatherTextures } from './leatherTextures';

/** Read by the shader of every leather: one thread for the whole shoe. */
export interface ThreadUniforms {
  /** Where the stitches are, on the model's own texture coordinates */
  uThreadMap: { value: THREE.Texture };
  uThread: { value: THREE.Color };
  /** 0: the stitches stay as the leather or the delivered model shows them */
  uThreadOn: { value: number };
}

/** The thread of the seams. The picture of the stitches is only loaded once a colour is asked for. */
export class Thread {
  readonly uniforms: ThreadUniforms;
  private readonly none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  private loading: Promise<void> | null = null;

  constructor(
    private readonly url: string | undefined,
    private readonly textures: LeatherTextures
  ) {
    this.none.needsUpdate = true;
    this.uniforms = { uThreadMap: { value: this.none }, uThread: { value: new THREE.Color() }, uThreadOn: { value: 0 } };
  }

  load(): Promise<void> {
    if (!this.url) return Promise.resolve();
    if (!this.loading) {
      this.loading = this.textures.use(this.url, 'mask').then((map) => {
        this.uniforms.uThreadMap.value = map;
      });
      this.loading.catch(() => (this.loading = null));
    }
    return this.loading;
  }

  /** The thread's colour in the next picture. */
  wear(color: string | null) {
    this.uniforms.uThreadOn.value = color ? 1 : 0;
    if (color) this.uniforms.uThread.value.set(color);
  }

  dispose() {
    this.none.dispose();
  }
}
