import type { Laufsohle } from '@/lib/sohlen';
import { LACE_COLORS, type CardLeather, sameLeather } from '@/lib/leder';
import type { CardColor } from '@/lib/farbkarte';
import type { Stelle } from './ansichten';
import { KLETT, MAX_LEDER, NAEHTE, TECHNIKER, gruppenVon, vonVariante, type Entwurf, type Ledergruppe } from './entwurf';
import { BODENFARBEN, MATERIALIEN, deutsch, lederName, materialVon, zeilenLeder } from './farben';
import { futterName } from './futter';
import { sohlenTexte, sohlenfarbe } from './laufsohlen';
import { ORIGINAL, type Bodenfarben, type Modell } from './modelle';
import { LEDERRAHMEN, istLederrahmen, rahmenFuer, rahmenName } from './rahmen';
import { ANZAHL, BREITE, RIEMEN } from './SchrittDetails';

/**
 * The assistant in the configurator: what the page sends with the customer's words (v3/three-d-model/design-ai/create),
 * and the answer turned into one change of the draft – one step for „Rückgängig“.
 */

export interface KiAntwort {
  variante: string | null;
  teile: { teil: string; leder: string; farbe: { name: string; hex: string } | null }[];
  senkel: string | null;
  naht: string | null;
  futter: string | null;
  klett: { modus: string; art: string | null; anzahl: string | null; breite: string | null } | null;
  boden: Partial<Record<keyof Bodenfarben, string | null>> | null;
  sohle: string | null;
  sohlenfarbe: string | null;
  schritt: number | null;
  /** The name the customer said */
  name: string | null;
  /** A sentence for the technician, of what nothing can pick */
  notiz: string | null;
  /** The customer wants another shoe: their words for the shoe finder */
  suche: string | null;
  antwort: string;
  vorschlaege: string[];
  /** The language of the customer's newest words (ISO-639-1), when the server tells */
  sprache?: string | null;
  /** The customer asked for a change (false: a question) */
  aendert?: boolean;
  /** What of the wish is not possible with the lists, in the customer's words; null: all of it was set */
  fehlt?: string | null;
}

export interface KiLage {
  modell: Modell;
  entwurf: Entwurf;
  schritt: number;
  leder: CardColor[] | null;
  futter: CardColor[] | null;
  sohlen: Laufsohle[] | null;
  /** The name on the last step, so far */
  name: string;
}

const KLETT_WAHL = { arten: RIEMEN, anzahl: ANZAHL, breiten: BREITE };

/** A lining the CRM files under the outer leathers („ledertypen“, category „Innenfutter“): no leather for the shaft */
const istFutter = ({ category }: CardColor) => /^\s*innenfutter/i.test(category ?? '');

/** The card's entry of a leather in the shoe (its dye aside); the model's own look has none */
function karteVon(stueck: CardLeather | undefined, karte: CardColor[]) {
  if (!stueck) return undefined;
  const roh = { type: stueck.type, name: stueck.name, hex: stueck.hex };
  const gleich = karte.filter((farbe) => sameLeather(farbe, roh));
  return gleich.find((farbe) => !istFutter(farbe)) ?? gleich[0];
}

/** Words of a wish that may mean the Laufsohle */
const UM_SOHLE =
  /sohle|sole|profil|tread|absatz|heel|grip|griff|halt|rutsch|slip|outdoor|draußen|wander|hik|berg|mountain|trail|gelände|robust|vibram|svig|zeus|friedrich|zegama|jumping|roccia/i;

/** Everything the customer can pick, as the assistant reads it */
export function kiAnfrage(wish: string, verlauf: { role: 'kunde' | 'ki'; text: string }[], lage: KiLage) {
  const { modell, entwurf, schritt, leder, futter, sohlen } = lage;
  const karte = leder ?? [];
  // (the linings in the outer card stay out unless a part wears one: the AI must not offer them as a shaft leather)
  const getragen = new Set(modell.teile.map(({ id }) => karteVon(entwurf.leder[entwurf.teile[id]], karte)?.id));
  const farben = karte.filter((farbe) => !istFutter(farbe) || getragen.has(farbe.id));
  const faerben: { name: string; hex: string }[] = [];
  for (const farbe of farben) {
    const name = deutsch(farbe);
    if (!faerben.some((known) => known.name === name)) faerben.push({ name, hex: farbe.hex });
  }
  const sohle = sohlen?.find(({ item }) => String(item.id) === entwurf.sohle);
  const umSohle = schritt === 3 || UM_SOHLE.test([wish, ...verlauf.slice(-2).map(({ text }) => text)].join(' '));
  const futterJetzt =
    entwurf.futter === TECHNIKER
      ? 'Techniker entscheidet'
      : entwurf.futter
        ? (futter?.find(({ type, name }) => entwurf.futter !== TECHNIKER && type === entwurf.futter?.type && name === entwurf.futter?.name)?.id ?? entwurf.futter.name)
        : 'wie geliefert';

  return {
    wish,
    /** The language to answer in, when the page is sure of it (the AI misread short English as German) */
    sprache: spracheSicher(wish),
    history: verlauf.slice(-6).map(({ role, text }) => ({ role: role === 'kunde' ? 'kunde' : 'assistent', text })),
    shoe: { name: modell.name, kategorie: modell.kategorie, schritt },
    parts: modell.teile.map(({ id, label }) => {
      const jetzt = entwurf.leder[entwurf.teile[id]];
      return {
        id,
        label,
        now: jetzt ? lederName(jetzt) : '–',
        /** The card's id of its leather now; „original“: the look it is delivered with */
        leder: karteVon(jetzt, karte)?.id ?? (jetzt?.type === ORIGINAL ? ORIGINAL : ''),
        farbe: jetzt?.farbe ? { name: jetzt.farbe.name, hex: jetzt.farbe.hex } : null,
        /** Its colour as it shows: the server keeps it when only the type changes („make it snake“) */
        hex: jetzt ? (jetzt.farbe?.hex ?? jetzt.hex) : null,
      };
    }),
    leathers: farben.map((farbe) => ({
      id: farbe.id,
      material: materialVon(farbe.type),
      name: `${deutsch(farbe)} (${farbe.name})`,
      hex: farbe.hex,
    })),
    dyes: faerben,
    maxLeder: MAX_LEDER,
    varianten: modell.varianten.map(({ id, name }) => ({ id, name })),
    senkel: modell.varianten[0]?.senkel ? LACE_COLORS.map(({ id, label }) => ({ id, label })) : [],
    klett: modell.klett ? KLETT_WAHL : null,
    naehte: NAEHTE,
    futter: (futter ?? []).map((farbe) => ({ id: farbe.id, name: futterName(farbe) })),
    boden: [
      ...BODENFARBEN.map(({ name, label }) => ({ name, label: label ?? name })),
      // (only when it is asked for: every word sent costs)
      ...(/rahmen|welt|frame/i.test(wish) ? LEDERRAHMEN.map((name) => ({ name, label: name })) : []),
    ],
    // (all of them only when it is about the sole, else the four plates: every word sent costs)
    sohlen: (sohlen ?? []).filter(({ gruppe }) => gruppe === 'platte' || umSohle).map((eintrag) => ({
      id: String(eintrag.item.id),
      name: eintrag.item.name,
      text: sohlenTexte(eintrag).kurz,
      farben: eintrag.item.colors as string[],
    })),
    materialien: MATERIALIEN.map(({ name, text }) => ({ name, text })),
    jetzt: {
      design: modell.varianten.find(({ id }) => id === entwurf.variante)?.name ?? 'eigenes Design',
      senkel: entwurf.senkel,
      naht: entwurf.naht,
      futter: futterJetzt,
      boden: entwurf.boden,
      sohle: sohle ? String(sohle.item.id) : entwurf.sohle === TECHNIKER ? 'techniker' : null,
      sohlenName: sohle?.item.name ?? null,
      sohlenfarbe: entwurf.sohlenfarbe || null,
      name: lage.name.trim() || 'fehlt',
    },
  };
}

/**
 * The answer as one change of the draft, the lines that say what changed, and the place the shoe turns to.
 * null: the answer changes nothing (a question, or nothing that fits).
 */
export function kiAnwenden(antwort: KiAntwort, lage: KiLage) {
  const { modell, entwurf, leder: karte, futter, sohlen } = lage;
  const zeilen: string[] = [];
  const stellen: Stelle[] = [];
  let basis: Entwurf = entwurf;
  const aenderung: Partial<Entwurf> = {};

  const variante = antwort.variante ? modell.varianten.find(({ id }) => id === antwort.variante) : undefined;
  if (variante) {
    Object.assign(aenderung, vonVariante(variante, entwurf));
    basis = { ...entwurf, ...aenderung };
    zeilen.push(`Design „${variante.name}“`);
    stellen.push('ganz');
  }

  if (antwort.teile.length && karte) {
    const neu = new Map(antwort.teile.map((eintrag) => [eintrag.teil, eintrag]));
    const lederFuer = (teil: string): CardLeather | undefined => {
      const gesagt = neu.get(teil);
      const bisher = basis.leder[basis.teile[teil]];
      // (the model's own look is on no card: „original“ keeps it, only its dye may change)
      const farbe =
        gesagt && (karte.find(({ id }) => String(id) === gesagt.leder) ?? (gesagt.leder === ORIGINAL && bisher?.type === ORIGINAL ? bisher : undefined));
      if (!gesagt || !farbe) return bisher;
      const { type, name, hex } = farbe;
      return gesagt.farbe ? { type, name, hex, farbe: gesagt.farbe } : { type, name, hex };
    };
    const liste: CardLeather[] = [];
    const teile: Record<string, number> = {};
    for (const { id } of modell.teile) {
      const stueck = lederFuer(id);
      if (!stueck) continue;
      let at = liste.findIndex((known) => sameLeather(known, stueck));
      if (at < 0) at = liste.push(stueck) - 1;
      teile[id] = at;
    }
    // what changed, by leather, in the words of the leather step: „Hauptfarbe → Python Platin“
    const geaendert = new Map<number, string[]>();
    for (const { id } of modell.teile) {
      const vorher = entwurf.leder[entwurf.teile[id]];
      const nachher = liste[teile[id]];
      if (nachher && !sameLeather(vorher, nachher)) geaendert.set(teile[id], [...(geaendert.get(teile[id]) ?? []), id]);
    }
    if (geaendert.size) {
      Object.assign(aenderung, { leder: liste, teile, variante: null });
      const bereiche = gruppenVon(modell, entwurf);
      for (const [at, ids] of geaendert) {
        const ganz = modell.teile.every(({ id }) => teile[id] === at);
        zeilen.push(`${ganz ? 'Ganzer Schuh' : teileText(ids, modell, bereiche)} → ${zeilenLeder(liste[at])}`);
      }
      stellen.push('ganz');
    }
  }

  if (antwort.senkel && modell.varianten[0]?.senkel && antwort.senkel !== entwurf.senkel) {
    aenderung.senkel = antwort.senkel;
    zeilen.push(`Schnürsenkel → ${antwort.senkel === TECHNIKER ? 'Techniker entscheidet' : LACE_COLORS.find(({ id }) => id === antwort.senkel)?.label}`);
    stellen.push('senkel');
  }

  if (antwort.naht && antwort.naht !== entwurf.naht) {
    aenderung.naht = antwort.naht;
    zeilen.push(`Nähte → ${antwort.naht === TECHNIKER ? 'Techniker entscheidet' : antwort.naht}`);
    stellen.push('naht');
  }

  if (antwort.futter) {
    const farbe = futter?.find(({ id }) => String(id) === antwort.futter);
    if (antwort.futter === TECHNIKER) {
      aenderung.futter = TECHNIKER;
      zeilen.push('Innenfutter → Techniker entscheidet');
    } else if (farbe) {
      aenderung.futter = { type: farbe.type, name: farbe.name, hex: farbe.hex };
      zeilen.push(`Innenfutter → ${futterName(farbe)}`);
    }
    stellen.push('futter');
  }

  if (antwort.klett && modell.klett) {
    const bisher = entwurf.klett === TECHNIKER ? KLETT : entwurf.klett;
    if (antwort.klett.modus === TECHNIKER) {
      aenderung.klett = TECHNIKER;
      zeilen.push('Klettverschluss → Techniker entscheidet');
    } else if (antwort.klett.modus === 'wie-im-bild') {
      aenderung.klett = { ...KLETT };
      zeilen.push('Klettverschluss → wie im Bild');
    } else {
      const klett = {
        wieImBild: false,
        art: antwort.klett.art ?? bisher.art,
        anzahl: antwort.klett.anzahl ?? bisher.anzahl,
        breite: antwort.klett.breite ?? bisher.breite,
      };
      aenderung.klett = klett;
      zeilen.push(`Klettverschluss → ${klett.art}, ${klett.anzahl} Streifen, ${klett.breite}`);
    }
    stellen.push('klett');
  }

  if (antwort.boden) {
    // (leather only for the Rahmen; and that only as it can be made)
    const neu = Object.fromEntries(
      Object.entries(antwort.boden).flatMap(([schicht, name]) => {
        if (!name) return [];
        if (schicht === 'rahmen') return [[schicht, rahmenFuer(name)]];
        return istLederrahmen(name) ? [] : [[schicht, name]];
      })
    ) as Partial<Bodenfarben>;
    const boden = { ...basis.boden, ...neu };
    if (Object.keys(neu).length) {
      Object.assign(aenderung, { boden, bodenSelbst: true });
      const namen = [...new Set(Object.values(neu))].map((name) => rahmenName(name));
      zeilen.push(`Boden → ${namen.join(', ')}`);
      stellen.push('boden');
    }
  }

  if (antwort.sohle === TECHNIKER) {
    Object.assign(aenderung, { sohle: TECHNIKER, sohlenfarbe: '' });
    zeilen.push('Laufsohle → Techniker entscheidet');
    stellen.push('laufsohle');
  } else {
    const gewaehlt = sohlen?.find(({ item }) => String(item.id) === (antwort.sohle ?? entwurf.sohle));
    const farben: string[] = gewaehlt?.item.colors ?? [];
    const farbe =
      antwort.sohlenfarbe && farben.includes(antwort.sohlenfarbe)
        ? antwort.sohlenfarbe
        : farben.includes(entwurf.sohlenfarbe)
          ? entwurf.sohlenfarbe
          : (farben[0] ?? '');
    if (gewaehlt && (antwort.sohle || (antwort.sohlenfarbe && farbe !== entwurf.sohlenfarbe))) {
      Object.assign(aenderung, { sohle: String(gewaehlt.item.id), sohlenfarbe: farbe });
      zeilen.push(`Laufsohle → ${gewaehlt.item.name}${farbe ? `, ${sohlenfarbe(farbe)}` : ''}`);
      stellen.push('laufsohle');
    }
  }

  if (!zeilen.length) return null;
  return { aenderung, zeilen, stelle: stellen[0] ?? 'ganz' };
}

/** „Lasche oben“ → „Lasche“: the side words a shoe's parts come in pairs with */
const SEITE = /^(.+?)\s+(oben|unten|vorne|vorn|hinten|innen|außen|aussen)$/i;

/** Names in a row as the leather step writes them: three, else two „und N weitere“ */
const reihe = (namen: string[]) =>
  namen.length <= 3 ? namen.join(', ') : `${namen.slice(0, 2).join(', ')} und ${namen.length - 2} weitere`;

/**
 * The parts by name, in the shoe's order: an area of `bereiche` that is wholly there by its name, the parts of one
 * word („Lasche oben“, „Lasche unten“) as that word once all of them are there, else each by its label.
 */
function namenVon(ids: string[], modell: Modell, bereiche: Ledergruppe[] = []) {
  const dabei = new Set(ids);
  const wort = (label: string) => SEITE.exec(label.trim())?.[1]?.toLowerCase();
  const namen: string[] = [];
  for (const { id, label } of modell.teile) {
    if (!dabei.has(id)) continue;
    const bereich = bereiche.find(({ teile }) => teile.some((teil) => teil.id === id));
    const stamm = SEITE.exec(label.trim())?.[1];
    const paar = stamm ? modell.teile.filter((teil) => wort(teil.label) === stamm.toLowerCase()) : [];
    const name = bereich ? bereich.name : stamm && paar.length > 1 && paar.every((teil) => dabei.has(teil.id)) ? stamm : label;
    if (!namen.includes(name)) namen.push(name);
  }
  return namen;
}

/**
 * The parts a line of the assistant names, as the customer knows them from the leather step: „Hauptfarbe“ for a
 * whole colour area, „Ganzer Schuh außer Klettriemen“ when only one or two parts stay, else the parts by name.
 * `bereiche`: the colour areas of the draft before the change.
 */
export function teileText(ids: string[], modell: Modell, bereiche: Ledergruppe[]) {
  const dabei = new Set(ids);
  if (modell.teile.every(({ id }) => dabei.has(id))) return 'Ganzer Schuh';
  // (an area of three parts or more has a name of its own; a smaller one is named by its parts anyway)
  const ganz = bereiche.filter(({ teile }) => teile.length >= 3 && teile.every(({ id }) => dabei.has(id)));
  const namen = namenVon(ids, modell, ganz);
  const ohne = modell.teile.filter(({ id }) => !dabei.has(id)).map(({ id }) => id);
  if (namen.length > 1 && ohne.length <= 2 && ids.length >= 3) return `Ganzer Schuh außer ${namenVon(ohne, modell).join(' und ')}`;
  return reihe(namen);
}

/* ——— Without the AI: laces, and the truth about what was set ——— */

export type KiSprache = 'de' | 'en' | 'bn' | 'tr';

/** Lower case, one way of writing, spaces around: words are found by their start */
const klein = (text: string) => ` ${text.normalize('NFC').toLowerCase().replace(/[.,!?;:…।"“”„()]+/g, ' ')} `;

/**
 * A word of `woerter` in the text: Latin words by their start (endings up to three letters: „blaue“, „laces“; words
 * of three letters or less only whole), Bengali anywhere (its endings are written on: „ফিতাটা“).
 */
function hat(text: string, woerter: string[]) {
  return woerter.some((wort) => {
    if (/[\u0980-\u09FF]/.test(wort)) return text.includes(wort);
    const ende = wort.length >= 4 ? '\\p{L}{0,3}' : '';
    return new RegExp(`(^|[^\\p{L}])${wort.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${ende}(?=$|[^\\p{L}])`, 'u').test(text);
  });
}

/** Letters apart (Levenshtein): „yealoo“ is „yellow“ */
function abstand(a: string, b: string) {
  const zeile = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let links = i;
    let diagonal = i - 1;
    for (let j = 1; j <= b.length; j++) {
      const oben = zeile[j];
      const neu = Math.min(oben + 1, links + 1, diagonal + (a[i - 1] === b[j - 1] ? 0 : 1));
      diagonal = oben;
      zeile[j] = neu;
      links = neu;
    }
    zeile[0] = i;
  }
  return zeile[b.length];
}

/** A word of `woerter` in the text, also misspelt (two letters off from six letters on, one from four): Latin only */
function hatUngefaehr(text: string, woerter: string[]) {
  if (hat(text, woerter)) return true;
  const eigene = text.match(/\p{L}{4,}/gu) ?? [];
  return woerter.some(
    (wort) => wort.length >= 4 && !/[\u0980-\u09FF]/.test(wort) && eigene.some((eigen) => abstand(eigen, wort) <= (wort.length >= 6 ? 2 : 1))
  );
}

/** The language of the customer's words, for answers the page writes itself */
export function spracheVon(text: string): KiSprache {
  if (/[\u0980-\u09FF]/.test(text)) return 'bn';
  const t = klein(text);
  if (/[ğış]/.test(t) || hat(t, ['bağcık', 'bagcik', 'lütfen', 'istiyorum', 'yap', 've', 'bir'])) return 'tr';
  const en = ['the', 'and', 'is', 'make', 'it', 'please', 'want', 'need', 'my', 'color', 'colour', 'lace', 'shoe', 'leather', 'to', 'of', 'black', 'white', 'blue', 'brown', 'grey', 'gray', 'red', 'yellow', 'green', 'i']
    .filter((wort) => hat(t, [wort])).length;
  const de = ['der', 'die', 'das', 'und', 'ist', 'bitte', 'ich', 'mach', 'schnürsenkel', 'senkel', 'schuh', 'leder', 'schwarz', 'weiß', 'blau', 'braun', 'grau', 'gelb', 'rot', 'grün', 'möchte', 'ein', 'eine']
    .filter((wort) => hat(t, [wort])).length;
  return en > de ? 'en' : 'de';
}

/** The language when it is sure (a script of its own, or words of only one of German and English): the server must answer in it */
export function spracheSicher(text: string): KiSprache | null {
  const sprache = spracheVon(text);
  if (sprache === 'bn' || sprache === 'tr') return sprache;
  const t = klein(text);
  const de = hat(t, ['der', 'die', 'das', 'und', 'ist', 'bitte', 'ich', 'mach', 'schnürsenkel', 'senkel', 'schuh', 'leder', 'möchte', 'eine', 'nicht']);
  const en = hat(t, ['the', 'and', 'is', 'make', 'please', 'want', 'need', 'my', 'color', 'colour', 'lace', 'laces', 'shoe', 'leather', 'with', 'i']);
  return en && !de ? 'en' : de && !en ? 'de' : null;
}

const SENKEL_WOERTER = ['senkel', 'schnürsenkel', 'schnuersenkel', 'schnürband', 'schnürbänder', 'lace', 'lays', 'layes', 'lases', 'shoelace', 'shoe lace', 'bağcık', 'bagcik', 'ফিতা', 'ফিতে', 'লেস'];
/** Words of anything else on the shoe: such a wish goes to the AI, also when it names the laces too */
const ANDERES = [
  'sohle', 'sole', 'ferse', 'heel', 'vorne', 'vorn', 'toe', 'spitze', 'seite', 'side', 'futter', 'lining', 'inside',
  'innen', 'naht', 'nähte', 'stitch', 'klett', 'velcro', 'strap', 'riemen', 'design', 'ganz', 'whole', 'alles',
  'everything', 'rest', 'lasche', 'tongue', 'সোল', 'গোড়ালি', 'ভেতর', 'সেলাই', 'পুরো',
];
/** Leather words: laces are no leather – „croc laces“ gets an honest no, never a changed shoe */
const LEDERWOERTER = [
  'leder', 'leather', 'python', 'snake', 'schlange', 'kroko', 'croc', 'crocodile', 'krokodil', 'nappa', 'suede',
  'wildleder', 'nubuk', 'velour', 'glitter', 'চামড়া', 'লেদার', 'ক্রোকো', 'স্নেক',
];
/** The lace colours by the words customers use; the name in each language for the page's own answers */
const SENKEL_FARBEN: { id: string; woerter: string[]; name: Record<KiSprache, string> }[] = [
  { id: 'weiss', woerter: ['weiß', 'weiss', 'white', 'সাদা', 'beyaz'], name: { de: 'Weiß', en: 'white', bn: 'সাদা', tr: 'beyaz' } },
  { id: 'hellgrau', woerter: ['grau', 'hellgrau', 'grey', 'gray', 'ধূসর', 'gri'], name: { de: 'Hellgrau', en: 'light grey', bn: 'হালকা ধূসর', tr: 'açık gri' } },
  { id: 'dunkelbraun', woerter: ['braun', 'dunkelbraun', 'brown', 'বাদামি', 'বাদামী', 'kahverengi'], name: { de: 'Dunkelbraun', en: 'dark brown', bn: 'গাঢ় বাদামি', tr: 'koyu kahverengi' } },
  { id: 'schwarz', woerter: ['schwarz', 'black', 'কালো', 'siyah'], name: { de: 'Schwarz', en: 'black', bn: 'কালো', tr: 'siyah' } },
];
/** Colours there are no laces in: an honest no instead of a wrong change */
const ANDERE_FARBEN = [
  'blau', 'blue', 'navy', 'নীল', 'mavi', 'gelb', 'yellow', 'হলুদ', 'sarı', 'rot', 'red', 'লাল', 'kırmızı', 'grün', 'green',
  'সবুজ', 'yeşil', 'pink', 'rosa', 'গোলাপি', 'pembe', 'orange', 'কমলা', 'turuncu', 'lila', 'violett', 'purple', 'বেগুনি',
  'mor', 'beige', 'bej', 'gold', 'golden', 'সোনালি', 'altın', 'silber', 'silver', 'রুপালি', 'gümüş', 'türkis', 'turquoise',
  'bunt', 'colorful', 'colourful', 'রঙিন', 'creme', 'cream', 'cognac',
];

const SENKEL_TEXTE: Record<KiSprache, { welche: string; oder: string; gesetzt: string; schon: string; gibtsNicht: string; keine: string; leder: string; chip: string }> = {
  de: {
    welche: 'Welche dunklen Schnürsenkel möchtest du: {}?',
    oder: ' oder ',
    gesetzt: 'Erledigt – die Schnürsenkel sind jetzt {}.',
    schon: 'Die Schnürsenkel sind schon {}.',
    gibtsNicht: 'Schnürsenkel in dieser Farbe gibt es leider nicht. Wählbar sind: {}.',
    keine: 'Dieser Schuh hat keine Schnürsenkel.',
    leder: 'Schnürsenkel gibt es nicht aus Leder wie Kroko oder Python – nur in diesen Farben: {}.',
    chip: 'Schnürsenkel {}',
  },
  en: {
    welche: 'Which dark laces would you like: {}?',
    oder: ' or ',
    gesetzt: 'Done – your laces are {} now.',
    schon: 'Your laces are {} already.',
    gibtsNicht: 'Laces in that colour are not available, sorry. You can choose: {}.',
    keine: 'This shoe has no laces.',
    leder: 'Laces do not come in leather like croc or snake – only in these colours: {}.',
    chip: '{} laces',
  },
  bn: {
    welche: 'কোন গাঢ় ফিতা চাও: {}?',
    oder: ' নাকি ',
    gesetzt: 'হয়ে গেছে – ফিতা এখন {}।',
    schon: 'ফিতা আগে থেকেই {}।',
    gibtsNicht: 'এই রঙের ফিতা নেই। পাওয়া যায়: {}।',
    keine: 'এই জুতায় ফিতা নেই।',
    leder: 'ফিতা ক্রোকো বা স্নেকের মতো লেদারে হয় না – শুধু এই রংগুলোতে: {}।',
    chip: '{} ফিতা',
  },
  tr: {
    welche: 'Hangi koyu bağcığı istersin: {}?',
    oder: ' ya da ',
    gesetzt: 'Tamam – bağcıklar artık {}.',
    schon: 'Bağcıklar zaten {}.',
    gibtsNicht: 'Bu renkte bağcık maalesef yok. Seçebileceğin renkler: {}.',
    keine: 'Bu ayakkabının bağcığı yok.',
    leder: 'Bağcıklar kroko veya yılan derisi gibi deriden olmaz – sadece şu renklerde: {}.',
    chip: '{} bağcık',
  },
};

/**
 * A wish only about the laces („blue laces“, „ফিতা কালো করো“) is done by the page: no AI, no cost, and never a
 * wrong change. null: not such a wish (it names other parts, no colour or several, or it is a question).
 */
export function senkelWunsch(wunsch: string, lage: KiLage, verlauf: { role: 'kunde' | 'ki'; text: string }[] = []) {
  const t = klein(wunsch);
  if (/[?¿]\s*$/.test(wunsch.trim()) || hat(t, ANDERES)) return null;
  // (a short answer right after a lace wish – „dark“, „black then“ – is about the laces too)
  const zuvor = [...verlauf].reverse().find(({ role }) => role === 'kunde')?.text ?? '';
  const antwortZuvor = verlauf[verlauf.length - 1]?.role === 'ki' ? verlauf[verlauf.length - 1].text : '';
  const nachfrage =
    wunsch.trim().split(/\s+/).length <= 3 &&
    (hat(klein(zuvor), SENKEL_WOERTER) || hat(klein(antwortZuvor), [...SENKEL_WOERTER, 'laces', 'schnürsenkel']));
  if (!hat(t, SENKEL_WOERTER) && !nachfrage) return null;
  const sprache = spracheSicher(wunsch) ?? spracheVon(zuvor || wunsch);
  const texte = SENKEL_TEXTE[sprache];
  if (!lage.modell.varianten[0]?.senkel) return { text: texte.keine, senkel: null, vorschlaege: [] };
  const alle = SENKEL_FARBEN.map(({ name }) => name[sprache]).join(', ');
  if (hat(t, LEDERWOERTER)) {
    const chips = SENKEL_FARBEN.filter(({ id }) => id !== lage.entwurf.senkel)
      .slice(0, 3)
      .map(({ name }) => texte.chip.replace('{}', name[sprache]));
    return { text: texte.leder.replace('{}', alle), senkel: null, vorschlaege: chips };
  }
  const genau = SENKEL_FARBEN.filter(({ woerter }) => hat(t, woerter));
  const gefunden = genau.length ? genau : SENKEL_FARBEN.filter(({ woerter }) => hatUngefaehr(t, woerter));
  const anderes = gefunden.length ? hat(t, ANDERE_FARBEN) : hatUngefaehr(t, ANDERE_FARBEN);
  const chips = SENKEL_FARBEN.filter(({ id }) => id !== lage.entwurf.senkel)
    .slice(0, 3)
    .map(({ name }) => texte.chip.replace('{}', name[sprache]));
  // („dark“: two lace colours are dark – the customer picks)
  if (!gefunden.length && !anderes && hat(t, ['dark', 'dunkel', 'dunkle', 'গাঢ়', 'koyu'])) {
    const dunkel = SENKEL_FARBEN.filter(({ id }) => id === 'dunkelbraun' || id === 'schwarz');
    return {
      text: texte.welche.replace('{}', dunkel.map(({ name }) => name[sprache]).join(texte.oder)),
      senkel: null,
      vorschlaege: dunkel.map(({ name }) => texte.chip.replace('{}', name[sprache])),
    };
  }
  if (!gefunden.length && !anderes && nachfrage && !hat(t, SENKEL_WOERTER)) return null;
  if (gefunden.length === 1 && !anderes) {
    const [farbe] = gefunden;
    const name = farbe.name[sprache];
    if (lage.entwurf.senkel === farbe.id) return { text: texte.schon.replace('{}', name), senkel: null, vorschlaege: chips };
    return { text: texte.gesetzt.replace('{}', name), senkel: farbe.id, vorschlaege: [] };
  }
  if (!gefunden.length && anderes) {
    return { text: texte.gibtsNicht.replace('{}', alle), senkel: null, vorschlaege: chips };
  }
  return null;
}

const NICHT_GESETZT: Record<KiSprache, string> = {
  de: 'Das konnte ich so leider nicht einstellen. Sag es mir gern etwas anders – oder wähle es in den Schritten selbst.',
  en: 'I could not set that on the shoe, sorry. Try saying it a little differently – or pick it in the steps yourself.',
  bn: 'এটা জুতায় বসাতে পারিনি। একটু অন্যভাবে বলে দেখো – অথবা ধাপগুলো থেকে নিজে বেছে নাও।',
  tr: 'Bunu ayakkabıya uygulayamadım. Biraz farklı söyler misin – ya da adımlardan kendin seç.',
};

const SCHON_SO: Record<KiSprache, string> = {
  de: 'Das ist schon so am Schuh – schau ihn dir an.',
  en: 'Your shoe has that already – have a look.',
  bn: 'জুতায় এটা আগে থেকেই আছে – একবার দেখে নাও।',
  tr: 'Ayakkabında bu zaten var – bir bak.',
};

/**
 * The words the customer reads: never a change that was not made. Nothing changed although a change was asked →
 * what the AI says is not possible, else an honest sentence; a change made, and a part of the wish not possible →
 * the answer and that part. The lines under the answer always show what was really set.
 */
export function ehrlicherText(antwort: KiAntwort, wunsch: string, zeilen: string[], anderes: boolean) {
  const sprache = (['de', 'en', 'bn', 'tr'] as const).find((code) => code === antwort.sprache) ?? spracheVon(wunsch);
  const gemacht = zeilen.length > 0;
  const fehlt = antwort.fehlt?.trim();
  // (the AI named the parts, and they wear that already: no failure, the shoe is as wished)
  if (!gemacht && !anderes && !fehlt && antwort.teile.length) return SCHON_SO[sprache];
  if (!gemacht && !anderes && (antwort.aendert || fehlt)) return fehlt || NICHT_GESETZT[sprache];
  // (a sentence that names laces, sole, lining or stitches when no line says that changed is not shown)
  const behauptet = BEHAUPTUNGEN.filter(({ zeile }) => !zeilen.some((eintrag) => eintrag.startsWith(zeile)));
  const saetze = antwort.antwort.trim().split(/(?<=[.!?।])\s+/);
  const wahr = saetze.filter((satz) => !behauptet.some(({ woerter }) => hat(klein(satz), woerter))).join(' ');
  const text = wahr || (gemacht ? ERLEDIGT[sprache] : '');
  if (fehlt && gemacht) return `${text} ${fehlt}`.trim();
  return text || null;
}

/** What an answer may claim only when a line under it shows it */
const BEHAUPTUNGEN: { zeile: string; woerter: string[] }[] = [
  { zeile: 'Schnürsenkel', woerter: [...SENKEL_WOERTER, 'laces', 'schnürsenkeln'] },
  { zeile: 'Innenfutter', woerter: ['futter', 'lining', 'inside', 'innen', 'astar', 'ভেতর'] },
  { zeile: 'Nähte', woerter: ['naht', 'nähte', 'stitch', 'stitching', 'dikiş', 'সেলাই'] },
  { zeile: 'Laufsohle', woerter: ['laufsohle', 'outsole', 'profil', 'tread'] },
];

const ERLEDIGT: Record<KiSprache, string> = {
  de: 'Erledigt – schau dir den Schuh an.',
  en: 'Done – have a look at the shoe.',
  bn: 'হয়ে গেছে – জুতাটা দেখো।',
  tr: 'Tamam – ayakkabıya bir bak.',
};
