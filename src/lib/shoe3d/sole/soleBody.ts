import * as THREE from 'three';

/**
 * The triangles between the rows `from` … `to` of the given columns, in their order. Every column of a body has
 * `rows` points, from the top down.
 */
export function band(columns: number[], rows: number, from = 0, to = rows - 1): number[] {
  const index: number[] = [];
  for (let k = 0; k + 1 < columns.length; k++) {
    for (let r = from; r < to; r++) {
      const [a, b] = [columns[k] * rows + r, columns[k + 1] * rows + r];
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  return index;
}

/**
 * One body of the built sole. Other heights only move its points: they are written into the same arrays and
 * the same buffers of the graphics chip, its triangles stay.
 */
export class SoleBody {
  readonly mesh: THREE.Mesh;
  private readonly index: Uint16Array;
  private readonly points: Float32Array;
  private readonly normals: Float32Array;
  private readonly uvs: Float32Array;

  constructor(count: number, index: number[], material: THREE.Material) {
    this.index = new Uint16Array(index);
    this.points = new Float32Array(count * 3);
    this.normals = new Float32Array(count * 3);
    this.uvs = new Float32Array(count * 2);
    const geometry = new THREE.BufferGeometry();
    const attribute = (array: Float32Array, size: number) =>
      new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
    geometry.setIndex(new THREE.BufferAttribute(this.index, 1));
    geometry.setAttribute('position', attribute(this.points, 3));
    geometry.setAttribute('normal', attribute(this.normals, 3));
    geometry.setAttribute('uv', attribute(this.uvs, 2));
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    // (its bounds would have to be measured again after every change)
    this.mesh.frustumCulled = false;
  }

  /** Point `i`; `u` and `v`: its place on the material's picture, mm. */
  set(i: number, x: number, y: number, z: number, u: number, v: number) {
    const { points, uvs } = this;
    points[i * 3] = x;
    points[i * 3 + 1] = y;
    points[i * 3 + 2] = z;
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  /** Shades the body by its new points and sends it to the graphics chip. */
  update() {
    // (what three's computeVertexNormals does, in a tenth of its time: this runs with every step of a slider)
    const { index, points: p, normals: n } = this;
    n.fill(0);
    for (let i = 0; i < index.length; i += 3) {
      const a = index[i] * 3;
      const b = index[i + 1] * 3;
      const c = index[i + 2] * 3;
      const ux = p[c] - p[b];
      const uy = p[c + 1] - p[b + 1];
      const uz = p[c + 2] - p[b + 2];
      const vx = p[a] - p[b];
      const vy = p[a + 1] - p[b + 1];
      const vz = p[a + 2] - p[b + 2];
      const x = uy * vz - uz * vy;
      const y = uz * vx - ux * vz;
      const z = ux * vy - uy * vx;
      for (let k = i; k < i + 3; k++) {
        const at = index[k] * 3;
        n[at] += x;
        n[at + 1] += y;
        n[at + 2] += z;
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const length = Math.sqrt(n[i] * n[i] + n[i + 1] * n[i + 1] + n[i + 2] * n[i + 2]) || 1;
      n[i] /= length;
      n[i + 1] /= length;
      n[i + 2] /= length;
    }
    for (const name of ['position', 'normal', 'uv']) this.mesh.geometry.getAttribute(name).needsUpdate = true;
  }
}
