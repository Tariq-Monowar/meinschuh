/** The parts of a model a built sole stands in for. */
export const SOLE_PARTS: ReadonlySet<string> = new Set(['foxing', 'midsole', 'heel', 'outsole']);

/** What can be chosen for a built sole. Both feet are alike. */
export interface SoleChoice {
  /** Heights of the EVA under the welt, mm: at the heel, the ball and the tip of the toe. */
  heelMm: number;
  ballMm: number;
  toeMm: number;
  /** One EVA colour for Rahmen (welt), Zwischensohle and Absatz, "#rrggbb". */
  evaColor: string;
  /** Rahmen and Absatz in another colour than the Zwischensohle. */
  weltColor?: string;
  heelColor?: string;
  /** null: no Laufsohle picked yet (shows the model default netzprofil in Schwarz). */
  outsole: Outsole | null;
}

export interface Outsole {
  id: OutsoleId;
  color: string;
  mm: number;
}
export type OutsoleId = 'astro-star' | 'safe-walking-7120' | 'trekking' | 'netzprofil';

/** What the model shows before a Laufsohle is picked. */
export const FIRST_OUTSOLE: Outsole = { id: 'netzprofil', color: '#1c1c1d', mm: 6 };

/** One station on the sole's edge, mm: x from heel to toe, y up, z to the shoe's inner side. */
export type EdgeStation = [
  /** Share of the sole's length, 0 heel … 1 toe. */
  s: number,
  x: number,
  z: number,
  /** The direction straight out of the edge. */
  outX: number,
  outZ: number,
  /** Where the upper ends: the welt's upper edge. */
  feather: number,
  /** The delivered sole held the upper higher here (a bumper round the toe): the welt rises by this much. */
  rise: number,
  /** The welt comes in by this much, to show as wide round the toe as along the sides. */
  pull: number,
];

/**
 * The delivered shoe as a built sole has to fit it: measured once by make-sole-data.mjs with the 3D
 * configurator's own code, which takes about 0.7 s. The browser only loads the numbers.
 */
export interface SoleData {
  /** Where the sole's own space lies in the model: its heel end, which way toe and inner side point, its scale. */
  heelX: number;
  toeX: 1 | -1;
  innerZ: 1 | -1;
  unitsPerMm: number;
  /** Thickness of the welt. */
  weltMm: number;
  /** Middle of the upper in the model (x, y): turned round it, the upper moves least. */
  middle: [number, number];
  /** Round the sole: from the heel along the inner side to the toe, and back along the outer side. */
  edge: EdgeStation[];
}
