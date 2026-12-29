import { type CardLeather, readableName } from '@/lib/leder';
import { ORIGINAL } from './modelle';

/** The colour card's materials as the customer sees them, in this order */
export const MATERIALIEN: { name: string; typen: string[]; text: string }[] = [
  {
    name: 'Kalbleder Vitello',
    typen: ['kalbleder-vitello'],
    text: 'Glattes, feines Kalbleder. Pflegeleicht, formstabil und zeitlos, der Klassiker für jeden Tag.',
  },
  {
    name: 'Nubukleder',
    typen: ['nubukleder'],
    text: 'Leicht angeschliffen, mit samtig weicher Oberfläche. Wirkt warm und etwas sportlicher.',
  },
  {
    name: 'Softvelourleder',
    typen: ['softvelourleder'],
    text: 'Velours mit kurzem, dichtem Flor. Besonders weich und anschmiegsam, gut bei empfindlichen Füßen.',
  },
  {
    name: 'Hirschleder',
    typen: ['hirschleder-gemustert'],
    text: 'Sehr weich und dehnbar, mit natürlicher Narbung. Gibt nach, wo der Fuß Platz braucht.',
  },
  {
    name: 'Nappa',
    typen: ['nappa'],
    text: 'Weiches, geschmeidiges Glattleder mit feinem Glanz. Fühlt sich vom ersten Tag an eingetragen an.',
  },
  {
    name: 'Sportmaterialien',
    typen: ['performance-textil', 'fashion-mesh-gepolstert', 'soft-touch-material-gepraegt'],
    text: 'Leicht und atmungsaktiv. Gut für sportliche Modelle und warme Tage.',
  },
  {
    name: 'Sonstiges',
    typen: [],
    text: 'Besondere Oberflächen wie Lack, Metallic oder Prägung. Für Akzente an einzelnen Teilen.',
  },
];

export const materialVon = (type: string) =>
  type === ORIGINAL ? 'Original' : (MATERIALIEN.find(({ typen }) => typen.includes(type)) ?? MATERIALIEN[6]).name;

/** German words for the card's Italian colour names, for a colour that brings no German name of its own */
const DEUTSCH: Record<string, string> = {
  nero: 'Schwarz',
  bianco: 'Weiß',
  'bianco ottico': 'Reinweiß',
  avorio: 'Elfenbein',
  crema: 'Creme',
  beige: 'Beige',
  sabbia: 'Sand',
  tortora: 'Taupe',
  grigio: 'Grau',
  'grigio chiaro': 'Hellgrau',
  'grigio scuro': 'Dunkelgrau',
  'grigio fumo': 'Rauchgrau',
  antracite: 'Anthrazit',
  argento: 'Silber',
  oro: 'Gold',
  gold: 'Gold',
  marrone: 'Braun',
  'testa di moro': 'Mokka',
  ebano: 'Ebenholz',
  cognac: 'Cognac',
  cuoio: 'Naturbraun',
  rosso: 'Rot',
  bordeaux: 'Bordeaux',
  rosa: 'Rosa',
  fuxia: 'Fuchsia',
  fucsia: 'Fuchsia',
  arancio: 'Orange',
  arancione: 'Orange',
  giallo: 'Gelb',
  verde: 'Grün',
  'verde oliva': 'Olivgrün',
  petrol: 'Petrol',
  blu: 'Blau',
  'blu notte': 'Nachtblau',
  'blu classico': 'Marineblau',
  'blu navy': 'Marineblau',
  'blu corallo': 'Mittelblau',
  azzurro: 'Hellblau',
  viola: 'Lila',
  'platino python': 'Platin-Python',
  'pelle coccodrillo': 'Kroko',
  'teca bianco': 'Teca Weiß',
  'teca grigia': 'Teca Grau',
};

/** The card's German names by type and name: a leather picked from the card keeps only those two */
const KARTE = new Map<string, string>();
const schluessel = ({ type, name }: CardLeather) => `${type}|${name}`;

/** Remembers the German names of the loaded card (called on every render of a page that loads it; cheap) */
export function merkeKarte(farben: readonly (CardLeather & { de?: string })[] | null) {
  for (const farbe of farben ?? []) if (farbe.de) KARTE.set(schluessel(farbe), farbe.de);
}

/** The colour's German name: the card's own, else the word for its Italian name („Nero“ → „Schwarz“) */
export function deutsch(farbe: CardLeather & { de?: string }) {
  const name = readableName(farbe.name.trim());
  const de = (farbe.de ?? KARTE.get(schluessel(farbe)))?.trim();
  if (de && de.toLowerCase() !== name.toLowerCase()) return readableName(de);
  return DEUTSCH[name.toLowerCase()] ?? name;
}

/** „Schwarz, Kalbleder Vitello“; the model's own leather only „Schwarz“ (the word „Original“ tells a customer nothing) */
export const lederName = (leder: CardLeather & { de?: string }) =>
  `${deutsch(leder)}${leder.farbe?.name ? ` in ${leder.farbe.name}` : ''}${leder.type === ORIGINAL ? '' : `, ${materialVon(leder.type)}`}`;

/** The leathers of „Sonstiges“ by what they are: the card files Python, Kroko, goat … all under one category */
const MUSTER: [RegExp, string][] = [
  [/python|pitone/i, 'Python'],
  [/coccodrillo|croco|kroko/i, 'Kroko'],
  [/capra|ziegen/i, 'Ziegenleder'],
  [/mesh/i, 'Mesh'],
  [/glitter/i, 'Glitter'],
  [/\black\b|vernice/i, 'Lack'],
  [/teca/i, 'Teca'],
  [/metallic/i, 'Metallic'],
];

/**
 * A leather in the assistant's lines of what it changed: „Python Platin“, „Krokoleder“, „Pink, Softvelourleder“,
 * „Nubukleder, in Cognac gefärbt“ – never „Sonstiges“, a word that tells the customer nothing.
 */
export function zeilenLeder(leder: CardLeather & { de?: string }) {
  const name = deutsch(leder);
  if (leder.type === ORIGINAL) return leder.farbe?.name ? `Originalleder, in ${leder.farbe.name} gefärbt` : name;
  const material = materialVon(leder.type);
  const sonder = material === MATERIALIEN[6].name;
  const muster = sonder ? MUSTER.find(([wort]) => wort.test(`${leder.name} ${name}`))?.[1] : undefined;
  if (leder.farbe?.name) return `${muster ?? (sonder ? name : material)}, in ${leder.farbe.name} gefärbt`;
  if (!sonder) return `${name}, ${material}`;
  if (muster) return name.toLowerCase().includes(muster.toLowerCase()) ? name : `${muster} ${name}`;
  return /leder|mesh|textil/i.test(name) ? name : `${name}, Sonderleder`;
}

export const FARBFAMILIEN = [
  'Schwarz',
  'Grau',
  'Weiß und Creme',
  'Beige und Sand',
  'Braun',
  'Blau',
  'Rot und Rosa',
  'Grün',
  'Gold',
] as const;
export type Farbfamilie = (typeof FARBFAMILIEN)[number];

const rgb = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);

export function familieVon(hex: string): Farbfamilie {
  const [r, g, b] = rgb(hex);
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [light, range] = [(max + min) / 2, max - min];
  const strength = range ? range / (1 - Math.abs(2 * light - 1)) : 0;
  if (strength < 0.12 || range < 0.05) return light < 0.2 ? 'Schwarz' : light > 0.82 ? 'Weiß und Creme' : 'Grau';
  if (light < 0.11) return 'Schwarz';
  const sector = max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  const hue = sector * 60;
  if (hue >= 160 && hue < 260) return 'Blau';
  if (hue >= 70 && hue < 160) return 'Grün';
  if (hue >= 260 || hue < 14) return 'Rot und Rosa';
  if (light > 0.82) return 'Weiß und Creme';
  if (hue >= 38 && strength > 0.45 && light > 0.42) return 'Gold';
  return light > 0.55 ? 'Beige und Sand' : 'Braun';
}

/** The entry whose colour comes closest */
export function naechste<T extends { hex: string }>(hex: string, liste: T[]): T | undefined {
  const weit = (other: string) => rgb(other).reduce((sum, value, i) => sum + (value - rgb(hex)[i]) ** 2, 0);
  return liste.reduce<T | undefined>((best, entry) => (!best || weit(entry.hex) < weit(best.hex) ? entry : best), undefined);
}

/** EVA colours of the sole (as on the order's Boden page) */
export const BODENFARBEN: { name: string; hex: string; label?: string }[] = [
  { name: 'Off-White', label: 'Naturweiß', hex: '#EDECE8' },
  { name: 'Hellgrau', hex: '#BEBEBC' },
  { name: 'Sandbeige', hex: '#C7B18F' },
  { name: 'Dunkelbraun', hex: '#302923' },
  { name: 'Schwarzblau', hex: '#152A45' },
  { name: 'Tiefschwarz', hex: '#2A2A2A' },
];
/** Not offered for now (client: not sure it can be made); designs that already have it keep name and colour */
const NICHT_IM_ANGEBOT = [{ name: 'Cognac', hex: '#B08767' }];
export const bodenHex = (name: string) => [...BODENFARBEN, ...NICHT_IM_ANGEBOT].find((farbe) => farbe.name === name)?.hex ?? '#EDECE8';
/** As the customer reads it (the order keeps `name`) */
export const bodenName = (name: string) => BODENFARBEN.find((farbe) => farbe.name === name)?.label ?? name;
