import { useCallback, useEffect, useState } from 'react';
import { type CardLeather, sameLeather } from '@/lib/leder';
import { lederName } from './farben';
import type { Aufbau, Bodenfarben, Modell, Schuhteil, Variante } from './modelle';

/** „Techniker entscheidet“ */
export const TECHNIKER = 'techniker';
type OderTechniker<T> = T | typeof TECHNIKER;

/** What the customer picks; undo and redo go over all of it. */
export interface Entwurf {
  /** The leathers in the shoe, at most MAX_LEDER */
  leder: CardLeather[];
  /** Part → place in `leder` */
  teile: Record<string, number>;
  /** The ready-made design it still is; null: changed */
  variante: string | null;
  senkel: string | null;
  klett: OderTechniker<{ wieImBild: boolean; art: string; anzahl: string; breite: string }>;
  naht: string;
  /** null: as on the picture, not picked */
  futter: OderTechniker<{ type: string; name: string; hex: string }> | null;
  boden: Bodenfarben;
  /** The customer picked a sole colour: a ready-made design leaves it alone from then on */
  bodenSelbst: boolean;
  /** Laufsohle by id; null: not chosen yet */
  sohle: string | null;
  sohlenfarbe: string;
  /** What the picture of the ready-made design shows until the customer picks it */
  bild: {
    futter: string | null;
    sohle: string | null;
    /** Its sole, with the names `boden` has for it: a layer keeps its exact look until the customer colours it */
    aufbau?: Aufbau | null;
    boden?: Bodenfarben;
  };
}

/** No real limit for the customer: as many leathers as the shoe has parts (letters A–L) */
export const MAX_LEDER = 12;
const MAX_SCHRITTE = 60;

export type Modus = 'kombi' | 'einzeln' | 'ganz';

/** Draft and page together: a tap on the shoe may change both */
export interface Stand {
  jetzt: Entwurf;
  zurueck: Entwurf[];
  vor: Entwurf[];
  schritt: number;
  besucht: boolean[];
  modus: Modus;
  /** The picked leather (place in `leder`), for „Lederkombination“ */
  gruppe: number;
  /** The picked part, for „Jedes Teil einzeln“ */
  teil: string | null;
  hinweis: string;
  /** What is still missing to go on */
  fehlt: string;
  name: string;
  wunsch: string;
  /** Id of the sent design this one changes; null: a new one */
  gesendet: string | null;
}

/** A sent design, to go on with */
export type Vorlage = Pick<Stand, 'jetzt' | 'name' | 'wunsch' | 'gesendet'>;

export const KLETT = { wieImBild: true, art: 'Normal umgelegt', anzahl: '2', breite: '25 mm' };
export const NAEHTE = ['Ton in Ton', 'Weiß', 'Schwarz'];

/** What a ready-made design sets (the sole colours stay when the customer picked them) */
export const vonVariante = (variante: Variante, bisher?: Entwurf) => ({
  leder: variante.leder,
  teile: variante.teile,
  variante: variante.id,
  senkel: variante.senkel,
  boden: bisher?.bodenSelbst ? bisher.boden : variante.boden,
  bild: { futter: variante.futter ?? null, sohle: variante.sohle, aufbau: variante.aufbau ?? null, boden: variante.boden },
});

export function neuerEntwurf(modell: Modell, varianteId?: string | null): Entwurf {
  const variante = modell.varianten.find(({ id }) => id === varianteId) ?? modell.varianten[0];
  return {
    ...vonVariante(variante),
    klett: KLETT,
    naht: NAEHTE[0],
    futter: null,
    bodenSelbst: false,
    sohle: null,
    sohlenfarbe: '',
  };
}

const neuerStand = (modell: Modell, varianteId?: string | null): Stand => ({
  jetzt: neuerEntwurf(modell, varianteId),
  zurueck: [],
  vor: [],
  schritt: 0,
  besucht: [true, false, false, false, false],
  modus: 'kombi',
  gruppe: 0,
  teil: null,
  hinweis: '',
  fehlt: '',
  name: '',
  wunsch: '',
  gesendet: null,
});

export interface Ledergruppe {
  /** Place in `Entwurf.leder` */
  index: number;
  /** „A“, „B“ … */
  buchstabe: string;
  /** What a customer calls it: „Hauptfarbe“, „Fersenbesatz“, „Akzent 2“ */
  name: string;
  /** Where it is: „Vorderblatt, Quartier und 6 weitere“ */
  wo: string;
  leder: CardLeather;
  teile: Schuhteil[];
}

/** The leathers of the shoe with their parts. */
export function gruppenVon(modell: Modell, entwurf: Entwurf): Ledergruppe[] {
  const gruppen = entwurf.leder
    .map((leder, index) => ({ leder, index, teile: modell.teile.filter(({ id }) => entwurf.teile[id] === index) }))
    .filter(({ teile }) => teile.length > 0);
  const haupt = gruppen.reduce<(typeof gruppen)[number] | undefined>(
    (most, gruppe) => (!most || gruppe.teile.length > most.teile.length ? gruppe : most),
    undefined
  );
  let akzent = 0;
  return gruppen.map((gruppe, i) => {
    const labels = gruppe.teile.map(({ label }) => label);
    const name =
      gruppe === haupt ? 'Hauptfarbe' : labels.length <= 2 ? labels.join(' & ') : `Akzent ${++akzent}`;
    const wo = labels.length <= 3 ? labels.join(', ') : `${labels.slice(0, 2).join(', ')} und ${labels.length - 2} weitere`;
    return { ...gruppe, buchstabe: 'ABCDEFGHIJKL'[i] ?? String(i + 1), name, wo };
  });
}

/** The leather with the most parts */
export const hauptleder = (gruppen: Ledergruppe[]) =>
  gruppen.reduce((most, gruppe) => (gruppe.teile.length > most.teile.length ? gruppe : most));

/** Leaves out leathers no part has any more */
function aufgeraeumt(leder: CardLeather[], teile: Record<string, number>) {
  const used = [...new Set(Object.values(teile))].sort((a, b) => a - b);
  return {
    leder: used.map((i) => leder[i]),
    teile: Object.fromEntries(Object.entries(teile).map(([teil, i]) => [teil, used.indexOf(i)])),
  };
}

/** A change that „Rückgängig“ takes back */
const mit = (stand: Stand, aenderung: Partial<Entwurf>, seite: Partial<Stand> = {}): Stand => ({
  ...stand,
  hinweis: '',
  fehlt: '',
  ...seite,
  jetzt: { ...stand.jetzt, ...aenderung },
  zurueck: [...stand.zurueck, stand.jetzt].slice(-MAX_SCHRITTE),
  vor: [],
});

function lederWaehlen(modell: Modell, stand: Stand, neu: CardLeather): Stand {
  const { jetzt, modus, teil } = stand;
  const { leder, teile } = jetzt;
  if (modus === 'ganz') {
    return mit(
      stand,
      { leder: [neu], teile: Object.fromEntries(modell.teile.map(({ id }) => [id, 0])), variante: null },
      { gruppe: 0, hinweis: `Der ganze Schuh ist jetzt ${lederName(neu)}.` }
    );
  }
  const tausche = (index: number) => leder.map((known, i) => (i === index ? neu : known));
  if (modus === 'kombi') {
    const { index } = gruppenVon(modell, jetzt).find((gruppe) => gruppe.index === stand.gruppe) ?? { index: 0 };
    return sameLeather(leder[index], neu) ? stand : mit(stand, { leder: tausche(index), variante: null }, { gruppe: index });
  }

  // one part alone: it joins a leather that is in the shoe already, or brings a new one
  if (!teil) return stand;
  if (sameLeather(leder[teile[teil]], neu)) return stand;
  const schonDrin = leder.findIndex((known) => sameLeather(known, neu));
  if (schonDrin >= 0) return teilZuordnen(stand, schonDrin);
  const allein = Object.values(teile).filter((index) => index === teile[teil]).length === 1;
  if (allein) return mit(stand, { leder: tausche(teile[teil]), variante: null });
  if (leder.length >= MAX_LEDER) {
    const label = modell.teile.find(({ id }) => id === teil)?.label;
    return {
      ...stand,
      hinweis: `Ein Schuh kann höchstens ${MAX_LEDER} Leder haben. Wähle für ${label} oben ein Leder, das schon im Schuh ist.`,
    };
  }
  return mit(stand, { leder: [...leder, neu], teile: { ...teile, [teil]: leder.length }, variante: null });
}

function teilZuordnen(stand: Stand, index: number): Stand {
  const { jetzt, teil } = stand;
  if (!teil || jetzt.teile[teil] === index) return stand;
  return mit(stand, { ...aufgeraeumt(jetzt.leder, { ...jetzt.teile, [teil]: index }), variante: null }, { gruppe: 0 });
}

/** Drafts left open: going back to the shoe's page and in again keeps them (until the tab is reloaded). */
const offen = new Map<string, Stand>();
export const verwerfen = (modell: string) => void offen.delete(modell);

/** Fits the shoe as it is today: its parts may have changed since the design was sent */
const passt = (modell: Modell, { leder, teile }: Entwurf) => modell.teile.every(({ id }) => Boolean(leder[teile[id]]));

function anfangsStand(modell: Modell, varianteId: string | null, vorlage: Vorlage | null): Stand {
  const liegt = offen.get(modell.id);
  // (called with a design of the start page: that one, not the draft left open)
  if (varianteId) return neuerStand(modell, varianteId);
  if (!vorlage) return liegt && !liegt.gesendet ? liegt : neuerStand(modell);
  if (liegt?.gesendet === vorlage.gesendet) return liegt;
  const neu = neuerStand(modell);
  return {
    ...neu,
    ...vorlage,
    jetzt: passt(modell, vorlage.jetzt) ? { ...neu.jetzt, ...vorlage.jetzt } : neu.jetzt,
    besucht: neu.besucht.map(() => true),
  };
}

export function useEntwurf(modell: Modell, varianteId: string | null, vorlage: Vorlage | null) {
  const [stand, setStand] = useState<Stand>(() => anfangsStand(modell, varianteId, vorlage));
  useEffect(() => void offen.set(modell.id, stand), [modell.id, stand]);

  /** Page only: nothing to take back */
  const setzen = useCallback((seite: Partial<Stand>) => setStand((s) => ({ ...s, fehlt: '', ...seite })), []);
  const aendern = useCallback((aenderung: Partial<Entwurf>) => setStand((s) => mit(s, aenderung)), []);
  const leder = useCallback((neu: CardLeather) => setStand((s) => lederWaehlen(modell, s, neu)), [modell]);
  const zuordnen = useCallback((index: number) => setStand((s) => teilZuordnen(s, index)), []);
  const variante = useCallback(
    (gewaehlt: Variante, hinweis = `Variante ${gewaehlt.name} übernommen.`) =>
      setStand((s) => mit(s, vonVariante(gewaehlt, s.jetzt), { gruppe: 0, teil: null, hinweis })),
    []
  );
  const original = useCallback(() => variante(modell.varianten[0], 'Zurück auf Original.'), [modell, variante]);
  const zurueck = useCallback(
    () =>
      setStand((s) =>
        s.zurueck.length
          ? { ...s, jetzt: s.zurueck[s.zurueck.length - 1], zurueck: s.zurueck.slice(0, -1), vor: [s.jetzt, ...s.vor], hinweis: 'Rückgängig gemacht.' }
          : s
      ),
    []
  );
  const vor = useCallback(
    () =>
      setStand((s) =>
        s.vor.length ? { ...s, jetzt: s.vor[0], vor: s.vor.slice(1), zurueck: [...s.zurueck, s.jetzt], hinweis: '' } : s
      ),
    []
  );
  const schritt = useCallback(
    (nr: number) =>
      setStand((s) => ({ ...s, schritt: nr, besucht: s.besucht.map((war, i) => war || i === nr), hinweis: '', fehlt: '' })),
    []
  );

  return { stand, setzen, aendern, leder, zuordnen, variante, original, zurueck, vor, schritt };
}

export type EntwurfSteuerung = ReturnType<typeof useEntwurf>;
