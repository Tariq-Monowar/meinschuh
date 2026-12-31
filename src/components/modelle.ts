import type { CardLeather } from '@/lib/leder';
import type { OwnFinish, ShoeModel } from '@/lib/shoe3d/types';

/**
 * The shoes of the customer page, all from the catalogue (maßschaft_kollektion, v3/three-d-model/get-collection).
 * A shoe with an active 3D model is designed live in 3D, with the designs the admin made for it; every other
 * shoe of the catalogue shows its photo and a colour card.
 */

/** Colours of the sole's layers, by name (see BODENFARBEN) */
export interface Bodenfarben {
  rahmen: string;
  zwischensohle: string;
  absatzkeil: string;
}

/**
 * The sole of a design exactly as the 3D configurator builds it: real colours (hex), layers from the top down.
 * `boden` and `sohle` only name the nearest material that can be ordered.
 */
export interface Aufbau {
  rahmen: string;
  zwischensohle: { farbe: string; mm: number | null }[];
  absatzkeil: string;
  laufsohle: string;
}

export interface Variante {
  id: string;
  name: string;
  /** Its leathers; `original`: the look the shoe is delivered with, no leather of the colour card */
  leder: CardLeather[];
  /** Part → place in `leder` */
  teile: Record<string, number>;
  /** LACE_COLORS id; null: no laces */
  senkel: string | null;
  boden: Bodenfarben;
  /** Colour of the tread until the customer picks a Laufsohle; null: as delivered */
  sohle: string | null;
  /** null: a design from before the soles were kept exactly */
  aufbau?: Aufbau | null;
  /** Colour of the lining; null: as delivered */
  futter?: string | null;
  /** Picture of the design, as the admin made it from the 3D shoe */
  bild?: string;
}

export interface Schuhteil {
  id: string;
  label: string;
}

export interface Modell {
  /** The catalogue shoe's id, in the page address */
  id: string;
  name: string;
  kategorie: string;
  text: string;
  /** „Damen“, „Herren“; both for unisex shoes */
  geschlecht: string[];
  /** Hidden in the admin panel: not in the list */
  versteckt: boolean;
  /** The catalogue photo ('' where there is none) */
  foto: string;
  klett: boolean;
  teile: Schuhteil[];
  varianten: Variante[];
  /** null: no 3D, the photo stands for the shoe */
  drei: Schuh3d | null;
}

export interface Schuh3d {
  stage: ShoeModel;
  /** Shown until the shoe is loaded: the picture of its Original design */
  poster: string;
  /** Colour of the delivered lining */
  futter: string | null;
  /** Parts whose look in „Original“ comes from the colour card, not from the model's own picture */
  eigen: string[];
  /** Heights of the delivered sole at heel, ball and toe, mm; null: not measured, the delivered sole shows */
  hoehen: [number, number, number] | null;
  /** How much of every part each camera view shows, cm² (see ansichten.ts) */
  sicht: Record<string, number[]>;
}

/** Models whose file is a left shoe (as the partner's catalogue knows them, see its katalogModell.ts) */
const LINKE_MODELLE = /^(como|cortina|kolo|lucca|merano|milano|ravenna)/i;
/** The uploaded file's own name: its address without the folder and the upload's time in front */
const dateiname = (url: string | null) => (url ?? '').replace(/^.*\//, '').replace(/^\d+-/, '');

/** One shoe as the server sends it (see guid.txt of v3/three-d-model, get collection) */
export interface SammlungSchuh {
  id: string;
  name: string;
  catagoary: string | null;
  gender: string | null;
  description: string | null;
  verschlussart: string | null;
  image: string | null;
  /** Switched off in the admin panel: not in the list; a design already sent for it still opens */
  is_hidden?: boolean;
  three_d_model: string | null;
  three_d_model_config: {
    bytes: number;
    meshes: Record<string, string[]>;
    teile: Schuhteil[];
    klett?: boolean;
    futter?: string | null;
    toeX: 1 | -1;
    outerZ: 1 | -1;
    eigen?: string[];
    sicht?: Record<string, number[]>;
    hoehen?: [number, number, number];
    eigenLook?: Record<string, OwnFinish>;
    /** Heel and midsole of its sole are one piece: there is no Absatzkeil to colour */
    absatzEinteilig?: boolean;
  } | null;
  designs: {
    id: string;
    name: string;
    /** The card's picture (its own column three_d_model_design.image); null: none yet */
    image?: string | null;
    original?: boolean;
    leder: CardLeather[];
    teile: Record<string, number>;
    senkel?: string | null;
    boden?: Partial<Bodenfarben>;
    sohle?: string | null;
    aufbau?: Aufbau | null;
    futter?: string | null;
  }[];
}

export const BEIDE = ['Damen', 'Herren'];
export const ORIGINAL = 'original';

/** The layers of the sole, as the sole engine calls them */
export const SOHLENTEILE: Record<string, string> = {
  rahmen: 'foxing',
  zwischensohle: 'midsole',
  absatzkeil: 'heel',
  laufsohle: 'outsole',
};

const schluessel = (name: string) =>
  name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/[^a-z0-9]/g, '');

const vitello = (name: string, hex: string): CardLeather => ({ type: 'kalbleder-vitello', name, hex });
const NERO = vitello('Nero', '#26282a');
const TESTA = vitello('Testa di Moro', '#3a2318');
const COGNAC: CardLeather = { type: 'nappa', name: 'Marrone', hex: '#8b5a2b' };
const ANTRACITE: CardLeather = { type: 'nubukleder', name: 'Grigio Fumo', hex: '#4a4743' };
const BODEN: Bodenfarben = { rahmen: 'Off-White', zwischensohle: 'Off-White', absatzkeil: 'Off-White' };

/** The catalogue does not say which parts a shaft without 3D has: the usual ones for its kind */
function teileOhne3d(kategorie: string, klett: boolean): Schuhteil[] {
  const namen = /sandale/i.test(kategorie)
    ? ['Vorderfuß', 'Riemen', 'Seitenteile', 'Fersenkappe']
    : ['Vorderblatt', 'Quartier', klett ? 'Klettriemen' : 'Ösenleiste', 'Fersenkappe', 'Lasche'];
  return namen.map((label) => ({ id: schluessel(label), label }));
}

function variantenOhne3d(teile: Schuhteil[], senkel: string | null): Variante[] {
  const mit = (id: string, name: string, leder: CardLeather[], zweites: string[]): Variante => ({
    id,
    name,
    leder,
    teile: Object.fromEntries(teile.map((teil) => [teil.id, zweites.includes(teil.id) ? 1 : 0])),
    senkel,
    boden: BODEN,
    sohle: null,
  });
  const riemen = teile.filter(({ id }) => id === 'klettriemen' || id === 'riemen' || id === 'oesenleiste').map(({ id }) => id);
  return [
    mit('schwarz', 'Schwarz', [NERO], []),
    mit('zweifarbig', 'Zweifarbig', [NERO, ANTRACITE], [...riemen, 'fersenkappe']),
    mit('braun', 'Braun', [TESTA, COGNAC], riemen),
  ];
}

const geschlechter = (gender: string | null) => {
  const nur = BEIDE.filter((wer) => gender?.toLowerCase().includes(wer.toLowerCase()));
  return nur.length ? nur : BEIDE;
};

/** A design of the admin panel names only the sole layers it colours: the others follow the midsole */
const bodenAus = (boden: Partial<Bodenfarben> | undefined): Bodenfarben => {
  const mitte = boden?.zwischensohle ?? BODEN.zwischensohle;
  return { rahmen: boden?.rahmen ?? mitte, zwischensohle: mitte, absatzkeil: boden?.absatzkeil ?? mitte };
};

export function ausSammlung(roh: SammlungSchuh): Modell {
  const kategorie = roh.catagoary?.trim() || 'Weitere';
  const gemeinsam = {
    id: roh.id,
    name: roh.name,
    kategorie,
    text: roh.description?.trim() ?? '',
    geschlecht: geschlechter(roh.gender),
    versteckt: Boolean(roh.is_hidden),
  };
  const klettLaut = /klett|velcro/i.test(roh.verschlussart ?? '');
  const config = roh.three_d_model_config;

  if (roh.three_d_model && config && roh.designs.length) {
    // (the Original shows the shoe's own picture from the admin panel, the same one the partner sees)
    const varianten: Variante[] = roh.designs.map((design, i) => ({
      id: design.id,
      name: design.name,
      leder: design.leder,
      teile: design.teile,
      senkel: design.senkel ?? null,
      boden: bodenAus(design.boden),
      sohle: design.sohle ?? null,
      aufbau: design.aufbau ?? null,
      futter: design.futter ?? null,
      bild: (i ? design.image : (roh.image ?? design.image)) ?? undefined,
    }));
    const poster = varianten[0].bild ?? roh.image ?? '';
    return {
      ...gemeinsam,
      foto: roh.image ?? poster,
      klett: config.klett ?? klettLaut,
      teile: config.teile,
      varianten,
      drei: {
        stage: {
          id: roh.id,
          name: roh.name,
          url: roh.three_d_model,
          bytes: config.bytes,
          meshes: config.meshes,
          toeX: config.toeX,
          outerZ: config.outerZ,
          innerZ: LINKE_MODELLE.test(dateiname(roh.three_d_model)) ? -1 : 1,
          own: config.eigenLook,
          heelOnePiece: config.absatzEinteilig,
        },
        poster,
        futter: config.futter ?? null,
        eigen: config.eigen ?? [],
        hoehen: config.hoehen ?? null,
        sicht: config.sicht ?? {},
      },
    };
  }

  const sandale = /sandale/i.test(kategorie);
  const teile = teileOhne3d(kategorie, klettLaut);
  return {
    ...gemeinsam,
    foto: roh.image ?? '',
    klett: klettLaut || sandale,
    teile,
    varianten: variantenOhne3d(teile, klettLaut || sandale ? null : 'schwarz'),
    drei: null,
  };
}

/**
 * The collection as the customer sees it: without the shoes the admin panel hides, and a 3D shoe the catalogue holds twice (Sibiu: same name, same parts, same
 * designs) shows once. The other stays reachable by its address, for designs already sent.
 */
export function ohneDoppelte(modelle: Modell[]): Modell[] {
  const da = new Set<string>();
  return modelle.filter(({ versteckt, drei, name, geschlecht, kategorie, teile, varianten }) => {
    if (versteckt) return false;
    if (!drei) return true;
    const wer = JSON.stringify([name.trim().toLowerCase(), geschlecht, kategorie, teile, varianten.map((eine) => eine.name)]);
    return !da.has(wer) && Boolean(da.add(wer));
  });
}

/**
 * Catalogue photos are big (PNG of ~650 KB): the partner app's image server sends them at the size shown, as WebP
 * (it does the same for its own catalogue, so they are ready there). Without it the original comes, see below.
 */
const BILDSERVER = import.meta.env.VITE_IMAGE_SERVER;
const BREITEN = [384, 640, 828, 1080];
// (the pictures of the designs are small WebP files already: once more through the image server they only get worse)
const verkleinert = (url: string) =>
  Boolean(BILDSERVER) && url.startsWith('https://feetf1rst.s3.') && !/\.webp$/i.test(url);
/** One picture at one width (the image server knows 16, 32, 48, 64, 96, 128, 256, 384, 640 …) */
export const bildserver = (url: string, breite: number) =>
  verkleinert(url) ? `${BILDSERVER}/_next/image?url=${encodeURIComponent(url)}&w=${breite}&q=75` : url;
/**
 * The picture's address for showing AND for measuring it (schuhlage.ts): one download for both. The addition keeps it
 * apart from a copy the browser may have from elsewhere, which must not be read.
 */
export const lesbar = (url: string) => (url.startsWith('https://') ? `${url}?mass` : url);
export function fotoQuelle(url: string, sizes: string) {
  if (!verkleinert(url)) return { crossOrigin: 'anonymous' as const, src: lesbar(url) };
  const bei = (breite: number) => bildserver(url, breite);
  return { src: bei(640), srcSet: BREITEN.map((breite) => `${bei(breite)} ${breite}w`).join(', '), sizes };
}

/** How wide the photo is on a card of the start page and on the shoe's own page */
export const FOTO_KARTE = '(max-width: 559px) 50vw, 400px';
export const FOTO_SEITE = '(max-width: 919px) 92vw, min(46vw, 760px)';

/** The picture a shoe's page opens with: the look kept on its card, else the shoe as delivered */
export const startbild = ({ varianten, foto }: Modell, gewaehlt?: string) => gewaehlt ?? varianten[0]?.bild ?? foto;

/** The photo a card showed, by shoe: the shoe's page shows it at once (it is in the browser already) until its big one is there */
const gezeigt = new Map<string, string>();
export const merkeKartenbild = (id: string, url: string | undefined) => void (url && gezeigt.set(id, url));
export const kartenbild = (id: string) => gezeigt.get(id);

/** The photo of the shoe's page, fetched as the customer points at its card */
const vorgeladen = new Set<string>();
export function seitenfotoVorladen(url: string) {
  if (!url || vorgeladen.has(url)) return;
  vorgeladen.add(url);
  const { src, srcSet, sizes, crossOrigin } = { srcSet: undefined, sizes: '', crossOrigin: null, ...fotoQuelle(url, FOTO_SEITE) };
  const link = Object.assign(document.createElement('link'), { rel: 'preload', as: 'image', crossOrigin, href: src });
  if (srcSet) {
    link.setAttribute('imagesrcset', srcSet);
    link.setAttribute('imagesizes', sizes);
  }
  document.head.append(link);
}

/** The image server is away: every photo it did not send comes as the original */
document.addEventListener(
  'error',
  ({ target }) => {
    if (!(target instanceof HTMLImageElement)) return;
    // (a picture that may not be read is still shown)
    if (target.crossOrigin && target.src.endsWith('?mass')) {
      target.removeAttribute('crossorigin');
      target.src = target.src.replace(/\?mass$/, '');
      return;
    }
    if (!BILDSERVER || !target.src.startsWith(BILDSERVER)) return;
    const original = new URL(target.src).searchParams.get('url');
    target.removeAttribute('srcset');
    if (original) target.src = original;
  },
  true
);
