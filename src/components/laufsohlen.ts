import type { Outsole } from '@/lib/shoe3d/sole/soleData';
import { sohlenfarbeDe, sohlenfarbeHex, sohlenmaterialDe, type Laufsohle, type Sohlengruppe } from '@/lib/sohlen';
import { TECHNIKER, type Entwurf } from './entwurf';

export const GRUPPEN: { gruppe: Sohlengruppe; titel: string; text: string }[] = [
  { gruppe: 'platte', titel: 'Plattenmaterial', text: 'Wird aus einer Platte genau für deinen Schuh zugeschnitten.' },
  { gruppe: 'laufsohle', titel: 'Laufsohlen', text: 'Fertig geformte Sohle mit durchgehendem Profil.' },
  { gruppe: 'absatz', titel: 'Mit Absatz', text: 'Hinten höher: Die Sohle bringt ihren eigenen Absatz mit.' },
];

export const sohlenTexte = ({ item }: Laufsohle) => ({
  kurz: item.kurz || sohlenmaterialDe(item.material),
  text: item.description.trim(),
  tags: item.applications,
});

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
  const { profil: tread, vorn } = sohle;
  return { id: null, tread, color: gummiHex(sohle, farbe), mm: vorn ?? staerke, ...(vorn && { heelMm: Math.max(staerke, vorn) }) };
}

/** The Laufsohle that is chosen; null: none yet, or the technician's choice */
export const gewaehlteSohle = ({ sohle }: Entwurf, sohlen: Laufsohle[] | null) =>
  sohle && sohle !== TECHNIKER ? (sohlen?.find(({ item }) => String(item.id) === sohle) ?? null) : null;
