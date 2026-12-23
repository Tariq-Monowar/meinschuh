import { useCallback, useEffect, useState } from 'react';
import { getThreeDCollection } from '@/lib/api';
import { betriebDerSitzung, hatZugang, kundenZugang } from '@/lib/zugang';
import { ausSammlung, type Modell, type SammlungSchuh } from './modelle';

/**
 * The partner's shoes, all from the catalogue, in one request. Fast for the customer:
 * - the request starts as this file is loaded, before the page is even on screen;
 * - the collection of the last visit (localStorage, per login) shows at once while the new one comes;
 * - the server answers 304 when nothing changed, and the answer stays in memory for page changes.
 */
const SPEICHER = 'kundenkonfigurator-kollektion-v1';
/** Within this time a page change uses the answer in memory, without asking the server again (ms) */
const FRISCH_MS = 60_000;
/** A failed request is tried again after these pauses (ms): a short gap in the shop's Wi-Fi is no error */
const NOCHMAL_MS = [800, 2500];

let geladen: { promise: Promise<Modell[]>; seit: number } | null = null;
let zuletzt: Modell[] | null = null;
/** The first page is drawn: from then on a page starts with the collection in memory (no mismatch with the server's HTML) */
let hydriert = false;

const warten = (ms: number) => new Promise((fertig) => window.setTimeout(fertig, ms));

async function holen(): Promise<SammlungSchuh[]> {
  const schuhe: SammlungSchuh[] = [];
  let cursor: string | null = null;
  // (one page today; the limit keeps a wrong cursor from looping)
  for (let seite = 0; seite < 5; seite++) {
    const { data, pagination } = await getThreeDCollection(cursor);
    if (Array.isArray(data)) schuhe.push(...data);
    if (!pagination?.hasMore || !pagination.nextCursor) break;
    cursor = pagination.nextCursor;
  }
  return schuhe;
}

async function laden(): Promise<Modell[]> {
  // (no access: asking again would not help, the page says what to do)
  await kundenZugang();
  let schuhe: SammlungSchuh[] | null = null;
  for (let versuch = 0; !schuhe; versuch++) {
    try {
      schuhe = await holen();
    } catch (error) {
      if (versuch >= NOCHMAL_MS.length) throw error;
      await warten(NOCHMAL_MS[versuch]);
    }
  }
  try {
    localStorage.setItem(SPEICHER, JSON.stringify({ wer: betriebDerSitzung(), schuhe }));
  } catch {
    // (storage full or off: the next visit loads as the first one)
  }
  return schuhe.map(ausSammlung);
}

function anfragen(neu = false) {
  if (neu || !geladen || Date.now() - geladen.seit > FRISCH_MS) {
    const promise = laden();
    geladen = { promise, seit: Date.now() };
    promise.then(
      (modelle) => void (zuletzt = modelle),
      () => void (geladen = null)
    );
  }
  return geladen.promise;
}

/** The collection of the last visit with this login; null where there is none */
function gespeichert(): Modell[] | null {
  try {
    const roh = localStorage.getItem(SPEICHER);
    if (!roh) return null;
    const { wer: von, schuhe } = JSON.parse(roh) as { wer: string; schuhe: SammlungSchuh[] };
    return von && von === betriebDerSitzung() && Array.isArray(schuhe) ? schuhe.map(ausSammlung) : null;
  } catch {
    return null;
  }
}

// (as early as can be: the answer is often there before React has drawn the page)
if (typeof window !== 'undefined' && hatZugang()) void anfragen().catch(() => undefined);

interface Kollektion {
  modelle: Modell[];
  /** The server answered; before that `modelle` may be those of the last visit, or none */
  fertig: boolean;
  /** The server could not be reached, also after trying again */
  fehler: boolean;
}

export function useKollektion() {
  const [stand, setStand] = useState<Kollektion>(() => ({
    modelle: (hydriert && zuletzt) || [],
    fertig: false,
    fehler: false,
  }));
  const [runde, setRunde] = useState(0);

  useEffect(() => {
    hydriert = true;
    let weg = false;
    const sofort = zuletzt ?? gespeichert();
    if (sofort) setStand((vorher) => (vorher.modelle.length ? vorher : { ...vorher, modelle: sofort }));
    anfragen(runde > 0).then(
      (modelle) => !weg && setStand({ modelle, fertig: true, fehler: false }),
      () => !weg && setStand((vorher) => ({ ...vorher, fertig: true, fehler: true }))
    );
    return () => {
      weg = true;
    };
  }, [runde]);

  const nochmal = useCallback(() => {
    setStand((vorher) => ({ ...vorher, fertig: false, fehler: false }));
    setRunde((nr) => nr + 1);
  }, []);

  return { ...stand, nochmal };
}

/** One shoe by its page address; undefined while the collection is loading (or cannot be), null where there is none. */
export function useModell(id: string): Modell | null | undefined {
  const { modelle, fertig, fehler } = useKollektion();
  return modelle.find((modell) => modell.id === id) ?? (fertig && !fehler ? null : undefined);
}
