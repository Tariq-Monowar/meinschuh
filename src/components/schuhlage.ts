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
    // (own address: the copy the page may already have of the original must not be read)
    const original = () => lade(`${url}?mass`);
    const klein = bildserver(url, KANTE);
    lage = (klein === url ? original() : lade(klein).catch(original))
      .catch(() => null)
      .then((wert) => (fertig.set(url, wert), wert));
    gemessen.set(url, lage);
  }
  return lage;
}

/** One entry per picture, undefined: not measured yet. `los`: only pictures that are about to be seen are measured */
export function useSchuhlagen(urls: string[], los: boolean) {
  const [, neu] = useState(0);
  const alle = urls.join(' ');
  useEffect(() => {
    let da = true;
    const offen = alle.split(' ').filter((url) => url && !fertig.has(url));
    if (los && offen.length) void Promise.all(offen.map(messen)).then(() => da && neu((n) => n + 1));
    return () => void (da = false);
  }, [alle, los]);
  return urls.map((url) => fertig.get(url));
}

/** How high the highest shoe is, as part of the box's width: the box is made for it */
export const HOECHSTER = 0.71;

/**
 * Every shoe equally big and on the same ground. A boot is as long as a low shoe but much higher: the low one gets a
 * little more length, then both look the same size. Widths and heights are parts of the box's width; the sole stands
 * on the box's lower edge.
 */
export function gleichGross({ mitte, unten, breite, form }: Lage) {
  const schuh = Math.min(HOECHSTER * form ** 0.35, HOECHSTER * form, 0.86);
  // (many pictures end in the shoe's soft shadow: it fades out instead of being cut)
  const rand = Math.max(0, (1 - breite) / 2) * 100;
  const maske = `linear-gradient(90deg, transparent, #000 ${rand}%, #000 ${100 - rand}%, transparent)`;
  return {
    left: '50%',
    bottom: 0,
    width: `${(schuh / breite) * 100}%`,
    transform: `translate(${-mitte * 100}%, ${unten * 100}%)`,
    maskImage: maske,
    WebkitMaskImage: maske,
  };
}

/** Many pictures end in the shoe's shadow, cut off in a straight line: it fades out there, up to the shoe itself */
export function weicherRand({ mitte, unten, breite }: Lage) {
  // (at least a little: a dark shadow counts as shoe)
  const links = Math.max(0.025, mitte - breite / 2) * 100;
  const rechts = Math.min(0.975, mitte + breite / 2) * 100;
  const maske = `linear-gradient(90deg, transparent, #000 ${links}%, #000 ${rechts}%, transparent), linear-gradient(0deg, transparent, #000 ${Math.max(0.06, unten) * 100}%)`;
  return { maskImage: maske, maskComposite: 'intersect' } as const;
}
