import { LACE_LOOK, leatherFinish, leatherLook } from '@/lib/shoe3d/leatherLooks';
import type { Outsole, SoleChoice } from '@/lib/shoe3d/sole/soleData';
import type { PartFinish } from '@/lib/shoe3d/types';
import { laceColor, sameLeather } from '@/lib/leder';
import { TECHNIKER, type Entwurf } from './entwurf';
import { bodenHex } from './farben';
import { ORIGINAL, type Modell } from './modelle';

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

/**
 * The sole under the 3D shoe, built by the 3D configurator's sole engine in the chosen colours. Its heights are
 * the delivered sole's, measured on the model itself (or as the admin panel gives them).
 */
export function sohleIn3d({ drei, varianten: [original] }: Modell, { boden, bild }: Pick<Entwurf, 'boden' | 'bild'>, laufsohle: Outsole | null): SoleChoice | null {
  if (!drei) return null;
  const [heelMm, ballMm, toeMm] = drei.hoehen ?? [null, null, null];
  return {
    heelMm,
    ballMm,
    toeMm,
    heelShape: 'keil',
    frontRoll: 'ballen',
    heelRoll: false,
    heelInnerMm: 0,
    heelOuterMm: 0,
    midsole: [{ color: bodenHex(boden.zwischensohle), mm: null }],
    heel: [{ color: bodenHex(boden.absatzkeil), mm: null }],
    welt: { color: bodenHex(boden.rahmen), material: 'eva', style: 'glatt' },
    outsole: laufsohle ?? { ...ERSTE_LAUFSOHLE, color: bild.sohle ?? original.sohle ?? ERSTE_LAUFSOHLE.color },
  };
}
