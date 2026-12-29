import { useSyncExternalStore } from 'react';
import { createShoeFinder } from '@/lib/api';
import type { Modell } from './modelle';

/**
 * The customer's assistant: one chat from the first wish to the finished shoe. On the start page and a shoe's page it
 * finds shoes (v3/three-d-model/shoe-finder/create); in the configurator the page hands every wish to the design AI
 * and sets the answer on the shoe. The chat stays while the customer moves between the pages, and over a reload.
 */

export interface Treffer {
  id: string;
  design: string | null;
  grund: string;
}

export interface Nachricht {
  id: number;
  rolle: 'kunde' | 'ki';
  text: string;
  /** The shoes the assistant picked */
  treffer?: Treffer[];
  /** What the assistant changed on the shoe */
  zeilen?: string[];
  /** The shoe it was changed on */
  modell?: string;
  /** Undo depth right after this change: its „Rückgängig“ only while nothing came after */
  stufe?: number;
  zurueck?: boolean;
  fehler?: boolean;
  /** The words to send again after a failure */
  nochmal?: string;
  /** The shoe this answer opened */
  geoeffnet?: string;
  /** The greeting of the configurator: never part of what the AI reads */
  hallo?: true;
  /** A step command the page carried out itself, and its fixed answer: nothing the AI needs to read */
  lokal?: true;
  /** The step (0–4) the configurator moved to with this answer */
  schritt?: number;
}

export type Verlauf = { role: 'kunde' | 'ki'; text: string };

/** The answer of the configurator to a wish */
export interface Antwort {
  text: string;
  zeilen?: string[];
  stufe?: number;
  vorschlaege?: string[];
  /** The customer wants another shoe: these words go to the shoe finder */
  suche?: string | null;
  /** The step (0–4) the configurator moved to */
  schritt?: number;
}

/** What the customer may simply say to move through the configurator, without the AI */
export type Befehl = 'weiter' | 'zurueck' | 'original' | 'fertig';

/** What the page the customer is on lets the assistant do */
export interface Kontext {
  /** The shoe being designed */
  modell: { id: string; name: string };
  senden: (wunsch: string, verlauf: Verlauf[]) => Promise<Antwort>;
  rueckgaengig: () => void;
  /** The first words on arrival from the chat */
  hallo: string;
  beispiele: string[];
  /** A command the page carries out itself (no AI, no cost); null: it cannot here, the AI takes the words */
  befehl?: (art: Befehl) => Antwort | null;
}

/**
 * The assistant is announced only („Kommt bald“, client's wish of 29.12.2026: it does not work well enough yet). true
 * brings it back everywhere: start page, shoe page and configurator.
 */
export const ASSISTENT_DA: boolean = false;

export type Art = 'suchen' | 'gestalten' | 'oeffnen';

interface Zustand {
  nachrichten: Nachricht[];
  vorschlaege: string[];
  offen: boolean;
  /** The wish being worked on, and what the assistant does with it */
  laeuft: { wunsch: string; art: Art } | null;
  kontext: Kontext | null;
  /** The configurator's undo depth now */
  tiefe: number;
}

export const SUCH_BEISPIELE = [
  'Bequem für jeden Tag',
  'Mit Klett, leicht anzuziehen',
  'Warm für den Winter',
  'Elegant fürs Büro',
];

const SPEICHER = 'kundenkonfigurator-assistent-v1';
const FEHLER = 'Das hat gerade nicht geklappt. Tippe auf „Nochmal“, dann versuche ich es gleich wieder.';

const leer: Zustand = { nachrichten: [], vorschlaege: SUCH_BEISPIELE, offen: false, laeuft: null, kontext: null, tiefe: 0 };
let z: Zustand = leer;
let naechsteId = 1;
const hoerer = new Set<() => void>();
let modelle: Modell[] = [];
let gehe: ((url: string) => void) | null = null;
/** The shoe the chat just opened: its configurator greets the customer */
let wartet: string | null = null;

function setze(teil: Partial<Zustand>) {
  z = { ...z, ...teil };
  hoerer.forEach((hoeren) => hoeren());
  if (!('nachrichten' in teil || 'vorschlaege' in teil)) return;
  try {
    sessionStorage.setItem(SPEICHER, JSON.stringify({ nachrichten: z.nachrichten.slice(-40), vorschlaege: z.vorschlaege }));
  } catch {
    // (storage off: the chat lives as long as the page)
  }
}

const dazu = (nachricht: Omit<Nachricht, 'id'>) => setze({ nachrichten: [...z.nachrichten, { ...nachricht, id: naechsteId++ }] });

// (the chat of this tab, also after a reload)
if (typeof window !== 'undefined') {
  try {
    const roh = sessionStorage.getItem(SPEICHER);
    if (roh) {
      const { nachrichten, vorschlaege } = JSON.parse(roh) as Pick<Zustand, 'nachrichten' | 'vorschlaege'>;
      if (Array.isArray(nachrichten)) {
        z = { ...z, nachrichten, vorschlaege: Array.isArray(vorschlaege) ? vorschlaege : SUCH_BEISPIELE };
        naechsteId = Math.max(0, ...nachrichten.map(({ id }) => id)) + 1;
      }
    }
  } catch {
    // (a broken entry: a new chat)
  }
}

const abonnieren = (hoeren: () => void) => {
  hoerer.add(hoeren);
  return () => void hoerer.delete(hoeren);
};

export const useAssistent = () =>
  useSyncExternalStore(
    abonnieren,
    () => z,
    () => leer
  );

/** What had the focus before the chat opened: it gets it back when the chat closes */
let vorher: HTMLElement | null = null;

export const oeffnen = () => {
  if (!z.offen) vorher = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  setze({ offen: true });
};

export const schliessen = () => {
  const ziel = vorher;
  vorher = null;
  setze({ offen: false });
  window.requestAnimationFrame(() => {
    if (ziel?.isConnected) ziel.focus({ preventScroll: true });
  });
};

/** A new chat */
export function neu() {
  setze({ nachrichten: [], vorschlaege: z.kontext?.beispiele ?? SUCH_BEISPIELE, laeuft: null });
}

/** The page tells how to move to another page, and which shoes there are */
export const verbinden = (navigieren: (url: string) => void, kollektion: Modell[]) => {
  gehe = navigieren;
  modelle = kollektion;
};

export const gestaltenUrl = (id: string, design: string | null) =>
  `/${id}/gestalten${design ? `?variante=${design}` : ''}`;

/** The customer opens a shoe of the chat: its configurator greets them there */
export const ankommen = (id: string) => void (wartet = id);

/** The configurator hands over its wishes while it is open */
export function anmelden(kontext: Kontext) {
  const neuDa = z.kontext?.modell.id !== kontext.modell.id;
  setze({ kontext });
  if (!neuDa) return () => abmelden(kontext);
  if (wartet === kontext.modell.id) {
    // (the customer came from the chat: it stays open beside the shoe)
    wartet = null;
    dazu({ rolle: 'ki', text: kontext.hallo, hallo: true });
    setze({ offen: true });
  }
  if (!z.laeuft) setze({ vorschlaege: kontext.beispiele });
  return () => abmelden(kontext);
}

function abmelden(kontext: Kontext) {
  if (z.kontext !== kontext) return;
  setze({ kontext: null, vorschlaege: z.laeuft ? z.vorschlaege : SUCH_BEISPIELE });
  // (the chat closes with the configurator, unless it is opening a shoe; a configurator that registers again at
  // once – React's second effect run, a new 3D file – keeps it open)
  if (wartet) return;
  window.setTimeout(() => {
    if (!z.kontext && !wartet && z.offen) setze({ offen: false });
  }, 0);
}

export const setzeTiefe = (tiefe: number) => z.tiefe !== tiefe && setze({ tiefe });

export function rueckgaengig(id: number) {
  z.kontext?.rueckgaengig();
  setze({ nachrichten: z.nachrichten.map((eintrag) => (eintrag.id === id ? { ...eintrag, zurueck: true } : eintrag)) });
}

const nameVon = (id: string) => modelle.find((modell) => modell.id === id);

/** The most the AI reads of one message: the customer's words, the assistant's own (the AI wrote them, it knows them) */
const LAENGE = { kunde: 300, ki: 160 };

const gekuerzt = (text: string, laenge: number) => (text.length > laenge ? `${text.slice(0, laenge - 1).trimEnd()}…` : text);

/**
 * The chat as the AI reads it: the last six messages, without the greeting. The shoes shown are named, so „den
 * ersten“ can be understood, and what the assistant set, so it knows the shoe as it is now.
 */
export function verlaufVon(nachrichten: Nachricht[]): Verlauf[] {
  const gelesen = nachrichten.filter(({ fehler, hallo }) => !fehler && !hallo);
  // (a step command and its fixed answer tell the AI nothing about the shoe: they leave room for what does; an undo
  // shows on the change it took back)
  return gelesen
    .filter(({ lokal, zeilen }) => !lokal || zeilen?.length)
    .slice(-6)
    .map(({ rolle, text, treffer, zeilen, zurueck }) => {
      if (rolle === 'kunde') return { role: rolle, text: gekuerzt(text, LAENGE.kunde) };
      const gezeigt = (treffer ?? [])
        .map(({ id, design }) => {
          const modell = nameVon(id);
          const variante = modell?.varianten.find((eintrag) => eintrag.id === design);
          return modell && `${modell.name}${variante ? ` – ${variante.name}` : ''}`;
        })
        .filter(Boolean);
      const gesetzt = [...(zeilen ?? []), ...(zurueck && zeilen?.length ? ['rückgängig gemacht'] : [])];
      // (what was shown or set counts more than the words around it: those give way first; the shoes shown stay
      // whole, „den zweiten“ must find its shoe)
      const zusatz = gezeigt.length
        ? ` [Gezeigt: ${gezeigt.join('; ')}]`
        : gesetzt.length
          ? ` [Gesetzt: ${gekuerzt(gesetzt.join('; '), 105)}]`
          : '';
      return { role: rolle, text: `${gekuerzt(text, Math.max(40, LAENGE.ki - zusatz.length))}${zusatz}` };
    });
}

const warten = (ms: number) => new Promise((weiter) => window.setTimeout(weiter, ms));

/**
 * No answer came at all (the line dropped, a timeout): only then is it worth sending once more. A server that answers
 * with an error has tried its fallback models already – again would cost a second time for the same failure.
 */
export const ohneAntwort = (fehler: unknown) =>
  typeof fehler === 'object' &&
  fehler !== null &&
  !(fehler as { response?: unknown }).response &&
  (fehler as { code?: string }).code !== 'ERR_CANCELED';

async function suchen(wunsch: string, verlauf: Verlauf[]) {
  const body = { wish: wunsch, history: verlauf };
  const { data } = await createShoeFinder(body).catch(async (fehler: unknown) => {
    if (!ohneAntwort(fehler)) throw fehler;
    await warten(1000);
    return createShoeFinder(body);
  });
  const gewaehlt = data?.oeffnen as { id: string; design: string | null } | null;
  if (gewaehlt && nameVon(gewaehlt.id)) {
    setze({ laeuft: { wunsch, art: 'oeffnen' } });
    dazu({ rolle: 'ki', text: data.antwort, geoeffnet: gewaehlt.id });
    await warten(650);
    ankommen(gewaehlt.id);
    gehe?.(gestaltenUrl(gewaehlt.id, gewaehlt.design));
    return;
  }
  dazu({ rolle: 'ki', text: data.antwort, treffer: (data.treffer ?? []).filter(({ id }: Treffer) => nameVon(id)) });
  if (data.vorschlaege?.length) setze({ vorschlaege: data.vorschlaege });
}

type Sprache = 'de' | 'en' | 'tr' | 'bn';

/**
 * The words that are a command by themselves, by language (written as `normal` leaves them). Only short, whole
 * commands: „weiter mit Rot“ or a question is a wish, the AI reads it.
 */
const BEFEHLE: Record<Sprache, Record<Befehl | 'rueckgaengig', string[]>> = {
  de: {
    weiter: ['weiter', 'weiter gehts', 'mach weiter', 'nächster schritt', 'naechster schritt', 'zum nächsten schritt'],
    zurueck: ['zurück', 'zurueck', 'schritt zurück', 'einen schritt zurück', 'ein schritt zurück', 'vorheriger schritt', 'geh zurück'],
    original: ['original', 'zum original', 'zurück zum original', 'zurück aufs original', 'zurück auf original', 'wie am anfang'],
    fertig: ['fertig', 'ich bin fertig', 'zum abschluss', 'abschluss', 'design fertig', 'fertig machen', 'abschließen', 'design abschließen'],
    rueckgaengig: ['rückgängig', 'rueckgaengig', 'rückgängig machen', 'mach das rückgängig', 'mach rückgängig'],
  },
  en: {
    weiter: ['next', 'next step', 'continue', 'go on'],
    zurueck: ['back', 'go back', 'previous', 'previous step', 'step back'],
    original: ['back to original', 'back to the original', 'start over', 'start again', 'reset'],
    fertig: ['finish', 'finished', 'done', 'im done', 'i am done', 'all done', 'finish design', 'finish the design', 'finish my design', 'finish it', 'design done', 'go to finish'],
    rueckgaengig: ['undo', 'undo that', 'revert'],
  },
  tr: {
    weiter: ['sonraki', 'sonraki adım', 'ileri', 'devam', 'devam et'],
    zurueck: ['geri', 'geri dön', 'önceki', 'önceki adım'],
    original: ['orijinal', 'baştan', 'baştan başla', 'en baştan', 'sıfırla'],
    fertig: ['bitti', 'bitir', 'bitirdim'],
    rueckgaengig: ['geri al'],
  },
  bn: {
    weiter: ['পরের ধাপ', 'পরের ধাপে যাও', 'এগিয়ে যাও'],
    zurueck: ['পেছনে', 'পিছনে', 'পেছনে যাও', 'পিছনে যাও', 'আগের ধাপ', 'আগের ধাপে যাও'],
    original: ['অরিজিনাল', 'শুরু থেকে', 'প্রথম থেকে'],
    fertig: ['শেষ', 'শেষ ধাপ', 'হয়ে গেছে', 'ডিজাইন শেষ', 'শেষ করো', 'ডিজাইন শেষ করো'],
    rueckgaengig: ['আগেরটা ফেরত', 'আগেরটা ফেরত দাও', 'আনডু'],
  },
};

/** The steps as the configurator names them (the page is German: so are they in every answer) */
const SCHRITT_NAMEN = ['Leder', 'Details', 'Boden', 'Laufsohle', 'Fertig'];

/** The fixed answers to the commands, in the language of the command */
const ANTWORTEN: Record<
  Sprache,
  { weiter: string; zurueck: string; fertig: string; anfang: string; ende: string; original: string; rueckgaengig: string; nichts: string }
> = {
  de: {
    weiter: 'Weiter geht’s mit „{}“.',
    zurueck: 'Zurück zu „{}“.',
    fertig: 'Hier ist der letzte Schritt, „{}“.',
    anfang: 'Du bist schon beim ersten Schritt.',
    ende: 'Du bist schon beim letzten Schritt.',
    original: 'Zurück auf das Original-Design.',
    rueckgaengig: 'Rückgängig gemacht.',
    nichts: 'Da gibt es gerade nichts rückgängig zu machen.',
  },
  en: {
    weiter: 'On to „{}“.',
    zurueck: 'Back to „{}“.',
    fertig: 'Here is the last step, „{}“.',
    anfang: 'You are at the first step already.',
    ende: 'You are at the last step already.',
    original: 'Back to the original design.',
    rueckgaengig: 'Undone.',
    nichts: 'There is nothing to undo right now.',
  },
  tr: {
    weiter: 'Sıradaki adım: „{}“.',
    zurueck: '„{}“ adımına döndük.',
    fertig: 'Son adım: „{}“.',
    anfang: 'Zaten ilk adımdasın.',
    ende: 'Zaten son adımdasın.',
    original: 'Orijinal tasarıma döndük.',
    rueckgaengig: 'Geri alındı.',
    nichts: 'Şu anda geri alınacak bir şey yok.',
  },
  bn: {
    weiter: 'পরের ধাপ: „{}“।',
    zurueck: '„{}“ ধাপে ফিরে গেলাম।',
    fertig: 'শেষ ধাপ: „{}“।',
    anfang: 'তুমি এখন প্রথম ধাপেই আছ।',
    ende: 'তুমি এখন শেষ ধাপেই আছ।',
    original: 'আসল ডিজাইনে ফিরিয়ে দিলাম।',
    rueckgaengig: 'আগের অবস্থায় ফিরিয়ে দিলাম।',
    nichts: 'এখন ফেরানোর মতো কিছু নেই।',
  },
};

/** Words of courtesy around a command: „Weiter, bitte!“ is „weiter“ */
const HOEFLICH = ['bitte', 'please', 'pls', 'plz', 'lütfen', 'দয়া করে', 'প্লিজ'];

/** Lower case, no punctuation, no courtesy, one way of writing (NFC: the Bengali „য়“ comes in two) */
function normal(text: string) {
  let wort = ` ${text
    .normalize('NFC')
    .toLowerCase()
    .replace(/\u0307/g, '')
    .replace(/[’'`´]/g, '')
    .replace(/[.,!?¡¿;:…।|"“”„«»()\-–—]+/g, ' ')
    .replace(/\s+/g, ' ')} `;
  for (const hoeflich of HOEFLICH) wort = wort.split(` ${hoeflich.normalize('NFC')} `).join(' ');
  return wort.replace(/\s+/g, ' ').trim();
}

/** The command these words are, and its language; null: a wish for the AI */
export function befehlVon(text: string): { art: Befehl | 'rueckgaengig'; sprache: Sprache } | null {
  // (a question – „fertig?“ – is no command: the AI answers it)
  if (text.length > 60 || /[?¿؟]\s*$/.test(text)) return null;
  const wort = normal(text);
  if (!wort) return null;
  for (const sprache of Object.keys(BEFEHLE) as Sprache[]) {
    for (const [art, woerter] of Object.entries(BEFEHLE[sprache]) as [Befehl | 'rueckgaengig', string[]][]) {
      if (woerter.some((eintrag) => normal(eintrag) === wort)) return { art, sprache };
    }
  }
  return null;
}

/** A command the configurator carries out at once, with a fixed answer: no AI, no cost. false: the AI takes it */
function lokal(wunsch: string, kontext: Kontext): boolean {
  const befehl = kontext.befehl && befehlVon(wunsch);
  if (!befehl || !kontext.befehl) return false;
  const texte = ANTWORTEN[befehl.sprache];
  if (befehl.art === 'rueckgaengig') {
    // (the chat's own latest change if it is the newest one, else the newest change at all, as the toolbar does)
    const letzte = [...z.nachrichten]
      .reverse()
      .find(({ stufe, zurueck, modell }) => stufe && !zurueck && modell === kontext.modell.id && stufe === z.tiefe);
    const da = Boolean(letzte) || z.tiefe > 0;
    dazu({ rolle: 'kunde', text: wunsch, lokal: true });
    if (letzte) rueckgaengig(letzte.id);
    else if (da) kontext.rueckgaengig();
    dazu({ rolle: 'ki', text: da ? texte.rueckgaengig : texte.nichts, lokal: true });
    setze({ offen: true });
    return true;
  }
  const antwort = kontext.befehl(befehl.art);
  if (!antwort) return false;
  const schritt = antwort.schritt;
  const text =
    befehl.art === 'original'
      ? texte.original
      : schritt === undefined
        ? befehl.art === 'zurueck'
          ? texte.anfang
          : texte.ende
        : texte[befehl.art].replace('{}', SCHRITT_NAMEN[schritt] ?? String(schritt + 1));
  dazu({ rolle: 'kunde', text: wunsch, lokal: true });
  dazu({ rolle: 'ki', text, zeilen: antwort.zeilen, stufe: antwort.stufe, schritt, modell: kontext.modell.id, lokal: true });
  // (another step: the customer sees it at once – the chat makes room, its answer stays in it)
  if (schritt !== undefined && befehl.art !== 'original') schliessen();
  else setze({ offen: true });
  return true;
}

/** The customer's words: the configurator sets them on the shoe, everywhere else the assistant finds shoes. */
export async function fragen(text: string) {
  const wunsch = text.trim();
  if (!wunsch || z.laeuft) return;
  const kontext = z.kontext;
  if (kontext && lokal(wunsch, kontext)) return;
  const verlauf = verlaufVon(z.nachrichten);
  dazu({ rolle: 'kunde', text: wunsch });
  setze({ vorschlaege: [], offen: true, laeuft: { wunsch, art: kontext ? 'gestalten' : 'suchen' } });
  try {
    if (!kontext) {
      await suchen(wunsch, verlauf);
      return;
    }
    const antwort = await kontext.senden(wunsch, verlauf);
    dazu({
      rolle: 'ki',
      text: antwort.text,
      zeilen: antwort.zeilen,
      stufe: antwort.stufe,
      schritt: antwort.schritt,
      modell: kontext.modell.id,
    });
    setze({ vorschlaege: antwort.vorschlaege ?? [] });
    if (antwort.suche) {
      setze({ laeuft: { wunsch: antwort.suche, art: 'suchen' } });
      await suchen(antwort.suche, verlaufVon(z.nachrichten));
    }
  } catch {
    dazu({ rolle: 'ki', text: FEHLER, fehler: true, nochmal: wunsch });
  } finally {
    setze({ laeuft: null });
  }
}

/** „Nochmal“ after a failure: the failed words once more */
export function nochmal(nachricht: Nachricht) {
  if (!nachricht.nochmal || z.laeuft) return;
  // (the failed words come again as the customer's newest message: the old pair goes)
  const bis = z.nachrichten.findIndex(({ id }) => id === nachricht.id);
  let frage = bis - 1;
  while (frage >= 0 && z.nachrichten[frage].rolle !== 'kunde') frage--;
  setze({ nachrichten: z.nachrichten.filter((_, i) => i !== bis && i !== frage) });
  void fragen(nachricht.nochmal);
}
