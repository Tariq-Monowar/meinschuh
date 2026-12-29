/**
 * The colours a customer sees on a shoe, read from its picture: what a leather is called and what the picture shows
 * is not always the same, and the round piece of leather under the shoe must look like the shoe.
 */
type Farbe = [number, number, number];
export interface Schuhfarben {
  /** Up to three leathers, the largest first */
  haupt: string[];
  /** The same with small parts and the sole: tells two looks apart that would else look the same */
  genau: string[];
}

function lab([r, g, b]: Farbe): Farbe {
  const [x, y, z] = [r, g, b].map((wert) => {
    const c = wert / 255;
    return c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
  });
  const [fx, fy, fz] = [
    (0.4124 * x + 0.3576 * y + 0.1805 * z) / 0.9505,
    0.2126 * x + 0.7152 * y + 0.0722 * z,
    (0.0193 * x + 0.1192 * y + 0.9505 * z) / 1.089,
  ].map((t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116));
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

// (light and shadow of one leather count less than another hue)
const abstand = (a: Farbe, b: Farbe) => Math.hypot((a[0] - b[0]) * 0.55, (a[1] - b[1]) * 1.25, (a[2] - b[2]) * 1.25);
const buntheit = (farbe: Farbe) => Math.hypot(farbe[1], farbe[2]);
const zahl = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Farbe;
const hex = (farbe: Farbe) => `#${farbe.map((wert) => Math.round(wert).toString(16).padStart(2, '0')).join('')}`;

function dasselbeLeder(a: Farbe, b: Farbe) {
  const weit = abstand(a, b);
  const winkel = Math.abs(Math.atan2(a[2], a[1]) - Math.atan2(b[2], b[1])) * (180 / Math.PI);
  return weit < 17 || (weit < 30 && Math.min(buntheit(a), buntheit(b)) > 15 && Math.min(winkel, 360 - winkel) < 16);
}

interface Gruppe {
  anteil: number;
  rgb: Farbe;
  lab: Farbe;
}

/** The pixels sorted into groups of one colour, the largest first */
function gruppen(pixel: Farbe[]): Gruppe[] {
  if (pixel.length < 20) return [];
  const punkte = pixel.map(lab);
  // the first middles lie as far apart as they can: small parts get a group too
  let mitten = [punkte[punkte.length >> 1]];
  const naechste = punkte.map((punkt) => abstand(punkt, mitten[0]));
  while (mitten.length < 8) {
    const weiteste = naechste.indexOf(Math.max(...naechste));
    mitten.push(punkte[weiteste]);
    punkte.forEach((punkt, i) => (naechste[i] = Math.min(naechste[i], abstand(punkt, punkte[weiteste]))));
  }
  const zu = new Uint8Array(punkte.length);
  for (let runde = 0; runde < 10; runde++) {
    const summen = mitten.map(() => [0, 0, 0, 0]);
    punkte.forEach((punkt, i) => {
      let [bestes, wert] = [0, Infinity];
      mitten.forEach((mitte, k) => {
        const weit = abstand(punkt, mitte);
        if (weit < wert) [bestes, wert] = [k, weit];
      });
      zu[i] = bestes;
      const summe = summen[bestes];
      summe[0] += punkt[0];
      summe[1] += punkt[1];
      summe[2] += punkt[2];
      summe[3]++;
    });
    mitten = summen.map(([l, a, b, n], k) => (n ? [l / n, a / n, b / n] : mitten[k]));
  }
  let liste = mitten.flatMap((_, k): Gruppe[] => {
    const eigene = pixel.filter((__, i) => zu[i] === k);
    if (eigene.length < pixel.length * 0.02) return [];
    // (its lit half: the shadows of a leather are not its colour)
    eigene.sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2]);
    let rgb = eigene[Math.floor(eigene.length * 0.28)];
    const wert = lab(rgb);
    if (wert[0] > 70 && buntheit(wert) < 9) rgb = [252, 252, 251];
    else if (wert[0] < 33 && buntheit(wert) < 7) rgb = [30, 31, 33];
    return [{ anteil: eigene.length / pixel.length, rgb, lab: lab(rgb) }];
  });
  liste.sort((a, b) => b.anteil - a.anteil);
  // light and shadow of one leather become one again
  for (let i = 0; i < liste.length; i++)
    for (let j = i + 1; j < liste.length; j++)
      if (dasselbeLeder(liste[i].lab, liste[j].lab)) {
        liste[i].anteil += liste[j].anteil;
        liste = liste.filter((_, k) => k !== j);
        j = i;
      }
  return liste.sort((a, b) => b.anteil - a.anteil);
}

/** `kasten`: where the shoe is in the picture (left, right, top, bottom) */
export function farbenAus(data: Uint8ClampedArray, breite: number, [links, rechts, oben, unten]: number[]): Schuhfarben | null {
  const schaft: Farbe[] = [];
  const sohle: Farbe[] = [];
  const hoehe = unten - oben + 1;
  for (let x = links; x <= rechts; x++) {
    let [von, bis] = [-1, -1];
    const an = (y: number) => {
      const i = (y * breite + x) * 4;
      return [data[i], data[i + 1], data[i + 2]] as Farbe;
    };
    for (let y = oben; y <= unten; y++)
      if (Math.min(...an(y)) < 236) {
        if (von < 0) von = y;
        bis = y;
      }
    if (bis - von < 4) continue;
    const kante = bis - 0.17 * hoehe;
    for (let y = Math.ceil(von + 0.04 * (bis - von)); y <= bis; y++) (y < kante ? schaft : sohle).push(an(y));
  }
  const leder = gruppen(schaft);
  if (!leder.length) return null;
  const genug = ({ anteil, lab: wert }: Gruppe) => anteil > (buntheit(wert) > 14 ? 0.05 : wert[0] > 85 ? 0.17 : 0.11);
  const haupt = leder.filter(genug).slice(0, 3);
  if (!haupt.length) haupt.push(leder[0]);
  const genau = [...haupt];
  for (const gruppe of [...leder.filter(({ anteil, lab: wert }) => anteil > (buntheit(wert) > 14 ? 0.025 : 0.06)), ...gruppen(sohle).slice(0, 1)])
    if (genau.length < 3 && !genau.some((eine) => dasselbeLeder(eine.lab, gruppe.lab))) genau.push(gruppe);
  return { haupt: haupt.map(({ rgb }) => hex(rgb)), genau: genau.map(({ rgb }) => hex(rgb)) };
}

const gleich = (a: string[], b: string[]) =>
  a.length === b.length && a.every((farbe, i) => abstand(lab(zahl(farbe)), lab(zahl(b[i]))) < 9);

/** The colours to show for each look of a shoe: as few as possible, more only where two looks would look the same */
export const unterscheidbar = (looks: Schuhfarben[]) =>
  looks.map(({ haupt, genau }, i) => (looks.some((anderer, j) => j !== i && gleich(haupt, anderer.haupt)) ? genau : haupt));

/** The first colour takes the larger part of the round piece */
const SCHNITT = [[], [0, 100], [0, 50, 100], [0, 47, 68, 100]];
export const lederstueck = (farben: string[]) => {
  const drei = farben.slice(0, 3);
  const schnitt = SCHNITT[drei.length];
  return drei.length < 2
    ? (drei[0] ?? 'transparent')
    : `linear-gradient(135deg, ${drei.map((farbe, i) => `${farbe} ${schnitt[i]}% ${schnitt[i + 1]}%`).join(', ')})`;
};
