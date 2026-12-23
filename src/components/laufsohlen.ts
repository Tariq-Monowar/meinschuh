import { sohlenfarbeDe, sohlenfarbeHex, sohlenmaterialDe, type Laufsohle } from '@/lib/sohlen';
import { TECHNIKER, type Entwurf } from './entwurf';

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

export function sohlenAngaben({ item }: Laufsohle) {
  return [
    { name: 'Material', wert: sohlenmaterialDe(item.material) },
    { name: 'Gewicht', wert: item.weight.trim().replace(/^([\d.,]+)\s*(?=\D)/, '$1 ').trim() },
    { name: 'Stärke', wert: item.thickness.map((mm) => `${mm} mm`).join(' oder ') },
  ].map(({ name, wert }) => ({ name, wert: wert || '–' }));
}

export const sohlenfarbe = sohlenfarbeDe;
export const sohlenHex = ({ item }: Laufsohle, farbe: string) => sohlenfarbeHex(item, farbe) || '#191a1a';

/** Black and white as rubber shows them (values of the 3D configurator): pure black hides its own tread */
const GUMMI: Record<string, string> = { Black: '#1c1c1d', White: '#f0efeb' };
export const gummiHex = (sohle: Laufsohle, farbe: string) => GUMMI[farbe] ?? sohlenHex(sohle, farbe);

/** The Laufsohle that is chosen; null: none yet, or the technician's choice */
export const gewaehlteSohle = ({ sohle }: Entwurf, sohlen: Laufsohle[] | null) =>
  sohle && sohle !== TECHNIKER ? (sohlen?.find(({ item }) => String(item.id) === sohle) ?? null) : null;
