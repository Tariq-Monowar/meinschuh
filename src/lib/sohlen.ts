import { useCallback, useEffect, useState } from 'react';
import { getSoles, type SohlenEintrag } from './api';
import type { OutsoleId } from './shoe3d/sole/soleData';

export type SoleColor = 'Black' | 'White' | 'Brown' | 'Grey' | 'Blue' | 'Beige';

/** A sole of the catalogue, as the page shows it */
export interface Sohle {
  id: string;
  name: string;
  image: string;
  description: string;
  brand: string;
  material: string;
  colors: SoleColor[];
  /** The catalogue's own hex of a colour, where it has one */
  hex: Partial<Record<SoleColor, string>>;
  /** mm */
  thickness: number[];
  weight: string;
  applications: string[];
}

/** The groups of the catalogue, as the partner's order form has them */
export type Sohlengruppe = 'platte' | 'laufsohle' | 'absatz';

/**
 * Laufsohlen that exist as a 3D model: catalogue title → id of the tread. `bild`: a rendered picture of the sheet (no
 * photo of it), only until the catalogue has one. Those of the group `absatz` bring a heel of
 * their own: the catalogue's Stärke is that heel, `vorn` what the sole measures at the front (Newflex: its description;
 * Roccia 1136: 8 mm in the partner's older sole list and at the dealers, with the same 24.5 mm heel).
 */
const LAUFSOHLEN: { art: OutsoleId; gruppe: Sohlengruppe; label: string; title: RegExp; vorn?: number; bild?: string }[] = [
  { art: 'astro-star', gruppe: 'platte', label: 'NORA Astro Star', title: /astro\s*star/i },
  { art: 'safe-walking-7120', gruppe: 'platte', label: 'VIBRAM Safe Walking', title: /safe\s*walking/i, bild: '/konfigurator/sohle/safe-walking-foto.webp' },
  { art: 'trekking', gruppe: 'platte', label: 'VIBRAM Megalug', title: /megalug/i },
  { art: 'netzprofil', gruppe: 'platte', label: 'VIBRAM Ciliegio', title: /ciliegio/i },
  { art: 'zeus-su621', gruppe: 'laufsohle', label: 'SVIG Zeus', title: /zeus/i },
  { art: 'friedrich', gruppe: 'laufsohle', label: 'VIBRAM Friedrich', title: /friedrich/i },
  { art: 'zegama', gruppe: 'laufsohle', label: 'VIBRAM Zegama', title: /zegama/i },
  { art: 'jumping-519', gruppe: 'laufsohle', label: 'SVIG Jumping', title: /jumping/i },
  { art: 'roccia-newflex', gruppe: 'absatz', label: 'VIBRAM Roccia Newflex', title: /roccia.*newflex/i, vorn: 10.5 },
  { art: 'roccia-1136', gruppe: 'absatz', label: 'VIBRAM Roccia 1136, separater Absatz', title: /roccia\s*1136.*separat/i, vorn: 8 },
  { art: 'roccia-1136-caramel', gruppe: 'absatz', label: 'VIBRAM Roccia 1136', title: /roccia\s*1136(?!.*separat)/i, vorn: 8 },
];

export interface Laufsohle {
  art: OutsoleId;
  gruppe: Sohlengruppe;
  label: string;
  /** mm at the front, of a sole with a heel of its own */
  vorn?: number;
  item: Sohle;
}

const FARBEN: Record<SoleColor, { de: string; hex: string }> = {
  Black: { de: 'Schwarz', hex: '#111111' },
  White: { de: 'Weiß', hex: '#f6f5f2' },
  Brown: { de: 'Braun', hex: '#6b4a2b' },
  Grey: { de: 'Grau', hex: '#9aa0a6' },
  Blue: { de: 'Blau', hex: '#2e5c8a' },
  Beige: { de: 'Beige', hex: '#d9c9a8' },
};
const MATERIAL: Record<string, string> = { Rubber: 'Gummi', PU: 'PU', EVA: 'EVA', Leather: 'Leder' };

export const sohlenfarbeDe = (farbe: string) => FARBEN[farbe as SoleColor]?.de ?? farbe;
export const sohlenmaterialDe = (material: string) => MATERIAL[material] ?? material;
export const sohlenfarbeHex = (sohle: Sohle, farbe: string) =>
  sohle.hex[farbe as SoleColor] ?? FARBEN[farbe as SoleColor]?.hex ?? '';

/** „Black(#000)“ or „black“ → Black, #000 */
function farbeAus(roh: string): { farbe: SoleColor; hex?: string } | null {
  const wort = roh.split('(')[0].trim().toLowerCase();
  const farbe = (Object.keys(FARBEN) as SoleColor[]).find((name) => name.toLowerCase() === (wort === 'gray' ? 'grey' : wort));
  if (!farbe) return null;
  const hex = roh.match(/\(#?\s*#?([0-9a-f]{3,8})\s*\)/i)?.[1];
  return { farbe, hex: hex && `#${hex}` };
}

const zahlen = (wert: unknown) =>
  (Array.isArray(wert) ? wert : [wert]).filter((x): x is number => typeof x === 'number' && !Number.isNaN(x));

function alsSohle(eintrag: SohlenEintrag): Sohle {
  const farben = (eintrag.colors ?? []).flatMap((roh) => farbeAus(roh ?? '') ?? []);
  const einsatz = eintrag.recommended_applications?.length ? eintrag.recommended_applications : eintrag.applications;
  return {
    id: eintrag.id,
    name: eintrag.title,
    image: eintrag.image,
    description: eintrag.description ?? '',
    brand: eintrag.brand,
    material: eintrag.material,
    colors: [...new Set(farben.map(({ farbe }) => farbe))],
    hex: Object.fromEntries(farben.filter(({ hex }) => hex).map(({ farbe, hex }) => [farbe, hex])),
    thickness: zahlen(eintrag.thickness),
    weight: eintrag.weight ?? '',
    applications: einsatz?.filter(Boolean) ?? [],
  };
}

/** The Laufsohlen with a 3D model that can be delivered. One that comes in several sizes is the technician's choice. */
const laufsohlenAus = (eintraege: SohlenEintrag[]): Laufsohle[] =>
  LAUFSOHLEN.flatMap(({ title, bild, ...sohle }) => {
    const eintrag = eintraege.find(
      (einer) => einer.isActive && title.test(einer.title) && einer.availability !== 'unavailable' && (einer.sizes?.length ?? 0) < 2
    );
    return eintrag ? [{ ...sohle, item: alsSohle({ ...eintrag, image: eintrag.image || bild || '' }) }] : [];
  });

async function laden() {
  const eintraege: SohlenEintrag[] = [];
  let cursor: string | null = null;
  // (one page today; the limit keeps a wrong cursor from looping)
  for (let seite = 0; seite < 5; seite++) {
    const antwort = await getSoles(cursor);
    eintraege.push(...antwort.sohlen);
    cursor = antwort.weiter;
    if (!cursor) break;
  }
  return laufsohlenAus(eintraege);
}

export function useLaufsohlen() {
  const [list, setList] = useState<Laufsohle[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    laden().then(
      (sohlen) => !left && setList(sohlen),
      () => !left && setFailed(true)
    );
    return () => {
      left = true;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return { list, failed, retry };
}
