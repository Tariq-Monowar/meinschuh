import type { Outsole } from '@/lib/shoe3d/sole/soleData';
import { sohlenfarbeDe, sohlenfarbeHex, sohlenmaterialDe, type Laufsohle, type Sohlengruppe } from '@/lib/sohlen';
import { TECHNIKER, type Entwurf } from './entwurf';

export const GRUPPEN: { gruppe: Sohlengruppe; titel: string; text: string }[] = [
  { gruppe: 'platte', titel: 'Plattenmaterial', text: 'Wird aus einer Platte genau für deinen Schuh zugeschnitten.' },
  { gruppe: 'laufsohle', titel: 'Laufsohlen', text: 'Fertig geformte Sohle mit durchgehendem Profil.' },
  { gruppe: 'absatz', titel: 'Mit Absatz', text: 'Hinten höher: Die Sohle bringt ihren eigenen Absatz mit.' },
];

/** What the catalogue does not say in the customer's words (texts of the design) */
const TEXTE: { muster: RegExp; kurz: string; text: string; tags: string[] }[] = [
  {
    muster: /astro/i,
    kurz: 'Bewährtes Profil, hält lange',
    text: 'Klassische Gummisohle mit bewährtem Profil für sicheren Halt und hohe Abriebfestigkeit. Ideal für orthopädische Maßschuhe im Alltag und vielseitige Versorgungen.',
    tags: ['Individualbau', 'Klassiker'],
  },
  { muster: /safe walking|7120/i, kurz: 'Rutschfest auf nassen Böden', text: '', tags: ['Sicherheit', 'Alltag'] },
  { muster: /megalug/i, kurz: 'Grobes Profil für draußen', text: '', tags: ['Outdoor', 'Wandern'] },
  { muster: /ciliegio/i, kurz: 'Feines Wellenprofil, dezent', text: '', tags: ['Individualbau', 'Leicht'] },
  { muster: /zeus/i, kurz: 'Leicht, flexibel, dämpft gut', text: '', tags: ['Leicht', 'Vielseitig'] },
  { muster: /friedrich/i, kurz: 'Griffig auf vielen Böden', text: '', tags: ['Vielseitig'] },
  { muster: /zegama/i, kurz: 'Starker Halt auf Schotter und Fels', text: '', tags: ['Trail', 'Outdoor'] },
  { muster: /jumping/i, kurz: 'Tiefe, breite Stollen', text: '', tags: ['Outdoor'] },
  { muster: /newflex/i, kurz: 'Kräftiges Profil, dabei leicht', text: '', tags: ['Outdoor', 'Leicht'] },
  { muster: /1136.*separat/i, kurz: 'Absatz als eigenes Teil, hält lange', text: '', tags: ['Robust', 'Langlebig'] },
  { muster: /1136/i, kurz: 'Tiefes Profil, extrem robust', text: '', tags: ['Berg', 'Outdoor'] },
];

export function sohlenTexte({ item }: Laufsohle) {
  const bekannt = TEXTE.find(({ muster }) => muster.test(item.name));
  const tags = item.applications;
  return {
    kurz: bekannt?.kurz ?? sohlenmaterialDe(item.material),
    text: item.description.trim() || bekannt?.text || '',
    tags: tags.length ? tags : (bekannt?.tags ?? []),
  };
}

const mm = (wert: number) => `${wert.toLocaleString('de-DE')} mm`;
export function sohlenAngaben({ gruppe, item }: Laufsohle) {
  return [
    { name: 'Material', wert: sohlenmaterialDe(item.material) },
    { name: 'Gewicht', wert: item.weight.trim().replace(/^([\d.,]+)\s*(?=\D)/, '$1 ').trim() },
    { name: gruppe === 'absatz' ? 'Absatzhöhe' : 'Stärke', wert: item.thickness.map(mm).join(' oder ') },
  ].map(({ name, wert }) => ({ name, wert: wert || '–' }));
}

export const sohlenfarbe = sohlenfarbeDe;
export const sohlenHex = ({ item }: Laufsohle, farbe: string) => sohlenfarbeHex(item, farbe) || '#191a1a';

/** Black and white as rubber shows them (values of the 3D configurator): pure black hides its own tread */
const GUMMI: Record<string, string> = { Black: '#1c1c1d', White: '#f0efeb' };
export const gummiHex = (sohle: Laufsohle, farbe: string) => GUMMI[farbe] ?? sohlenHex(sohle, farbe);

/** The sole as the 3D shoe wears it; one with a heel of its own is thinner at the front than at the back */
export function trittIn3d(sohle: Laufsohle, farbe: string): Outsole {
  const staerke = sohle.item.thickness[0] || 4;
  const { art: id, vorn } = sohle;
  return { id, color: gummiHex(sohle, farbe), mm: vorn ?? staerke, ...(vorn && { heelMm: Math.max(staerke, vorn) }) };
}

/** The Laufsohle that is chosen; null: none yet, or the technician's choice */
export const gewaehlteSohle = ({ sohle }: Entwurf, sohlen: Laufsohle[] | null) =>
  sohle && sohle !== TECHNIKER ? (sohlen?.find(({ item }) => String(item.id) === sohle) ?? null) : null;
