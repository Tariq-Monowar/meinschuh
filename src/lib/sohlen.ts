import { useCallback, useEffect, useState } from 'react';
import { getSoles, type SohlenEintrag } from './api';
import type { Tread } from './shoe3d/sole/soleData';

export type SoleColor = 'Black' | 'White' | 'Brown' | 'Grey' | 'Blue' | 'Beige';

/** A sole of the catalogue, as the page shows it */
export interface Sohle {
  id: string;
  name: string;
  image: string;
  /** One short line for the customer */
  kurz: string;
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

/** The admin's categories as the page groups them; a Schalensohle is the technician's choice */
const GRUPPE: Record<string, Sohlengruppe> = { plate: 'platte', walking: 'laufsohle', Laufsohle_mit_Absatz: 'absatz' };

export interface Laufsohle {
  /** The tread the 3D shoe shows; null: plain rubber */
  profil: Tread | null;
  gruppe: Sohlengruppe;
  /** mm at the front, of a sole with a heel of its own: the catalogue's Stärke is that heel */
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
    image: eintrag.image ?? '',
    kurz: eintrag.short_text?.trim() ?? '',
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

/** The admin's Laufsohlen that can be delivered, in the admin's order. One that comes in several sizes is the technician's choice. */
const laufsohlenAus = (eintraege: SohlenEintrag[]): Laufsohle[] =>
  eintraege
    .filter(({ isActive, availability, sizes, title }) => isActive && title && availability !== 'unavailable' && (sizes?.length ?? 0) < 2)
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.title.localeCompare(b.title, 'de'))
    .flatMap((eintrag) => {
      const gruppe = GRUPPE[eintrag.category ?? ''];
      if (!gruppe) return [];
      const vorn = gruppe === 'absatz' ? eintrag.front_mm : null;
      const [breite, hoehe] = eintrag.tread_tile ?? [];
      const profil = eintrag.tread_3d ? { url: eintrag.tread_3d, ...(breite && hoehe && { tile: [breite, hoehe] as [number, number] }) } : null;
      return [{ profil, gruppe, ...(vorn && { vorn }), item: alsSohle(eintrag) }];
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
