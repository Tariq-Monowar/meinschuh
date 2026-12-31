/** The parts of a model a built sole stands in for. */
export const SOLE_PARTS: ReadonlySet<string> = new Set(['foxing', 'midsole', 'heel', 'outsole']);

/** Keilabsatz, Stegkeil (hollowed under the middle of the foot), Absatzkeil (a heel block with a front edge). */
export type HeelShape = 'keil' | 'steg' | 'block';
/** Where the forefoot rolls off. */
export type FrontRoll = 'keine' | 'mittelfuss' | 'ballen';

/** One layer of EVA, from the top down. */
export interface EvaLayer {
  /** "#rrggbb" */
  color: string;
  /** Thickness; null: an equal share of what the area is high. The lowest layer takes up the rest. */
  mm: number | null;
}

export interface Welt {
  color: string;
  material: 'eva' | 'leder' | 'gummi';
  style: 'glatt' | 'gerippt' | 'ziernaht';
  /** A Verschalung / Gürtel round the shoe instead of a welt. */
  belt?: { heightMm: number; thickMm: number; run: 'oberleder' | 'gesamt' };
}

/** How thick a welt of this material is made, mm; any other is as thick as the one the shoe was delivered with. */
export const WELT_MM: Partial<Record<Welt['material'], number>> = { eva: 2 };

/** What can be chosen for a built sole: one shoe's. */
export interface SoleChoice {
  /** Heights of the EVA under the welt, mm, at the heel, the ball and the tip of the toe; null: not chosen yet. */
  heelMm: number | null;
  ballMm: number | null;
  toeMm: number | null;
  heelShape: HeelShape;
  frontRoll: FrontRoll;
  /** Absatzrolle: the back edge of the heel is rounded up. */
  heelRoll: boolean;
  /** How much wider (negative: narrower) the heel stands on the floor, per side. */
  heelInnerMm: number;
  heelOuterMm: number;
  /** Zwischensohle and Absatz; at least one layer each, no more than MAX_LAYERS show. */
  midsole: EvaLayer[];
  heel: EvaLayer[];
  /** null: no Rahmen, the EVA goes up to the leather. */
  welt: Welt | null;
  outsole: Outsole;
}

export const MAX_LAYERS = 4;

export interface Outsole {
  /** null: none picked yet, or one there is no picture of: plain rubber, never an invented tread. */
  id: OutsoleId | null;
  /** The tread from the admin's sole catalogue; stands before `id`, which older orders have */
  tread?: Tread | null;
  color: string;
  /** Thickness at the front. */
  mm: number;
  /** A sole with a heel of its own: how high that is, in the same rubber. */
  heelMm?: number;
}

/** A grey picture of a tread */
export interface Tread {
  url: string;
  /** Sheet rubber: one picture covers this many mm (width, height) and repeats. Without: the picture is the whole sole. */
  tile?: [number, number];
}

export type OutsoleId =
  | 'astro-star'
  | 'safe-walking-7120'
  | 'trekking'
  | 'netzprofil'
  | 'zeus-su621'
  | 'friedrich'
  | 'zegama'
  | 'jumping-519'
  | 'roccia-newflex'
  | 'roccia-1136'
  | 'roccia-1136-caramel'
  | 'gloxi-cut-9105'
  | 'eton-2055';

/** Heights of the EVA in mm, all known. */
export interface Heights {
  heel: number;
  ball: number;
  toe: number;
}

/**
 * Heights for what is still open: near those the shoe was delivered with, and fitting to what is chosen
 * already (the heel is never lower than the ball, the toe thins as the delivered one does).
 */
export function resolveHeights({ heelMm, ballMm, toeMm }: SoleChoice, own: Heights): Heights {
  const ball = ballMm ?? (heelMm === null ? own.ball : Math.min(own.ball, heelMm));
  const heel = heelMm ?? ball + Math.max(0, own.heel - own.ball);
  const toe = toeMm ?? (ball * own.toe) / own.ball;
  return { heel, ball, toe };
}
