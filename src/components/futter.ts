import type { CardColor } from '@/lib/farbkarte';
import { TECHNIKER, type Entwurf } from './entwurf';
import { deutsch, naechste } from './farben';
import type { Modell } from './modelle';

/** The lining card's groups as the customer sees them */
const FUTTER: { muster: RegExp; name: string; text: string }[] = [
  { muster: /leder/i, name: 'Leder (Premium)', text: 'Glattes Futterleder, langlebig und angenehm auf der Haut.' },
  { muster: /mesh/i, name: 'Sportfutter', text: 'Atmungsaktives Textilfutter, gut bei warmen Füßen.' },
  { muster: /comfort/i, name: 'Komfortfutter', text: 'Weiches Komfortfutter, diabetikerfreundlich.' },
  { muster: /lammfell/i, name: 'Lammfell', text: 'Warmes Lammfell für kalte Tage.' },
];

export const futterArt = (kategorie: string) =>
  FUTTER.find(({ muster }) => muster.test(kategorie)) ?? { name: kategorie.replace(/^innenfutter\s*/i, ''), text: '' };

export const futterName = (farbe: CardColor) => `${futterArt(farbe.category).name}, ${deutsch(farbe)}`;

/** The lining that is chosen, or the card's one closest to the picture. */
export function futterWahl(modell: Modell, { futter, bild }: Entwurf, farben: CardColor[] | null) {
  if (!farben || futter === TECHNIKER) return null;
  if (futter) return farben.find(({ type, name }) => type === futter.type && name === futter.name) ?? null;
  const leder = farben.filter(({ category }) => /leder/i.test(category));
  return naechste(bild.futter ?? modell.drei?.futter ?? '#cdb48f', leder.length ? leder : farben) ?? null;
}
