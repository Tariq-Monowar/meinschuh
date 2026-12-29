import { useEffect, useState } from 'react';
import { bildserver } from './modelle';

/**
 * Where the shoe stands in its picture. The pictures are cut very differently (a boot fills the height, a low shoe
 * the width, some have a lot of white around): shown as they are, one shoe looks big and the next one small.
 */
interface Lage {
  /** Middle of the shoe, and the room under its sole, as parts of the picture */
  mitte: number;
  unten: number;
  /** Width of the shoe as part of the picture, and its width : height */
  breite: number;
  form: number;
}

const KANTE = 128;
/** Darker than this is shoe, not background or its soft shadow */
const HELL = 215;

function lies(bild: HTMLImageElement): Lage | null {
  const breite = KANTE;
  const hoehe = Math.round((KANTE * bild.naturalHeight) / bild.naturalWidth);
  const stift = Object.assign(document.createElement('canvas'), { width: breite, height: hoehe }).getContext('2d', {
    willReadFrequently: true,
  });
  if (!stift || !hoehe) return null;
  stift.fillStyle = '#fff';
  stift.fillRect(0, 0, breite, hoehe);
  stift.drawImage(bild, 0, 0, breite, hoehe);
  const { data } = stift.getImageData(0, 0, breite, hoehe);
  let [links, rechts, oben, unten] = [breite, -1, hoehe, -1];
  for (let y = 0; y < hoehe; y++)
    for (let x = 0; x < breite; x++) {
      const i = (y * breite + x) * 4;
      if (data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 >= HELL) continue;
      links = Math.min(links, x);
      rechts = Math.max(rechts, x);
      oben = Math.min(oben, y);
      unten = Math.max(unten, y);
    }
  const [b, h] = [rechts - links + 1, unten - oben + 1];
  if (b < breite * 0.15 || h < hoehe * 0.15) return null;
  return { mitte: (links + b / 2) / breite, unten: 1 - (unten + 1) / hoehe, breite: b / breite, form: b / h };
}

const gemessen = new Map<string, Promise<Lage | null>>();
const fertig = new Map<string, Lage | null>();
const lade = async (src: string) => {
  const bild = Object.assign(new Image(), { crossOrigin: 'anonymous' });
  // (not `decode()`: with many pictures at once it gives up on some of them)
  await new Promise((da, weg) => Object.assign(bild, { onload: da, onerror: weg, src }));
  return lies(bild);
};
/**
 * Read from a tiny copy of the picture (~1 KB), or from the original if the image server does not let us read its
 * copy; null: could not be read, the picture is shown as it is
 */
function messen(url: string) {
  let lage = gemessen.get(url);
  if (!lage) {
    lage = lade(bildserver(url, KANTE))
      // (own address: the copy the page may already have of it must not be read either)
      .catch(() => lade(`${url}?mass`))
      .catch(() => null)
      .then((wert) => (fertig.set(url, wert), wert));
    gemessen.set(url, lage);
  }
  return lage;
}

/** undefined: not measured yet. `los`: only pictures that are about to be seen are measured */
export function useSchuhlage(url: string, los: boolean) {
  const [, neu] = useState(0);
  useEffect(() => {
    let da = true;
    if (los && !fertig.has(url)) void messen(url).then(() => da && neu((n) => n + 1));
    return () => void (da = false);
  }, [url, los]);
  return fertig.get(url);
}

/**
 * Every shoe equally big and on the same ground. A boot is as long as a low shoe but much higher: the low one gets a
 * little more length, then both look the same size. Widths and heights are parts of the box's width.
 */
export function gleichGross({ mitte, unten, breite, form }: Lage, klein = false) {
  // (a small picture has no box around it: the shoe fills its square)
  const schuh = klein ? Math.min(0.82 * form ** 0.35, 0.84 * form, 0.96) : Math.min(0.64 * form ** 0.35, 0.63 * form, 0.86);
  return {
    left: '50%',
    bottom: klein ? '10%' : '8%',
    width: `${(schuh / breite) * 100}%`,
    transform: `translate(${-mitte * 100}%, ${unten * 100}%)`,
  };
}
