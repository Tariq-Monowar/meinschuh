import { sohlenschichten } from './aussehen';
import { useEffect, useState } from 'react';
import { ApiFehler, getMyDesigns, sendDesign, type GesendeterEntwurf } from '@/lib/api';
import type { CardColor } from '@/lib/farbkarte';
import type { Laufsohle } from '@/lib/sohlen';
import { betriebDerSitzung, kundenZugang } from '@/lib/zugang';
import { TECHNIKER, type Entwurf, type Stand } from './entwurf';
import { futterWahl } from './futter';
import { gewaehlteSohle } from './laufsohlen';
import type { Modell } from './modelle';

/**
 * The designs this browser sent to the technician. The server has them for the partner; what is needed to open one
 * here again stays in this browser, and nobody else has its id. (A tablet in the shop is used by many: the start page
 * shows the shoe, never a name.)
 */
export interface MeinEntwurf {
  id: string;
  code: string;
  /** The partner it was sent to */
  betrieb: string;
  modell: { id: string; name: string };
  jetzt: Entwurf;
  name: string;
  wunsch: string;
  /** ISO */
  am: string;
}

const SPEICHER = 'kunde_entwuerfe';
const HOECHSTENS = 20;

function alle(): MeinEntwurf[] {
  try {
    const liste = JSON.parse(localStorage.getItem(SPEICHER) ?? '[]');
    return Array.isArray(liste) ? liste : [];
  } catch {
    return [];
  }
}

function speichern(liste: MeinEntwurf[]) {
  try {
    localStorage.setItem(SPEICHER, JSON.stringify(liste.slice(0, HOECHSTENS)));
  } catch {
    // (storage full or off: the design is sent all the same)
  }
}

export const meinEntwurf = (id: string | null) =>
  (id && alle().find((einer) => einer.id === id && einer.betrieb === betriebDerSitzung())) || null;

/** Not shown here any more; the technician keeps it */
export const vergessen = (id: string) => speichern(alle().filter((einer) => einer.id !== id));

/** (crypto.randomUUID is missing on pages without https) */
export function neueId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

/** „data:image/webp;base64,…“ as a file */
function alsDatei(bild: string | null): Blob | null {
  const [, art, daten] = bild?.match(/^data:(image\/\w+);base64,(.+)$/) ?? [];
  return daten ? new Blob([Uint8Array.from(atob(daten), (zeichen) => zeichen.charCodeAt(0))], { type: art }) : null;
}

/** What the partner's configurator needs of a design (guid.txt of v3/customer-design, create) */
function fuerTechniker(modell: Modell, entwurf: Entwurf, futterfarben: CardColor[] | null, sohlen: Laufsohle[] | null) {
  const { leder, teile, senkel, klett, naht, futter, boden, sohle, sohlenfarbe } = entwurf;
  const gewaehlt = futterWahl(modell, entwurf, futterfarben) ?? futter;
  const tritt = gewaehlteSohle(entwurf, sohlen);
  const { zwischensohle: schichten } = sohlenschichten(entwurf);
  return {
    leder,
    teile,
    namen: Object.fromEntries(modell.teile.map(({ id, label }) => [id, label])),
    senkel: modell.varianten[0].senkel ? senkel : null,
    klett:
      !modell.klett || (klett !== TECHNIKER && klett.wieImBild)
        ? null
        : klett === TECHNIKER
          ? TECHNIKER
          : { art: klett.art, anzahl: klett.anzahl, breite: klett.breite },
    naht,
    futter:
      futter === TECHNIKER || !gewaehlt || typeof gewaehlt === 'string'
        ? futter
        : { type: gewaehlt.type, name: gewaehlt.name, hex: gewaehlt.hex },
    boden,
    // (the lower layers of a design's Zwischensohle, which `boden` has no name for)
    schichten: schichten.length > 1 ? schichten.map(({ color, mm }) => ({ farbe: color, mm })) : null,
    sohle: !sohle || sohle === TECHNIKER ? sohle : { id: sohle, name: tritt?.item.name ?? '', farbe: sohlenfarbe },
  };
}

/**
 * Sends the design. One that was sent before is changed at the technician's; is it ordered or deleted there by now, it
 * goes out as a new one. `neu`: the id of a new design, the same for every try, so that none is stored twice.
 */
export async function absenden({
  modell,
  stand,
  bild,
  futterfarben,
  sohlen,
  neu,
}: {
  modell: Modell;
  stand: Stand;
  bild: string | null;
  futterfarben: CardColor[] | null;
  sohlen: Laufsohle[] | null;
  neu: string;
}): Promise<{ code: string; geaendert: boolean }> {
  const { jetzt, name, wunsch, gesendet } = stand;
  const sende = (id: string, aendern: boolean) =>
    sendDesign(
      {
        id,
        shoe_id: modell.id,
        customer_name: name.trim(),
        wish: wunsch.trim(),
        design: JSON.stringify(fuerTechniker(modell, jetzt, futterfarben, sohlen)),
        image: alsDatei(bild),
      },
      aendern
    );

  let antwort: { id: string; code: string } | null = null;
  if (gesendet) {
    antwort = await sende(gesendet, true).catch((fehler: unknown) => {
      if (fehler instanceof ApiFehler && fehler.response.status === 404) return null;
      throw fehler;
    });
  }
  const geaendert = antwort !== null;
  antwort ??= await sende(neu, false);
  const { id, code } = antwort;
  speichern([
    {
      id,
      code,
      betrieb: betriebDerSitzung(),
      modell: { id: modell.id, name: modell.name },
      jetzt,
      name,
      wunsch,
      am: new Date().toISOString(),
    },
    ...alle().filter((einer) => einer.id !== id),
  ]);
  return { code, geaendert };
}

export type GezeigterEntwurf = MeinEntwurf & { bild: string | null };

/**
 * The sent designs the customer can still change, newest first. Left out: those the technician deleted, and those ordered
 * by now – the shoe is being made, there is nothing left to do here (and no second one goes out by mistake).
 */
export function useMeineEntwuerfe() {
  const [liste, setListe] = useState<GezeigterEntwurf[]>([]);

  useEffect(() => {
    let weg = false;
    const laden = async () => {
      // (on a first or renewed visit the login is still on its way: only then is it known whose designs to show)
      await kundenZugang();
      const eigene = alle().filter(({ betrieb }) => betrieb === betriebDerSitzung());
      if (!eigene.length) return;
      const daten: GesendeterEntwurf[] = await getMyDesigns(eigene.map(({ id }) => id));
      if (!weg) {
        setListe(
          eigene.flatMap((einer) => {
            const stand = daten.find(({ id }) => id === einer.id);
            return stand && !stand.ordered_at ? [{ ...einer, am: stand.sent_at, bild: stand.image }] : [];
          })
        );
      }
    };
    // (no answer: better none than one that may be gone)
    laden().catch(() => undefined);
    return () => {
      weg = true;
    };
  }, []);

  const entfernen = (id: string) => {
    vergessen(id);
    setListe((jetzt) => jetzt.filter((einer) => einer.id !== id));
  };
  return { liste, entfernen };
}
