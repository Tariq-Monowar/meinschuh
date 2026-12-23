import type { FrontRoll, Heights, HeelShape } from './soleData';

/** The sole seen from the side. Taken over from the 3D configurator (its components/customizer/sole/soleBuild.ts). */

/** Shares of the length (0 heel end … 1 toe tip). */
export const HEEL_POINT = 0.15;
export const BALL_POINT = 0.68;
/** Front edge of a heel block. */
export const HEEL_BREAST = 0.3;
/** Stegkeil: the heel stands on the floor over this share of the length (client: sole length ÷ 3). */
const STEG_HEEL = 1 / 3;
/** Where the sole leaves the floor. */
const ROLL_POINTS: Record<FrontRoll, number> = {
  keine: 0.86,
  mittelfuss: 0.57,
  ballen: BALL_POINT,
};
const ROLL_CURVE = 1.6;
/** With the roll-off point behind the ball, the ball hangs at least this far over the floor, mm. */
const BALL_CLEAR = 1.5;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Heights of the sole's surfaces along its length, mm (same zero as `top`). */
export interface SideProfile {
  /** Underside of the welt = top of the EVA. */
  top(s: number): number;
  /** Underside of the midsole. */
  mid(s: number): number;
  /** Underside of the whole build-up (the outsole is glued on here). */
  bottom(s: number): number;
  /** The line heel and ball stand on (without the outsole). */
  floor(s: number): number;
  /** Where the forefoot touches the floor. */
  contact: number;
  /** Where the heel part ends towards the toe. */
  heelEnd: number;
}

/** A smooth curve through all its points that never swings past them (x rising). */
function through(points: [number, number][]) {
  const n = points.length;
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const m = points.map((_, i) => {
    if (i === 0) return 0;
    if (i === n - 1) return slopes[n - 2];
    const [p, q] = [slopes[i - 1], slopes[i]];
    return p * q <= 0 ? 0 : (2 * p * q) / (p + q);
  });
  return (x: number) => {
    if (x <= points[0][0]) return points[0][1];
    let i = 0;
    while (i < n - 2 && x > points[i + 1][0]) i++;
    const [[x0, y0], [x1, y1]] = [points[i], points[i + 1]];
    const h = x1 - x0;
    const t = Math.min(1, (x - x0) / h);
    const [t2, t3] = [t * t, t * t * t];
    return (
      (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * h * m[i + 1]
    );
  };
}

/**
 * Side profile of one shoe. `top` is the underside of the welt along the sole: the last's own curve, which the
 * build-up follows and never changes. The shoe stands on two points: the heel point, and the ball (or the
 * roll-off point, when that lies behind the ball). So heel and ball have exactly the typed heights.
 */
export function sideProfile(
  { heel: H, ball: B, toe: T }: Heights,
  { heelShape, frontRoll, heelRollMm }: { heelShape: HeelShape; frontRoll: FrontRoll; heelRollMm: number },
  top: (s: number) => number
): SideProfile {
  const r = ROLL_POINTS[frontRoll];
  const contact = Math.min(r, BALL_POINT);
  const heelY = top(HEEL_POINT) - H;

  // Midsole: as thick as the ball all along, ground thinner from the roll-off point to the tip. Rolling off
  // behind the ball, the sole is thicker at the roll-off point: the shoe rolls over it while the ball, exactly
  // as thick as typed, hangs clear of the floor.
  let atContact = B;
  let thick: (s: number) => number;
  if (contact < BALL_POINT - 0.005) {
    const ballY = top(BALL_POINT) - B - BALL_CLEAR;
    const underY = heelY + ((ballY - heelY) * (contact - HEEL_POINT)) / (BALL_POINT - HEEL_POINT);
    atContact = Math.max(B, top(contact) - underY);
    thick = through([
      [contact - 0.22, B],
      [contact, atContact],
      [BALL_POINT, B],
      [1, T],
    ]);
  } else {
    thick = (s) => (s > r ? B + (T - B) * Math.pow((s - r) / (1 - r), ROLL_CURVE) : B);
  }

  const slope = (top(contact) - atContact - heelY) / (contact - HEEL_POINT);
  const floor = (s: number) => heelY + slope * (s - HEEL_POINT);
  // nothing reaches below the floor: what would is ground away
  const midRaw = (s: number) => Math.min(top(s) - Math.min(1, thick(s)), Math.max(top(s) - thick(s), floor(s)));

  const heelEnd = heelShape === 'block' ? HEEL_BREAST : contact;
  const bottom = (s: number) => {
    const m = midRaw(s);
    if (s > heelEnd) return m;
    let y = Math.min(m, floor(s));
    if (heelShape === 'steg') {
      // the wedge stands on the heel and the ball, hollowed in an arch under the middle of the foot
      const arch =
        smooth(STEG_HEEL, STEG_HEEL + 0.06, s) *
        (1 - smooth(STEG_HEEL + 0.08, Math.max(STEG_HEEL + 0.17, contact - 0.04), s));
      y += (m - y) * 0.66 * arch;
    }
    if (heelRollMm > 0 && s < HEEL_POINT) {
      const up = heelRollMm * Math.pow((HEEL_POINT - s) / HEEL_POINT, 2);
      y = Math.min(y + up, top(s) - Math.min(2, H / 2));
    }
    return y;
  };
  const mid = (s: number) => Math.max(midRaw(s), bottom(s));

  return { top, mid, bottom, floor, contact, heelEnd };
}
