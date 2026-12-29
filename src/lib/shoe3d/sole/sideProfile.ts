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
  keine: 0.76,
  mittelfuss: 0.57,
  ballen: BALL_POINT,
};
/** Share of the toe over which the flat sole turns into its rise; from there on it rises straight. */
const TOE_BEND = 0.35;
/** Rolling off behind the ball, the sole goes up to the tip in one arc of this power, the ball clear of the floor. */
const ARC = 1.4;
/** The midsole over the straight incline is nowhere thinner than this share of the ball. */
const THINNEST = 0.6;
/** This share of the length lies flat on the floor in front of the incline, up to the roll-off point. */
const FLAT = 0.12;
/** Where the midsole would get too thin the incline meets the floor further back, but no further than this. */
const FOOT_MIN = 0.42;
/** The straight sole in front of a heel reaches the floor this share of the length before the roll-off … */
const LANDING = 0.05;
/** … and turns into it this softly, mm */
const LANDING_MM = 3;
/** Two straight pieces meet in a bend this soft, mm. */
const BEND_MM = 1.2;
/** Absatzrolle: the share of the length the back edge is rounded up over. */
const HEEL_ROLL = 0.12;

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
  /** Where the sole leaves the floor towards the toe. */
  contact: number;
  /** Where the heel part ends towards the toe. */
  heelEnd: number;
}

/** The larger of two heights, their corner rounded over `soft` mm. */
const over = (a: number, b: number, soft: number) => {
  const h = soft > 0 ? Math.max(0, soft - Math.abs(a - b)) / soft : 0;
  return Math.max(a, b) + (h * h * soft) / 4;
};
/** 0 … 1 over a piece that starts flat and, bent by `TOE_BEND`, rises straight. */
const rise = (u: number) => (u < TOE_BEND ? (u * u) / (2 * TOE_BEND) : u - TOE_BEND / 2) / (1 - TOE_BEND / 2);

/**
 * Side profile of one shoe. `top` is the underside of the welt along the sole: the last's own curve, which the
 * build-up follows and never changes. Under a heel block and a Stegkeil the sole is as thick as the ball all along,
 * so the gap reaches from the heel to the ball, as in the 3D configurator. A Keilabsatz fills that gap: its midsole
 * is ground in a straight incline. Then a clean rise to the tip. Heel, ball and toe have exactly the typed heights.
 */
export function sideProfile(
  { heel: H, ball: B, toe: T }: Heights,
  { heelShape, frontRoll, heelRollMm }: { heelShape: HeelShape; frontRoll: FrontRoll; heelRollMm: number },
  top: (s: number) => number
): SideProfile {
  const contact = ROLL_POINTS[frontRoll];
  const heelY = top(HEEL_POINT) - H;
  let slope = 0;
  const floor = (s: number) => heelY + slope * (s - HEEL_POINT);
  /** Room between the welt and the floor. */
  const room = (s: number) => top(s) - floor(s);
  let tip = 0;
  let clear = 0;
  // (how far the ball hangs over the floor depends on how far the tip does, and that on how the shoe leans)
  for (let i = 0; i < 12; i++) {
    slope = (top(BALL_POINT) - B - clear - heelY) / (BALL_POINT - HEEL_POINT);
    tip = Math.max(0, room(1) - T);
    if (contact >= BALL_POINT) break;
    clear = tip * Math.pow((BALL_POINT - contact) / (1 - contact), ARC);
  }

  // From here on everything in mm over the floor. The incline: what the heel is higher than the ball, straight
  // down to where it meets the floor.
  const wedge = Math.max(0, H - B);
  const incline = (foot: number, s: number) => (wedge * (foot - s)) / (foot - HEEL_POINT);
  const last = Math.min(contact, BALL_POINT);
  let foot = last - FLAT;
  const fits = (f: number) => {
    for (let s = HEEL_POINT; s < last; s += 0.02) if (room(s) - Math.max(0, incline(f, s)) < THINNEST * B) return false;
    return true;
  };
  while (foot > FOOT_MIN && !fits(foot)) foot -= 0.01;

  // under the heel's seat the last runs flatter: there the incline goes on straight, but no nearer to the welt
  const back = clamp(incline(foot, 0), 0, Math.max(wedge, room(0) - THINNEST * B));
  const slant = (s: number) => (s < HEEL_POINT ? back + ((wedge - back) * s) / HEEL_POINT : incline(foot, s));

  const toe = (s: number) => {
    const u = clamp((s - contact) / (1 - contact), 0, 1);
    return tip * (contact < BALL_POINT ? Math.pow(u, ARC) : rise(u));
  };
  /** Height over the floor of a sole as thick as the ball (the last's small waves evened out) */
  const even = (s: number) => [-0.04, -0.02, 0, 0.02, 0.04].reduce((sum, d) => sum + room(clamp(s + d, 0, 1)), 0) / 5 - B;
  const hollow = heelShape !== 'keil';
  /** From the front edge of the heel straight down to the floor, as a shank runs; no nearer to the last than the ball is thick */
  const front = heelShape === 'steg' ? STEG_HEEL : HEEL_BREAST;
  const shank = last - LANDING;
  const straight = (s: number) => Math.min(even(s), (even(front) * (shank - s)) / (shank - front));
  const under = (s: number) => {
    let y: number;
    if (s >= last) y = toe(s);
    else if (!hollow) y = over(slant(s), 0, Math.min(BEND_MM, wedge));
    // (over the heel it follows the last)
    else if (s <= front) y = Math.max(0, even(s));
    else y = over(straight(s), 0, Math.min(LANDING_MM, (even(front) * LANDING) / (shank - front)));
    // (the EVA stays whole where the last comes down further than the incline)
    return clamp(y, 0, Math.max(0, room(s) - Math.min(1, B)));
  };

  const heelEnd = heelShape === 'block' ? HEEL_BREAST : last;
  const stands = (s: number) => {
    const m = under(s);
    if (s > heelEnd) return m;
    let y = 0;
    if (heelShape === 'steg') {
      // the wedge stands on the heel and the ball, hollowed in an arch under the middle of the foot
      const arch = smooth(STEG_HEEL, STEG_HEEL + 0.06, s) * (1 - smooth(STEG_HEEL + 0.08, Math.max(STEG_HEEL + 0.17, last - 0.04), s));
      y = m * 0.66 * arch;
    }
    if (heelRollMm > 0 && s < HEEL_ROLL) {
      y = Math.min(y + heelRollMm * Math.pow((HEEL_ROLL - s) / HEEL_ROLL, 2), room(s) - Math.min(2, H / 2));
    }
    return y;
  };
  const bottom = (s: number) => floor(s) + stands(s);
  const mid = (s: number) => floor(s) + Math.max(under(s), stands(s));

  return { top, mid, bottom, floor, contact, heelEnd };
}
