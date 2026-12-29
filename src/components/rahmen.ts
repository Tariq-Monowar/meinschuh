import type { Welt } from '@/lib/shoe3d/sole/soleData';
import { BODENFARBEN, bodenHex, bodenName } from './farben';

/**
 * The Rahmen that can really be made, as the partner's catalogue has them (feetf1rst.tech, Bodenkonstruktion ›
 * Rahmen): EVA in five colours, leather with a seam or with notches in four. In a design a Rahmen is one name, the
 * leather ones „Lederrahmen mit Ziernaht Natur“: the partner's order form reads it (uebernahme.ts there).
 */
export type RahmenArt = 'eva' | 'ziernaht' | 'profil';

const EVA = ['Off-White', 'Hellgrau', 'Sandbeige', 'Schwarzblau', 'Tiefschwarz'];
const LEDERFARBEN = [
  { name: 'Natur', hex: '#D9C9A8' },
  { name: 'Braun', hex: '#6B4A2B' },
  { name: 'Dunkelbraun', hex: '#3D2617' },
  { name: 'Schwarz', hex: '#111111' },
];
const LEDER = [
  { art: 'ziernaht', titel: 'Ziernaht', style: 'ziernaht' },
  { art: 'profil', titel: 'Profil', style: 'gerippt' },
] as const;

interface Rahmen {
  /** As it is kept in the design */
  name: string;
  /** As the customer reads it beside its kind */
  farbe: string;
  hex: string;
  look: Welt;
}

const lederrahmen = LEDER.map(({ art, titel, style }) => ({
  art,
  rahmen: LEDERFARBEN.map(({ name, hex }): Rahmen => ({
    name: `Lederrahmen mit ${titel} ${name}`,
    farbe: name,
    hex,
    look: { color: hex, material: 'leder', style },
  })),
}));

export const RAHMEN_ARTEN: { art: RahmenArt; titel: string; text: string; rahmen: Rahmen[] }[] = [
  {
    art: 'eva',
    titel: 'EVA',
    text: 'Leicht und schlicht',
    rahmen: BODENFARBEN.filter(({ name }) => EVA.includes(name)).map(({ name, label, hex }) => ({
      name,
      farbe: label ?? name,
      hex,
      look: { color: hex, material: 'eva', style: 'glatt' },
    })),
  },
  { art: 'ziernaht', titel: 'Leder mit Ziernaht', text: 'Mit sichtbarer Naht', rahmen: lederrahmen[0].rahmen },
  { art: 'profil', titel: 'Leder mit Profil', text: 'Mit feinen Kerben', rahmen: lederrahmen[1].rahmen },
];

export const artVon = (name: string) => RAHMEN_ARTEN.find(({ rahmen }) => rahmen.some((einer) => einer.name === name)) ?? RAHMEN_ARTEN[0];
const rahmenVon = (name: string) => artVon(name).rahmen.find((einer) => einer.name === name);
export const istLederrahmen = (name: string) => name.startsWith('Lederrahmen ');
export const LEDERRAHMEN = lederrahmen.flatMap(({ rahmen }) => rahmen.map(({ name }) => name));

/** How it looks on the 3D shoe */
export const rahmenLook = (name: string): Welt => rahmenVon(name)?.look ?? { color: bodenHex(name), material: 'eva', style: 'glatt' };

/** As the customer reads it: „Leder mit Ziernaht, Natur“ */
export function rahmenName(name: string) {
  const { titel } = artVon(name);
  return istLederrahmen(name) ? `${titel}, ${rahmenVon(name)?.farbe ?? ''}` : bodenName(name);
}

/** The Rahmen for a whole sole in this colour. EVA has none in Dunkelbraun: Tiefschwarz comes closest */
export const rahmenFuer = (name: string) => (rahmenVon(name) ? name : 'Tiefschwarz');

/** Another kind of Rahmen in the colour that comes closest to the one there is now */
export function inArt(art: RahmenArt, bisher: string) {
  const { rahmen } = RAHMEN_ARTEN.find((eine) => eine.art === art)!;
  const farbe = rahmenVon(bisher)?.farbe;
  const dunkel = parseInt(rahmenLook(bisher).color.slice(1, 3), 16) < 60;
  const gleich = rahmen.find((einer) => einer.farbe === farbe);
  if (gleich) return gleich.name;
  // (leather is made in its natural colour unless something else is asked for)
  const vorschlag = art === 'eva' ? (dunkel ? 'Tiefschwarz' : 'Sandbeige') : dunkel ? 'Schwarz' : 'Natur';
  return (rahmen.find((einer) => einer.farbe === vorschlag) ?? rahmen[0]).name;
}
