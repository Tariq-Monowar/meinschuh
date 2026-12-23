/**
 * The outline of a shoe seen from above, read from the model's own points: the sole's edge, and
 * the upper's at a few heights over the welt. Positions along it are given as the share s of the
 * length (0 heel … 1 toe); z is measured from the model's middle, all in mm.
 */

export interface Outline {
  /** x of the heel end and the toe tip. */
  x0: number;
  x1: number;
  x(s: number): number;
  /** Edge on the z+ (side 1) or z- side. */
  z(s: number, side: 1 | -1): number;
  /** Direction pointing straight out of the edge, [x, z]. */
  out(s: number, side: 1 | -1): [number, number];
}

const BINS = 160;

/** Gaussian-like smoothing (3 box passes) that keeps the two ends free to move. */
export function smoothArray(arr: Float64Array, radius: number) {
  const tmp = new Float64Array(arr.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < arr.length; i++) {
      let s = 0;
      let c = 0;
      for (let j = Math.max(0, i - radius); j <= Math.min(arr.length - 1, i + radius); j++) {
        s += arr[j];
        c++;
      }
      tmp[i] = s / c;
    }
    arr.set(tmp);
  }
}

/** Empty slots take a straight line between their neighbours. */
export function fillArray(arr: Float64Array) {
  let last = -1;
  for (let i = 0; i < arr.length; i++) {
    if (!Number.isFinite(arr[i])) continue;
    if (last < 0) for (let j = 0; j < i; j++) arr[j] = arr[i];
    else for (let j = last + 1; j < i; j++) arr[j] = arr[last] + ((arr[i] - arr[last]) * (j - last)) / (i - last);
    last = i;
  }
  if (last >= 0) for (let j = last + 1; j < arr.length; j++) arr[j] = arr[last];
}

export const lerpArray = (arr: Float64Array, f: number) => {
  const x = Math.min(arr.length - 1, Math.max(0, f));
  const i = Math.min(arr.length - 2, Math.floor(x));
  return arr[i] + (arr[i + 1] - arr[i]) * (x - i);
};

/** Angle of a station: evenly spaced angles lie denser at the rounded heel and toe. */
const thetaOf = (s: number) => Math.acos(Math.min(1, Math.max(-1, 1 - 2 * s)));

/** The largest (sign 1) or smallest (-1) value among each slot's neighbours. */
export function spreadArray(arr: Float64Array, radius: number, sign: 1 | -1) {
  const from = arr.slice();
  for (let i = 0; i < arr.length; i++)
    for (let j = Math.max(0, i - radius); j <= Math.min(arr.length - 1, i + radius); j++)
      if (!(sign * arr[i] >= sign * from[j])) arr[i] = from[j];
}

/**
 * @param points x (heel → toe) and z of every point, one after the other
 * @param around the outline must not cut into the points: it runs round their bumps, not through them
 */
export function traceOutline(points: number[], smoothing = 3, around = false): Outline | null {
  let x0 = Infinity;
  let x1 = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]);
    x1 = Math.max(x1, points[i]);
  }
  const L = x1 - x0;
  if (!(L > 0)) return null;

  // The edge by angle: middle + sin(angle) * half width. Near the ends the half width of a rounded
  // toe shrinks just like the sine, so 'half' stays gentle right up to the tip.
  const hi = new Float64Array(BINS).fill(NaN);
  const lo = new Float64Array(BINS).fill(NaN);
  for (let i = 0; i < points.length; i += 2) {
    const b = Math.min(BINS - 1, Math.floor((thetaOf((points[i] - x0) / L) / Math.PI) * BINS));
    const z = points[i + 1];
    if (!(hi[b] >= z)) hi[b] = z;
    if (!(lo[b] <= z)) lo[b] = z;
  }
  if (around) {
    spreadArray(hi, smoothing, 1);
    spreadArray(lo, smoothing, -1);
  }
  const mid = new Float64Array(BINS).fill(NaN);
  const half = new Float64Array(BINS).fill(NaN);
  for (let b = 0; b < BINS; b++) {
    const sin = Math.sin(((b + 0.5) / BINS) * Math.PI);
    // the very ends hold too few points to read a width from
    if (!Number.isFinite(hi[b]) || sin < 0.16) continue;
    mid[b] = (hi[b] + lo[b]) / 2;
    half[b] = (hi[b] - lo[b]) / 2 / sin;
  }
  fillArray(mid);
  fillArray(half);
  if (!Number.isFinite(mid[0]) || !Number.isFinite(half[0])) return null;
  smoothArray(mid, smoothing);
  smoothArray(half, smoothing);

  const at = (arr: Float64Array, theta: number) => lerpArray(arr, (theta / Math.PI) * BINS - 0.5);
  const zAt = (theta: number, side: 1 | -1) => at(mid, theta) + side * Math.sin(theta) * at(half, theta);

  return {
    x0,
    x1,
    x: (s) => x0 + s * L,
    z: (s, side) => zAt(thetaOf(s), side),
    out(s, side) {
      const theta = thetaOf(s);
      const e = 0.02;
      // at the tips both sides point straight out along the length
      if (theta < 1e-4) return [-1, 0];
      if (theta > Math.PI - 1e-4) return [1, 0];
      const [a, b] = [Math.max(0, theta - e), Math.min(Math.PI, theta + e)];
      const dx = (L / 2) * (Math.cos(a) - Math.cos(b));
      const dz = zAt(b, side) - zAt(a, side);
      const len = Math.hypot(dx, dz) || 1;
      return [(-side * dz) / len, (side * dx) / len];
    },
  };
}
