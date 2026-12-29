import { useEffect, useState } from 'react';
import { searchThreeDCollection } from '@/lib/api';
import type { Modell } from './modelle';

/** Shoe → the design that fits the words (null: the shoe itself fits); best first */
type Treffer = Map<string, string | null>;

/** From this many letters on it is searched */
const AB = 2;
/** The customer goes on typing: only asked after this pause (ms) */
const PAUSE_MS = 140;
/** The answers of this visit: deleting a letter, or coming back from a shoe, shows the list at once */
const antworten = new Map<string, Treffer>();

const einfach = (text: string) =>
  text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/** The server cannot be reached: at least names, kinds and designs are searched here */
function hier(wort: string, modelle: Modell[]): Treffer {
  const worte = einfach(wort).split(/\s+/);
  return new Map(
    modelle.flatMap<[string, string | null]>(({ id, name, kategorie, geschlecht, varianten }) => {
      const schuh = einfach([name, kategorie, ...geschlecht].join(' '));
      if (worte.every((eins) => schuh.includes(eins))) return [[id, null]];
      const look = varianten.find((variante) => variante.bild && worte.every((eins) => `${schuh} ${einfach(variante.name)}`.includes(eins)));
      return look ? [[id, look.id]] : [];
    })
  );
}

/**
 * What the search field finds. `treffer` null: nothing is searched. While the server looks for a longer word, the
 * list before it stays: it never jumps to empty and back.
 */
export function useSuche(eingabe: string, modelle: Modell[]) {
  const wort = eingabe.trim().replace(/\s+/g, ' ').toLowerCase();
  const los = wort.length >= AB;
  const [stand, setStand] = useState<{ wort: string; treffer: Treffer } | null>(null);

  useEffect(() => {
    if (!los || antworten.has(wort)) return;
    const ende = new AbortController();
    const uhr = window.setTimeout(async () => {
      try {
        const { data } = await searchThreeDCollection(wort, ende.signal);
        const treffer: Treffer = new Map((data as { id: string; design_id: string | null }[]).map((einer) => [einer.id, einer.design_id]));
        antworten.set(wort, treffer);
        if (!ende.signal.aborted) setStand({ wort, treffer });
      } catch {
        // (also „Schuhe“ alone: nothing in it to look for)
        if (!ende.signal.aborted) setStand({ wort, treffer: hier(wort, modelle) });
      }
    }, PAUSE_MS);
    return () => {
      window.clearTimeout(uhr);
      ende.abort();
    };
  }, [wort, los, modelle]);

  const da = los ? (antworten.get(wort) ?? stand?.treffer ?? null) : null;
  return { treffer: da, sucht: los && !antworten.has(wort) && stand?.wort !== wort };
}
