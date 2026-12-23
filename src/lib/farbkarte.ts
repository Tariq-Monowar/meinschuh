import { useCallback, useEffect, useState } from 'react';
import { getDigitalColors, type FarbkartenArt, type FarbkartenEintrag } from './api';
import type { CardLeather } from './leder';

/** A colour of the CRM colour card. */
export interface CardColor extends CardLeather {
  id: string;
  /** German name */
  de: string;
  category: string;
  /** Photo of the colour, for patterns without one colour */
  image: string;
}

const HEX = /^#[0-9a-f]{6}$/i;

const schluessel = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '');
const passt = (a: string, b: string) => {
  const [x, y] = [schluessel(a), schluessel(b)];
  return Boolean(x && y) && (x.includes(y) || y.includes(x));
};

/** Category of the card → `ledertyp` of an order (the same mapping as in the partner app) */
const LEDERTYPEN: [string, string][] = [
  ['Kalbleder Vitello', 'kalbleder-vitello'],
  ['Nappa', 'nappa'],
  ['Nappa (Weiches Glattleder)', 'nappa'],
  ['Softvelourleder', 'softvelourleder'],
  ['Softvelour Leder', 'softvelourleder'],
  ['Nubukleder', 'nubukleder'],
  ['Hirschleder', 'hirschleder-gemustert'],
];
/** The leathers of „Sonstige“, by the words of their name or picture */
const SONSTIGE: { name: RegExp; bild?: RegExp; typ: string }[] = [
  { name: /python/, bild: /python/, typ: 'textil-python-effekt' },
  { name: /teca/, bild: /performance/, typ: 'performance-textil' },
  { name: /mesh/, bild: /mesh/, typ: 'fashion-mesh-gepolstert' },
  { name: /nine|squillo/, bild: /softtouch/, typ: 'soft-touch-material-gepraegt' },
  { name: /glitter/, bild: /glitter/, typ: 'glitter' },
  { name: /metallic|platin/, typ: 'metallic-finish' },
];

function lederTyp(kategorie: string, name: string, bild: string) {
  const bekannt = LEDERTYPEN.find(([titel]) => titel === kategorie) ?? LEDERTYPEN.find(([titel]) => passt(titel, kategorie));
  if (bekannt) return bekannt[1];
  if (!passt(kategorie, 'Sonstige')) return 'sonstige';
  const [n, b] = [name.toLowerCase(), bild.toLowerCase()];
  return SONSTIGE.find((art) => art.name.test(n) || art.bild?.test(b))?.typ ?? 'sonstige';
}

const FUTTER: Record<string, string> = {
  'Innenfutter Leder': 'lining-leder',
  'Innenfutter Sport Mesh': 'lining-sport-mesh',
  'Innenfutter Comfort Line': 'lining-comfort',
};

function futterTyp(kategorie: string, bild: string) {
  if (FUTTER[kategorie]) return FUTTER[kategorie];
  const b = bild.toLowerCase();
  if (kategorie === 'Innenfutter') {
    if (b.includes('nappa')) return 'lining-leder';
    if (b.includes('performance')) return 'lining-sport-mesh';
    if (b.includes('softvelour')) return 'lining-comfort';
  }
  // (a category the app has no id for goes by its name)
  return kategorie.trim();
}

function alsFarbe(eintrag: FarbkartenEintrag, art: FarbkartenArt): CardColor | null {
  const name = eintrag.it_name?.trim() || eintrag.de_name?.trim();
  const image = String(eintrag.image || eintrag.image_color || '').trim();
  const kategorie = eintrag.category ?? '';
  const type = art === 'innenfutter' ? futterTyp(kategorie, image) : lederTyp(kategorie, name ?? '', image);
  if (!name || !type) return null;
  const hexa = String(eintrag.hexa || '').trim();
  return {
    id: eintrag.id,
    type,
    name,
    de: eintrag.de_name?.trim() || name,
    // (a card entry without a colour is a white leather)
    hex: HEX.test(hexa) ? hexa.toLowerCase() : '#ffffff',
    category: kategorie,
    image,
  };
}

async function laden(art: FarbkartenArt): Promise<CardColor[]> {
  const farben: CardColor[] = [];
  let cursor: string | null = null;
  // (the whole card is one page today; the limit keeps a wrong cursor from looping)
  for (let seite = 0; seite < 10; seite++) {
    const antwort = await getDigitalColors(art, cursor);
    for (const eintrag of antwort.farben) {
      const farbe = alsFarbe(eintrag, art);
      if (farbe) farben.push(farbe);
    }
    cursor = antwort.weiter;
    if (!cursor) break;
  }
  return farben;
}

const TTL_MS = 5 * 60 * 1000;
const cache = new Map<FarbkartenArt, { at: number; colors: Promise<CardColor[]> }>();

/** All colours of the card, loaded once and kept for a few minutes. */
function farbkarte(art: FarbkartenArt): Promise<CardColor[]> {
  const known = cache.get(art);
  if (known && Date.now() - known.at < TTL_MS) return known.colors;
  const colors = laden(art);
  cache.set(art, { at: Date.now(), colors });
  colors.catch(() => {
    if (cache.get(art)?.colors === colors) cache.delete(art);
  });
  return colors;
}

export function useColorCard(kind: FarbkartenArt) {
  const [colors, setColors] = useState<CardColor[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    farbkarte(kind).then(
      (list) => !left && setColors(list),
      () => !left && setFailed(true)
    );
    return () => {
      left = true;
    };
  }, [kind, attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return { colors, failed, retry };
}
