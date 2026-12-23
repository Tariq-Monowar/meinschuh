import * as THREE from 'three';
import type { LoadedShoe } from '../loadShoe';
import type { ShoeModel } from '../types';
import { fillArray, lerpArray, smoothArray, spreadArray, traceOutline, type Outline } from './outline';
import { BALL_POINT, smooth } from './sideProfile';
import type { Heights } from './soleData';

/**
 * The delivered shoe as a built sole has to fit it, read from the model's own points: the edge of its sole, the
 * line where the upper ends, how the leather runs over it. Taken over from the 3D configurator (its
 * components/customizer/sole/soleBuilder.ts); it runs once per shoe, when a sole is first built for it.
 */

/** Real length of every sole in the models, mm. */
const LENGTH_MM = 290;
/** The Laufsohle whose thickness the first heights leave room for. */
const FIRST_OUTSOLE_MM = 6;
/** A delivered outsole thicker than this (deep lugs): the EVA takes over its height, too. */
const THICK_OUTSOLE_MM = 9;
/** The toe a build-up starts with: at most this share of the ball. */
const TOE_OF_BALL = 0.75;
/** Where the upper ends over the feather edge, the welt rises this far over the leather's edge. */
const HOLD_MM = 0.5;
/** The most the welt comes in round the toe, mm (see `pull`). */
const PULL_MAX_MM = 3;
/** Leather higher than this over the feather edge is the upper's side, not its edge. */
const LIFT_MAX_MM = 12;
/** Stations round the sole (per side) for how high the welt holds the upper. */
const LIFT_BINS = 120;
/** A rise this high is the rim of a cup round the heel: level over its dips, as the delivered rim. */
const CUP_MM = 7;
/** How far a cup's rim is levelled over a dip, stations each way. */
const CUP_BINS = 20;
/** A loose piece of leather wholly this far under the welt's foot lies inside the sole (see `scraps`). */
const SCRAP_UNDER_MM = 2;
/** Heights over the welt at which the upper's outline is read, for a Gürtel (to 30 mm). */
export const WALL_STEP = 2;
const WALL_LEVELS = Array.from({ length: 16 }, (_, k) => k * WALL_STEP);
/** How far the welt's face stands out of the sole's edge, mm (see builtSole). */
export const WELT_FACE_MM = 0.45;

export interface MeasuredSole {
  /** The sole's own space: mm, x from heel to toe, y up, z to the inner side. Where it lies in the model: */
  heelX: number;
  toeX: 1 | -1;
  innerZ: 1 | -1;
  unitsPerMm: number;
  /** Length of the sole, thickness of the welt. */
  lengthMm: number;
  weltMm: number;
  /** Heights of the EVA the build-up starts with: near the delivered sole's. */
  heights: Heights;
  /** Where the upper ends along the sole. */
  feather: (s: number) => number;
  edge: Outline;
  /** How far the welt stands over the feather edge: 0 but where the delivered sole held the upper higher. */
  lift: (s: number, side: 1 | -1) => number;
  /** How far the welt comes in from the outline round the toe. */
  pull: (s: number, side: 1 | -1) => number;
  /** The upper's outline at heights over the feather edge, WALL_STEP apart (measured when first asked for). */
  upperOutlines: () => Outline[];
  /** Loose pieces of leather inside the delivered sole, which would stand through the new one. */
  scraps: {
    geometry: THREE.BufferGeometry;
    whole: THREE.BufferAttribute;
    cut: THREE.BufferAttribute;
  }[];
  /** Middle of the upper in the model (x, y): turned round it, the upper moves least. */
  middle: [number, number];
}

/** Places along the sole, dense at both rounded ends. */
const full = (q: number) => (1 - Math.cos(Math.PI * q)) / 2;

type Role = 'frame' | 'midsole' | 'outsole' | 'upper' | 'bumper';
const NOT_UPPER = new Set(['laces', 'eyelets', 'lining']);

/** `root` and `tilt` as loaded: the shoe on its delivered sole. null: the model has no sole of its own. */
export function measureSole({ root, meshes }: LoadedShoe, { toeX, innerZ }: ShoeModel): MeasuredSole | null {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const v = new THREE.Vector3();
  const pointsOf = (mesh: THREE.Mesh) => {
    const pos = mesh.geometry.getAttribute('position');
    const toRoot = rootInv.clone().multiply(mesh.matrixWorld);
    const out = new Float64Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++)
      v.fromBufferAttribute(pos, i)
        .applyMatrix4(toRoot)
        .toArray(out, i * 3);
    return out;
  };
  const read = meshes.map(({ mesh, part }) => ({
    mesh,
    part,
    points: pointsOf(mesh),
  }));

  /**
   * The models name what lies round the sole „foxing“: mostly the frame the upper stands on. But it may be a
   * stripe in the midsole (AQUA), or an outsole that rises over the toe (BERGAMO, PALERMO, RUNNER SNEAKER):
   * that one holds the upper only where it rises over the midsole.
   */
  const heights = (points: Float64Array) => {
    let [low, sum] = [Infinity, 0];
    for (let i = 1; i < points.length; i += 3) {
      low = Math.min(low, points[i]);
      sum += points[i];
    }
    return { low, mean: sum / (points.length / 3) };
  };
  const midsoles = read.filter(({ part }) => part === 'midsole').map(({ points }) => heights(points));
  if (!midsoles.length) return null;
  const midLow = Math.min(...midsoles.map(({ low }) => low));
  const midMean = midsoles.reduce((sum, { mean }) => sum + mean, 0) / midsoles.length;
  const hasOutsole = read.some(({ part }) => part === 'outsole');
  const rolesOf = (part: string | null, own: Float64Array): Role[] => {
    if (part === 'midsole' || part === 'outsole') return [part];
    if (part === 'heel') return ['midsole'];
    if (part !== 'foxing') return part && NOT_UPPER.has(part) ? [] : ['upper'];
    const { low, mean } = heights(own);
    if (mean >= midMean) return !hasOutsole && low < midLow ? ['bumper', 'outsole'] : ['frame'];
    return hasOutsole ? ['midsole'] : ['bumper', 'outsole'];
  };

  const points: Record<Role, number[]> = {
    frame: [],
    midsole: [],
    outsole: [],
    upper: [],
    bumper: [],
  };
  /** The upper's meshes, and where their corners start in points.upper. */
  const uppers: { mesh: THREE.Mesh; first: number }[] = [];
  /** Corner numbers (in points.upper) of the upper's triangles. */
  const upperFaces: number[] = [];
  for (const { mesh, part, points: own } of read) {
    const roles = rolesOf(part, own);
    if (roles[0] === 'upper') {
      const first = points.upper.length / 3;
      uppers.push({ mesh, first });
      const ix = mesh.geometry.getIndex();
      const count = ix ? ix.count : own.length / 3;
      for (let i = 0; i < count; i++) upperFaces.push(first + (ix ? ix.getX(i) : i));
    }
    for (const role of roles) {
      const list = points[role];
      for (let i = 0; i < own.length; i++) list.push(own[i]);
    }
  }

  // ---- sole space: x heel → toe, y up, z to the inner side, mm ----
  let minX = Infinity;
  let maxX = -Infinity;
  for (const part of [points.frame, points.midsole, points.outsole]) {
    for (let i = 0; i < part.length; i += 3) {
      minX = Math.min(minX, part[i]);
      maxX = Math.max(maxX, part[i]);
    }
  }
  const upperBox = new THREE.Box3();
  for (let i = 0; i < points.upper.length; i += 3) upperBox.expandByPoint(v.fromArray(points.upper, i));
  const L = LENGTH_MM;
  const unitsPerMm = (maxX - minX) / L;
  const heelX = toeX > 0 ? minX : maxX;
  for (const part of Object.values(points)) {
    for (let i = 0; i < part.length; i += 3) {
      part[i] = ((part[i] - heelX) * toeX) / unitsPerMm;
      part[i + 1] /= unitsPerMm;
      part[i + 2] = (part[i + 2] * innerZ) / unitsPerMm;
    }
  }

  // ---- the curves the build-up follows ----
  const BINS = 120;
  const along = (part: number[], pick: 'max' | 'min') => {
    const arr = new Float64Array(BINS).fill(NaN);
    for (let i = 0; i < part.length; i += 3) {
      const b = Math.min(BINS - 1, Math.max(0, Math.floor((part[i] / L) * BINS)));
      const y = part[i + 1];
      if (pick === 'max' ? !(arr[b] >= y) : !(arr[b] <= y)) arr[b] = y;
    }
    fillArray(arr);
    smoothArray(arr, 4);
    return (s: number) => lerpArray(arr, s * BINS - 0.5);
  };
  const midTop = along(points.midsole, 'max');
  const midBottom = along(points.midsole, 'min');
  const rim = [...points.frame];
  for (let i = 0; i < points.bumper.length; i += 3) {
    const [x, y, z] = [points.bumper[i], points.bumper[i + 1], points.bumper[i + 2]];
    if (y > midTop(Math.min(1, Math.max(0, x / L)))) rim.push(x, y, z);
  }
  // Without a frame mesh the upper stands right on the midsole: its top edge is the feather edge (or a
  // bumper's, where that rises higher: RUNNER SNEAKER's toe), and the new welt takes the top of the
  // delivered sole, so the shoe keeps its height.
  const hasFrame = points.frame.length > 0;
  const feather = along(hasFrame ? rim : points.midsole.concat(rim), 'max');
  const mean = (f: (s: number) => number, a: number, b: number) => {
    let sum = 0;
    for (let k = 0; k <= 20; k++) sum += f(a + ((b - a) * k) / 20);
    return sum / 21;
  };
  // the welt's thickness, as delivered: from the feather edge down to the midsole (no frame: 3 mm)
  const weltMm = Math.min(
    4.5,
    Math.max(
      3,
      mean((s) => feather(s) - midTop(s), 0.1, 0.9)
    )
  );
  const top = (s: number) => feather(s) - weltMm;
  /**
   * Loose pieces of the leather lying wholly under the welt's foot, inside the delivered sole where
   * no one sees them: scraps the model's generator left (GARMISCH's heel counter has one at the end
   * of the heel). They would stand through the new EVA's wall, so the build-up leaves them out:
   * each such mesh is drawn from an index without them (its own geometry keeps them for the rest).
   */
  const scraps: {
    geometry: THREE.BufferGeometry;
    whole: THREE.BufferAttribute;
    cut: THREE.BufferAttribute;
  }[] = [];
  for (const { mesh, first } of uppers) {
    const geometry = mesh.geometry;
    const whole = geometry.getIndex();
    if (!whole) continue;
    // each corner's height over the welt's foot: a mesh wholly over it has none
    const n = geometry.getAttribute('position').count;
    const over = new Float64Array(n);
    let deepest = Infinity;
    for (let i = 0; i < n; i++) {
      const [x, y] = [points.upper[(first + i) * 3], points.upper[(first + i) * 3 + 1]];
      over[i] = y - top(Math.min(1, Math.max(0, x / L)));
      deepest = Math.min(deepest, over[i]);
    }
    if (deepest >= -SCRAP_UNDER_MM) continue;
    // the pieces: corners joined by the triangles, and each piece's highest corner
    const ix = whole.array;
    const piece = Int32Array.from({ length: n }, (_, i) => i);
    const pieceOf = (c: number) => {
      while (piece[c] !== c) c = piece[c] = piece[piece[c]];
      return c;
    };
    for (let i = 0; i < ix.length; i += 3) {
      const c = pieceOf(ix[i]);
      piece[pieceOf(ix[i + 1])] = c;
      piece[pieceOf(ix[i + 2])] = c;
    }
    const highest = new Float64Array(n).fill(-Infinity);
    for (let i = 0; i < n; i++) {
      const p = pieceOf(i);
      if (over[i] > highest[p]) highest[p] = over[i];
    }
    const scrap = (i: number) => highest[pieceOf(ix[i])] < -SCRAP_UNDER_MM;
    let left = 0;
    for (let i = 0; i < ix.length; i += 3) if (scrap(i)) left += 3;
    if (!left) continue;
    const kept = n > 65535 ? new Uint32Array(ix.length - left) : new Uint16Array(ix.length - left);
    for (let i = 0, k = 0; i < ix.length; i += 3) {
      if (scrap(i)) continue;
      kept[k++] = ix[i];
      kept[k++] = ix[i + 1];
      kept[k++] = ix[i + 2];
    }
    scraps.push({ geometry, whole, cut: new THREE.BufferAttribute(kept, 1) });
  }
  const half = (x: number) => Math.round(x * 2) / 2;
  const outBottom = points.outsole.length ? along(points.outsole, 'min') : midBottom;
  /** The EVA that fills all the delivered sole's height, under the welt and over the first outsole. */
  const fill = (s: number) => top(s) - outBottom(s) - FIRST_OUTSOLE_MM;
  // The EVA the build-up starts with: the delivered midsole's, or under deep lugs all the sole's height.
  const deep = mean((s) => midBottom(s) - outBottom(s), 0.1, 0.8) > THICK_OUTSOLE_MM;
  const thick = deep ? fill : (s: number) => Math.min(fill(s), midTop(s) - midBottom(s) - (hasFrame ? 0 : weltMm));
  const ball = Math.max(3, half(mean(thick, BALL_POINT - 0.03, BALL_POINT + 0.03)));
  const heights0: Heights = {
    heel: Math.max(ball, half(mean(thick, 0.08, 0.18))),
    ball,
    // (the toe no higher than the ball: a cup sole's wall stands higher round the toe)
    toe: Math.max(2, Math.min(half(ball * TOE_OF_BALL), half(mean(thick, 0.94, 0.97)))),
  };

  // ---- outlines ----
  const fromAbove = (part: number[]) => {
    const out: number[] = [];
    for (let i = 0; i < part.length; i += 3) out.push(part[i], part[i + 2]);
    return out;
  };
  const traced = traceOutline(fromAbove(rim).concat(fromAbove(points.midsole)));
  if (!traced) return null;
  const edge: Outline = traced;

  // ---- the welt's rise over the leather ----
  // Where the delivered sole held the upper higher than the feather edge (a bumper or a cup sole rising
  // round the toe: BERGAMO up to 5 mm, VERIA 2 mm), the leather ends higher: there the welt rises over
  // the lowest leather, or the shoe stands open (the welt whole, the EVA's edge with it). By angle round the sole: side 1 from the heel (0) to
  // the toe (1), side -1 on from the toe back to the heel (2).
  const roundOf = (s: number, side: 1 | -1) => {
    const q = Math.acos(Math.min(1, Math.max(-1, 1 - 2 * s))) / Math.PI;
    return side > 0 ? q : 2 - q;
  };
  // (stations on the outline, along the length: the nearest one to a point without trying them all)
  const rimAt: {
    x: number;
    z: number;
    nx: number;
    nz: number;
    s: number;
    round: number;
    side: 1 | -1;
  }[] = [];
  for (const side of [1, -1] as const)
    for (let k = 0; k <= 200; k++) {
      const s = full(k / 200);
      const [nx, nz] = edge.out(s, side);
      rimAt.push({
        x: edge.x(s),
        z: edge.z(s, side),
        nx,
        nz,
        s,
        round: roundOf(s, side),
        side,
      });
    }
  rimAt.sort((p, q) => p.x - q.x);
  const nearestRim = (x: number, z: number) => {
    let near = rimAt[0];
    let best = Infinity;
    let from = 0;
    for (let to = rimAt.length; from < to;) {
      const m = (from + to) >> 1;
      if (rimAt[m].x < x) from = m + 1;
      else to = m;
    }
    for (const step of [1, -1]) {
      for (let j = step > 0 ? from : from - 1; j >= 0 && j < rimAt.length && (rimAt[j].x - x) ** 2 < best; j += step) {
        const d = (x - rimAt[j].x) ** 2 + (z - rimAt[j].z) ** 2;
        if (d < best) [best, near] = [d, rimAt[j]];
      }
    }
    // (how far out of the outline: the leather at the edge, not the upper's inside)
    return { near, out: (x - near.x) * near.nx + (z - near.z) * near.nz };
  };
  // (the stations run round: both ends meet at the heel)
  const roundAbout = (arr: Float64Array, fn: (a: Float64Array) => void, w = 8) => {
    const ext = new Float64Array(arr.length + 2 * w);
    ext.set(arr.subarray(arr.length - w));
    ext.set(arr, w);
    ext.set(arr.subarray(0, w), w + arr.length);
    fn(ext);
    arr.set(ext.subarray(w, w + arr.length));
  };
  const binOf = (round: number) => Math.min(2 * LIFT_BINS - 1, Math.floor(round * LIFT_BINS));
  /** A value per station round the sole, at `s` on one side. */
  const roundValue = (arr: Float64Array) => (s: number, side: 1 | -1) => {
    const n = arr.length;
    const f = roundOf(s, side) * LIFT_BINS - 0.5;
    const i = Math.floor(f);
    const [a, b] = [arr[(i + n) % n], arr[(i + 1) % n]];
    return a + (b - a) * (f - i);
  };
  const U = points.upper;

  const liftArr = new Float64Array(2 * LIFT_BINS);
  {
    // the lowest leather near the edge, mm over the feather edge, round the sole
    const low = new Float64Array(2 * LIFT_BINS).fill(NaN);
    for (let i = 0; i < U.length; i += 3) {
      const [x, y, z] = [U[i], U[i + 1], U[i + 2]];
      if (y > feather(Math.min(1, Math.max(0, x / L))) + LIFT_MAX_MM) continue;
      const { near, out } = nearestRim(x, z);
      if (out < -8 || out > 4) continue;
      const b = binOf(near.round);
      const rise = y - feather(near.s);
      if (!(low[b] <= rise)) low[b] = rise;
    }
    // (a station between two of the mesh's points takes its neighbours' lowest)
    roundAbout(low, (a) => {
      spreadArray(a, 1, -1);
      fillArray(a);
    });
    for (let b = 0; b < low.length; b++) liftArr[b] = low[b] > 0 ? low[b] + HOLD_MM * smooth(0, 1, low[b]) : 0;
    // A high cup's rim runs level: its welt dipped between the leather's low corners (a wave from
    // behind, LUND's heel), where the delivered rim is straight. Closed over the dips (the highs
    // spread, then drawn back), it keeps its ends; a low rise is left as it is.
    roundAbout(
      liftArr,
      (a) => {
        const closed = a.slice();
        spreadArray(closed, CUP_BINS, 1);
        spreadArray(closed, CUP_BINS, -1);
        for (let i = 0; i < a.length; i++) a[i] += (closed[i] - a[i]) * smooth(CUP_MM - 1, CUP_MM + 1, closed[i]);
      },
      2 * CUP_BINS + 2
    );
    // (smoothed, the rise must still reach over the leather on its rounded top)
    roundAbout(liftArr, (a) => {
      spreadArray(a, 3, 1);
      smoothArray(a, 2);
    });
  }
  /** How far the welt stands over the feather edge at `s`, mm: 0 but where the sole held the upper higher. */
  const lift = roundValue(liftArr);

  // ---- the welt's width round the toe ----
  // Round the toe most delivered soles reach further past the leather than along the sides (SIENA 4.6 mm
  // against 2.5, BOLZANO up to 7 against 4.5): on the welt, a band of another colour, that read as a
  // thicker welt in front. There the welt comes in to show as wide as along the sides; the EVA under it
  // comes in with it at its top and flares back out to the delivered outline on the floor.
  const pullArr = new Float64Array(2 * LIFT_BINS);
  {
    // the outermost leather at the welt's top, mm out of the outline, round the sole
    const outer = new Float64Array(2 * LIFT_BINS).fill(NaN);
    for (let i = 0; i < U.length; i += 3) {
      const [x, y, z] = [U[i], U[i + 1], U[i + 2]];
      const { near, out } = nearestRim(x, z);
      if (out < -12 || out > 4) continue;
      if (Math.abs(y - feather(near.s) - lift(near.s, near.side)) > 0.8) continue;
      const b = binOf(near.round);
      if (!(outer[b] >= out)) outer[b] = out;
    }
    roundAbout(outer, fillArray);
    // (a station's place along the sole, from its place round it)
    const sOfBin = (b: number) => {
      const round = (b + 0.5) / LIFT_BINS;
      return (1 - Math.cos(Math.PI * (round > 1 ? 2 - round : round))) / 2;
    };
    // how much of the welt's top shows along the sides
    const sides: number[] = [];
    for (let b = 0; b < outer.length; b++) {
      const s = sOfBin(b);
      if (s > 0.3 && s < 0.75 && Number.isFinite(outer[b])) sides.push(WELT_FACE_MM - outer[b]);
    }
    sides.sort((p, q) => p - q);
    const usual = sides.length ? sides[sides.length >> 1] : 0;
    for (let b = 0; b < outer.length; b++) {
      const shows = WELT_FACE_MM - outer[b];
      pullArr[b] = Number.isFinite(shows)
        ? Math.min(PULL_MAX_MM, Math.max(0, shows - usual)) * smooth(0.6, 0.8, sOfBin(b))
        : 0;
    }
    roundAbout(pullArr, (a) => smoothArray(a, 4));
  }
  /** How far the welt comes in from the outline at `s`, mm (round the toe; see above). */
  const pull = roundValue(pullArr);
  // ---- the upper's outlines ----
  const outlinesOfUpper = () => {
    // the upper cut at each height over the feather edge: the line its surface crosses there
    const over = new Float64Array(points.upper.length / 3);
    for (let i = 0; i < over.length; i++)
      over[i] = points.upper[i * 3 + 1] - feather(Math.min(1, Math.max(0, points.upper[i * 3] / L)));
    const upperAt = (h: number) => {
      const out: number[] = [];
      const cut: [number, number][] = [];
      for (let i = 0; i < upperFaces.length; i += 3) {
        cut.length = 0;
        for (let k = 0; k < 3; k++) {
          const a = upperFaces[i + k];
          const b = upperFaces[i + ((k + 1) % 3)];
          if (over[a] > h === over[b] > h) continue;
          const t = (h - over[a]) / (over[b] - over[a]);
          const on = (axis: number) =>
            points.upper[a * 3 + axis] + (points.upper[b * 3 + axis] - points.upper[a * 3 + axis]) * t;
          cut.push([on(0), on(2)]);
        }
        if (cut.length < 2) continue;
        const [[ax, az], [bx, bz]] = cut;
        const steps = Math.ceil(Math.hypot(bx - ax, bz - az));
        for (let k = 0; k <= steps; k++)
          out.push(ax + ((bx - ax) * k) / (steps || 1), az + ((bz - az) * k) / (steps || 1));
      }
      return out;
    };
    const outlines: Outline[] = [];
    for (const h of WALL_LEVELS) {
      // (right at the feather edge the leather is only just starting)
      const outline = traceOutline(upperAt(Math.max(0.6, h)), 2);
      if (!outline) break;
      outlines.push(outline);
    }
    return outlines;
  };
  let outlines: Outline[] | null = null;

  return {
    heelX,
    toeX,
    innerZ,
    unitsPerMm,
    lengthMm: L,
    weltMm,
    heights: heights0,
    feather,
    edge,
    lift,
    pull,
    upperOutlines: () => (outlines ??= outlinesOfUpper()),
    scraps,
    middle: [(upperBox.min.x + upperBox.max.x) / 2, (upperBox.min.y + upperBox.max.y) / 2],
  };
}
