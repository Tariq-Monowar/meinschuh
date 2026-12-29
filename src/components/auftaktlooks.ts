import type { Modell, Variante } from './modelle';

/**
 * The look a shoe opens with in the collection, chosen by eye so that neighbours differ: as delivered nearly every
 * shoe is black, and the page would be a wall of black shoes. A shoe that is not listed here, or whose look has been
 * renamed, opens as delivered. (Two names: the catalogue has two shoes called so.)
 */
const ZUERST: Record<string, string[]> = {
  Amalfi: ['Marrone, Testa di Moro & Avorio'],
  Aqua: ['Blu, Avorio & Bordeaux'],
  Asti: ['Bianco & Blu Notte'],
  Bergamo: ['Cognac, Blu Notte & Bianco'],
  'Classic Sneaker': ['Bianco, Bordeaux & Oro'],
  Cochem: ['Petra, Bianco & Bordeaux'],
  Como: ['Blu Notte & Cognac'],
  Cortina: ['Teca Bianco, Mesh Braun & Cognac'],
  Garmisch: ['Bordeaux, Petra & Testa di Moro'],
  Hamar: ['Belize, Bianco & Grigio'],
  Lübeck: ['Rosa & Bordeaux'],
  Lucca: ['Nappa Blu & Bianco'],
  Lugano: ['Grigio Fumo, Cognac & Avorio'],
  Lund: ['Blu Corallo, Avorio & Bianco'],
  Meersburg: ['Petra, Nero & Bianco'],
  Milano: ['Bianco, Nero & Rosso'],
  'New Shoe': ['Marrone, Belize & Avorio'],
  Palermo: ['Bordeaux & Kroko'],
  Ravenna: ['Cognac, Avorio & Gomma'],
  Sibiu: ['Blu Notte & Cognac', 'Petra & Testa di Moro'],
  Torino: ['Nubuk Nero & Cognac'],
  Tribus: ['Rosa, Bianco & Bordeaux'],
  Veria: ['Bianco & Oro'],
  Vicenza: ['Blu Notte & Testa di Moro'],
  Viterbo: ['Belize, Cognac & Bianco'],
};

/** Shoe → the look it opens with; undefined: as delivered */
export function ersteLooks(modelle: Modell[]) {
  const gesehen: Record<string, number> = {};
  const looks = new Map<string, Variante>();
  for (const { id, name, varianten } of modelle) {
    const namen = ZUERST[name];
    if (!namen) continue;
    const nr = (gesehen[name] = (gesehen[name] ?? -1) + 1);
    const look = varianten.find((variante) => variante.bild && variante.name === namen[nr % namen.length]);
    if (look) looks.set(id, look);
  }
  return looks;
}
