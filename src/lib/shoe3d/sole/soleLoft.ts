import * as THREE from 'three';

/**
 * One part of the sole (a midsole layer, the heel, the outsole, the welt …) as a closed body:
 * a row of stations along the length, each with the same cross-section (rows on either side, a flat
 * top and underside between them). Its points come from a function, so a change of the measurements
 * only moves the points; the mesh itself stays the same.
 *
 * Space: x from heel to toe, y up, z to the inner side, all in mm.
 */

export type Point = [number, number, number];
/** Point of station `q` (0 … 1) on side +1 (z+) or -1, row `r` from the top down. */
export type LoftShape = (q: number, side: 1 | -1, r: number) => Point;

export interface LoftOptions {
  stations: number;
  rows: number;
  /** Points across the top and the underside. */
  across?: number;
  /** No top / underside (a strip round the shoe: welt, side wall). */
  strip?: boolean;
}

export interface LoftUpdate {
  shape: LoftShape;
  /** The ends come to a point on the outline (heel, toe) and shade round; otherwise a flat cut. */
  roundStart?: boolean;
  roundEnd?: boolean;
  /** Seen on the left shoe (mirrored in the scene): keeps the tread's lettering readable. */
  mirror?: boolean;
  /** Share of the sole's length at station q, for the tread's place on the underside. */
  sOf?: (q: number) => number;
}

export interface Loft {
  geometry: THREE.BufferGeometry;
  update(u: LoftUpdate): void;
}

const between = (a: Point, b: Point, w: number): Point => [
  a[0] + (b[0] - a[0]) * w,
  a[1] + (b[1] - a[1]) * w,
  a[2] + (b[2] - a[2]) * w,
];

/** What three's computeVertexNormals does, in a tenth of its time: it runs with every change of a height. */
function shade(index: Uint16Array, p: Float32Array, n: Float32Array) {
  n.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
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
}

/** Group 0: sides, top, ends. Group 1: the underside (uv: the sole unrolled, 0…1; uv1: mm). */
export function createLoft({ stations: N, rows: R, across: C = 5, strip = false }: LoftOptions): Loft {
  const cols = 2 * N;
  const nSide = cols * R;
  const nCap = strip ? 0 : N * C;
  // (the ends have the points of the top and underside, so that the body is closed edge to edge)
  const nEnd = strip ? 0 : R * C;
  const total = nSide + 2 * nCap + 2 * nEnd;
  const pos = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const uv1 = new Float32Array(total * 2);
  const index: number[] = [];

  const side = (k: number, r: number) => k * R + r;
  for (let k = 0; k < cols - 1; k++) {
    if (k === N - 1) continue; // the toe end: both sides meet there
    for (let r = 0; r < R - 1; r++) {
      const [a, b, c, d] = [side(k, r), side(k, r + 1), side(k + 1, r), side(k + 1, r + 1)];
      index.push(a, b, c, c, b, d);
    }
  }
  const topAt = (i: number, j: number) => nSide + i * C + j;
  const botAt = (i: number, j: number) => nSide + nCap + i * C + j;
  const startAt = (r: number, j: number) => nSide + 2 * nCap + r * C + j;
  const endAt = (r: number, j: number) => nSide + 2 * nCap + nEnd + r * C + j;
  let upperCount = index.length;
  if (!strip) {
    for (let i = 0; i < N - 1; i++)
      for (let j = 0; j < C - 1; j++)
        index.push(
          topAt(i, j),
          topAt(i, j + 1),
          topAt(i + 1, j),
          topAt(i + 1, j),
          topAt(i, j + 1),
          topAt(i + 1, j + 1)
        );
    for (let r = 0; r < R - 1; r++)
      for (let j = 0; j < C - 1; j++) {
        index.push(
          startAt(r, j),
          startAt(r + 1, j),
          startAt(r, j + 1),
          startAt(r, j + 1),
          startAt(r + 1, j),
          startAt(r + 1, j + 1)
        );
        index.push(
          endAt(r, j + 1),
          endAt(r + 1, j + 1),
          endAt(r, j),
          endAt(r, j),
          endAt(r + 1, j + 1),
          endAt(r + 1, j)
        );
      }
    upperCount = index.length;
    for (let i = 0; i < N - 1; i++)
      for (let j = 0; j < C - 1; j++)
        index.push(
          botAt(i, j),
          botAt(i + 1, j),
          botAt(i, j + 1),
          botAt(i + 1, j),
          botAt(i + 1, j + 1),
          botAt(i, j + 1)
        );
  }

  const geometry = new THREE.BufferGeometry();
  const indexArray = new Uint16Array(index);
  const normals = new Float32Array(total * 3);
  geometry.setIndex(new THREE.BufferAttribute(indexArray, 1));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2).setUsage(THREE.DynamicDrawUsage));
  geometry.addGroup(0, upperCount, 0);
  if (!strip) geometry.addGroup(upperCount, index.length - upperCount, 1);

  const put = (i: number, p: Point, u: number, v: number, u1: number, v1: number) => {
    pos[i * 3] = p[0];
    pos[i * 3 + 1] = p[1];
    pos[i * 3 + 2] = p[2];
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
    uv1[i * 2] = u1;
    uv1[i * 2 + 1] = v1;
  };

  function update({ shape, roundStart = true, roundEnd = true, mirror = false, sOf = (q) => q }: LoftUpdate) {
    // sides, with the way round the outline as u (mm)
    let way = 0;
    let last: Point | null = null;
    for (let k = 0; k < cols; k++) {
      const plus = k < N;
      const q = plus ? k / (N - 1) : (cols - 1 - k) / (N - 1);
      let down = 0;
      let above: Point | null = null;
      for (let r = 0; r < R; r++) {
        const p = shape(q, plus ? 1 : -1, r);
        if (r === R >> 1) {
          if (last) way += Math.hypot(p[0] - last[0], p[2] - last[2]);
          last = p;
        }
        if (above) down += Math.hypot(p[0] - above[0], p[1] - above[1], p[2] - above[2]);
        above = p;
        put(side(k, r), p, 0, down, 0, down);
      }
      for (let r = 0; r < R; r++) uv[side(k, r) * 2] = uv1[side(k, r) * 2] = way;
    }
    if (!strip) {
      for (let i = 0; i < N; i++) {
        const q = i / (N - 1);
        const s = sOf(q);
        for (const bottom of [false, true]) {
          const a = shape(q, -1, bottom ? R - 1 : 0);
          const b = shape(q, 1, bottom ? R - 1 : 0);
          for (let j = 0; j < C; j++) {
            const w = j / (C - 1);
            const p = between(a, b, w);
            const across = mirror ? 1 - w : w;
            put(bottom ? botAt(i, j) : topAt(i, j), p, across, s, mirror ? -p[2] : p[2], p[0]);
          }
        }
      }
      for (const q of [0, 1])
        for (let r = 0; r < R; r++) {
          const [a, b] = [shape(q, -1, r), shape(q, 1, r)];
          for (let j = 0; j < C; j++) {
            const p = between(a, b, j / (C - 1));
            put(q ? endAt(r, j) : startAt(r, j), p, p[2], p[1], p[2], p[1]);
          }
        }
    }
    for (const name of ['position', 'uv', 'uv1']) geometry.getAttribute(name).needsUpdate = true;
    shade(indexArray, pos, normals);
    // where both sides meet at a rounded heel or toe, they shade as one surface
    const nrm = geometry.getAttribute('normal') as THREE.BufferAttribute;
    const join = (a: number, b: number) => {
      for (let r = 0; r < R; r++) {
        const [i, j] = [side(a, r), side(b, r)];
        const n = new THREE.Vector3(
          nrm.getX(i) + nrm.getX(j),
          nrm.getY(i) + nrm.getY(j),
          nrm.getZ(i) + nrm.getZ(j)
        ).normalize();
        nrm.setXYZ(i, n.x, n.y, n.z);
        nrm.setXYZ(j, n.x, n.y, n.z);
      }
    };
    if (roundEnd) join(N - 1, N);
    if (roundStart) join(cols - 1, 0);
    nrm.needsUpdate = true;
  }

  return { geometry, update };
}
