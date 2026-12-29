import { sohlenschichten } from './aussehen';
import { ApiFehler, openDesign, sendDesign } from '@/lib/api';
import type { CardColor } from '@/lib/farbkarte';
import type { Laufsohle } from '@/lib/sohlen';
import { KLETT, neuerEntwurf, TECHNIKER, type Entwurf, type Stand, type Vorlage } from './entwurf';
import { futterWahl } from './futter';
import { gewaehlteSohle } from './laufsohlen';
import type { Modell } from './modelle';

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

/** The stored design; the oldest ones are without `entwurf` */
type Gesendet = Omit<ReturnType<typeof fuerTechniker>, 'klett' | 'sohle' | 'entwurf'> & {
  klett: null | typeof TECHNIKER | { art: string; anzahl: string; breite: string };
  sohle: null | typeof TECHNIKER | { id: string; name: string; farbe: string };
  entwurf?: Entwurf;
};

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
    // (for this page: the partner's link opens the design exactly as it was)
    entwurf,
  };
}

/**
 * A sent design, opened again with the link from the partner. Nothing of a design stays in this browser: a tablet in
 * the shop is used by many. null: the partner deleted it, or the shoe is ordered by now.
 */
export async function geteilterEntwurf(modell: Modell, id: string): Promise<Vorlage | null> {
  const daten = await openDesign(id).catch((fehler: unknown) => {
    if (fehler instanceof ApiFehler && fehler.response.status === 404) return null;
    throw fehler;
  });
  if (!daten) return null;
  const { entwurf, leder, teile, senkel, klett, naht, futter, boden, sohle } = daten.design as Gesendet;
  return {
    // (sent before 29.12.2026: put together from what the technician got)
    jetzt: entwurf ?? {
      ...neuerEntwurf(modell),
      leder,
      teile,
      variante: null,
      senkel,
      klett: klett === null ? KLETT : klett === TECHNIKER ? TECHNIKER : { wieImBild: false, ...klett },
      naht,
      futter,
      boden,
      bodenSelbst: true,
      sohle: sohle && sohle !== TECHNIKER ? sohle.id : sohle,
      sohlenfarbe: sohle && sohle !== TECHNIKER ? sohle.farbe : '',
    },
    name: daten.customer_name,
    wunsch: daten.wish ?? '',
    gesendet: daten.id,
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
  return { code: antwort.code, geaendert };
}
