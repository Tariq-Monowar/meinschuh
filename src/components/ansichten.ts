import type { CameraView } from '@/lib/shoe3d/cameraViews';
import type { Ledergruppe } from './entwurf';
import { SOHLENTEILE, type Bodenfarben, type Modell } from './modelle';

/**
 * The places of the shoe the sections are about. The element round a section names its place
 * (`{...anStelle('naht')}`): as soon as something in it is picked, the 3D shoe turns there.
 */
export type Stelle =
  | 'ganz'
  /** The parts of one leather, by its place in `Entwurf.leder` */
  | `leder:${number}`
  | 'senkel'
  | 'klett'
  | 'naht'
  | 'futter'
  | 'boden'
  | keyof Bodenfarben
  | 'laufsohle'
  /** A Laufsohle with a heel of its own */
  | 'absatzsohle';

const ATTRIBUT = 'data-stelle';
export const anStelle = (stelle: Stelle) => ({ [ATTRIBUT]: stelle });

/** The place of the section an event comes from */
export const stelleVon = (ziel: EventTarget) =>
  (ziel instanceof Element ? ziel.closest(`[${ATTRIBUT}]`)?.getAttribute(ATTRIBUT) : null) as Stelle | null;

/** What the stage shows of a place */
export interface Blick {
  ansicht: CameraView;
  /** Parts that light up for a moment */
  teile: readonly string[];
}

/** The views measured in `Schuh3d.sicht`, in its order */
const GEMESSEN: CameraView[] = ['ganz', 'spitze', 'schnuerung', 'hinten', 'innenseite'];
/** The whole shoe will do where it shows at least this share of what the best view shows of the parts */
const GENUG = 0.5;

/** The whole shoe, or closer the side on which more of these parts is to be seen */
function ansichtFuer(teile: string[], sicht: Record<string, number[]> | undefined): CameraView {
  const flaeche = GEMESSEN.map((_, i) => teile.reduce((summe, teil) => summe + (sicht?.[teil]?.[i] ?? 0), 0));
  const meiste = Math.max(...flaeche);
  return flaeche[0] >= GENUG * meiste ? 'ganz' : GEMESSEN[flaeche.indexOf(meiste)];
}

export function blickAuf(stelle: Stelle, { teile, drei }: Modell, gruppen: Ledergruppe[]): Blick {
  switch (stelle) {
    case 'ganz':
      return { ansicht: 'ganz', teile: [] };
    case 'senkel':
      return { ansicht: 'schnuerung', teile: ['laces'] };
    case 'klett':
      return { ansicht: 'schnuerung', teile: teile.filter(({ id }) => id.startsWith('strap')).map(({ id }) => id) };
    case 'naht':
      return { ansicht: 'seite', teile: [] };
    case 'futter':
      return { ansicht: 'innen', teile: ['lining'] };
    case 'boden':
      return { ansicht: 'boden', teile: [] };
    case 'rahmen':
    case 'zwischensohle':
      return { ansicht: 'boden', teile: [SOHLENTEILE[stelle]] };
    case 'absatzkeil':
      return { ansicht: 'ferse', teile: [SOHLENTEILE[stelle]] };
    case 'laufsohle':
      return { ansicht: 'sohle', teile: [] };
    case 'absatzsohle':
      return { ansicht: 'boden', teile: [] };
    default: {
      const gruppe = gruppen.find(({ index }) => stelle === `leder:${index}`);
      const ids = gruppe?.teile.map(({ id }) => id) ?? [];
      return { ansicht: ansichtFuer(ids, drei?.sicht), teile: ids };
    }
  }
}
