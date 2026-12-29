import { LACE_LOOK, leatherFinish, leatherLook } from '@/lib/shoe3d/leatherLooks';
import type { EvaLayer, Outsole, SoleChoice, Welt } from '@/lib/shoe3d/sole/soleData';
import type { PartFinish } from '@/lib/shoe3d/types';
import { laceColor, sameLeather } from '@/lib/leder';
import { TECHNIKER, type Entwurf } from './entwurf';
import { bodenHex } from './farben';
import { ORIGINAL, type Bodenfarben, type Modell } from './modelle';
import { rahmenLook } from './rahmen';

/** What the parts of the 3D shoe's upper wear; a part left out keeps the look the shoe is delivered with. */
export function aussehen({ drei, varianten: [original] }: Modell, entwurf: Entwurf) {
  const finishes: Record<string, PartFinish> = {};
  if (!drei) return finishes;

  for (const [teil, index] of Object.entries(entwurf.teile)) {
    const leder = entwurf.leder[index];
    const wieGeliefert = sameLeather(leder, original.leder[original.teile[teil]]) && !drei.eigen.includes(teil);
    if (wieGeliefert) continue;
    // (the delivered look of another part is no leather of the card: calf in its colour)
    finishes[teil] =
      leder.type === ORIGINAL ? { look: leatherLook('kalbleder-vitello', '', leder.hex), color: leder.hex } : leatherFinish(leder);
  }

  const senkel = entwurf.senkel !== original.senkel ? laceColor(entwurf.senkel) : null;
  if (senkel) finishes.laces = { look: LACE_LOOK, color: senkel.hex };

  const { futter, bild } = entwurf;
  if (futter && futter !== TECHNIKER) {
    finishes.lining = { look: leatherLook(futter.type, futter.name, futter.hex), color: futter.hex };
  } else if (bild.futter) {
    finishes.lining = { look: leatherLook('lining-leder', '', bild.futter), color: bild.futter };
  }
  return finishes;
}

/** What the shoe shows before a Laufsohle is picked. */
const ERSTE_LAUFSOHLE: Outsole = { id: 'netzprofil', color: '#1c1c1d', mm: 6 };

/** The sole's layers in their exact colours: the design's own where the customer changed nothing, else the picked Bodenfarbe */
export function sohlenschichten({ boden, bild: { aufbau, boden: imDesign } }: Pick<Entwurf, 'boden' | 'bild'>) {
  const wieDesign = (schicht: keyof Bodenfarben) => (aufbau && imDesign?.[schicht] === boden[schicht] ? aufbau : null);
  const einfarbig = (name: string): EvaLayer[] => [{ color: bodenHex(name), mm: null }];
  const eigen = wieDesign('rahmen');
  const rahmen: Welt = eigen ? { color: eigen.rahmen, material: 'eva', style: 'glatt' } : rahmenLook(boden.rahmen);
  return {
    rahmen,
    zwischensohle:
      wieDesign('zwischensohle')?.zwischensohle.map(({ farbe, mm }): EvaLayer => ({ color: farbe, mm })) ??
      einfarbig(boden.zwischensohle),
    absatzkeil: wieDesign('absatzkeil')?.absatzkeil ?? bodenHex(boden.absatzkeil),
  };
}

/**
 * The sole under the 3D shoe, built by the 3D configurator's sole engine in the chosen colours. Its heights are
 * the delivered sole's, measured on the model itself (or as the admin panel gives them).
 */
export function sohleIn3d({ drei, varianten: [original] }: Modell, entwurf: Pick<Entwurf, 'boden' | 'bild'>, laufsohle: Outsole | null): SoleChoice | null {
  if (!drei) return null;
  const { rahmen, zwischensohle, absatzkeil } = sohlenschichten(entwurf);
  const { aufbau, sohle } = entwurf.bild;
  const [heelMm, ballMm, toeMm] = drei.hoehen ?? [null, null, null];
  return {
    // (a sole with a heel of its own: that heel makes the height, not the delivered one)
    heelMm: laufsohle?.heelMm ? null : heelMm,
    ballMm,
    toeMm,
    heelShape: 'keil',
    frontRoll: 'ballen',
    heelRoll: false,
    heelInnerMm: 0,
    heelOuterMm: 0,
    midsole: zwischensohle,
    heel: [{ color: absatzkeil, mm: null }],
    welt: rahmen,
    outsole: laufsohle ?? { ...ERSTE_LAUFSOHLE, color: aufbau?.laufsohle ?? sohle ?? original.sohle ?? ERSTE_LAUFSOHLE.color },
  };
}
