import type { CSSProperties } from 'react';
import { leatherLook, leatherTint } from './shoe3d/leatherLooks';

/** A colour of the CRM colour card, as an order stores it. */
export interface CardLeather {
  /** `ledertyp` value of the order („kalbleder-vitello“) */
  type: string;
  /** Italian colour name („Blu Corallo“) */
  name: string;
  hex: string;
  /** Dyed in another colour of the card (a design of the admin): pattern and grain stay, this is the colour */
  farbe?: { name: string; hex: string } | null;
}

export interface LaceColor {
  id: string;
  label: string;
  hex: string;
}

/** (the ids are those of the partner app and the admin's designs) */
export const LACE_COLORS: LaceColor[] = [
  { id: 'weiss', label: 'Weiß', hex: '#F4F3EF' },
  { id: 'hellgrau', label: 'Hellgrau', hex: '#C2C2BF' },
  { id: 'dunkelbraun', label: 'Dunkelbraun', hex: '#4A2C1D' },
  { id: 'schwarz', label: 'Schwarz', hex: '#1A1A1A' },
];

export const laceColor = (id: string | null | undefined): LaceColor | null =>
  LACE_COLORS.find((color) => color.id === id) ?? null;

const orderName = (name: string) => name.trim().toUpperCase();

/** Same leather, whatever its spelling in card, order or design */
export const sameLeather = (a: CardLeather | null | undefined, b: CardLeather | null | undefined) =>
  Boolean(
    a &&
      b &&
      a.type === b.type &&
      orderName(a.name) === orderName(b.name) &&
      // (a dyed leather is another leather: „Python in Rot“ is not the Python of the card)
      (a.farbe?.hex ?? '').toLowerCase() === (b.farbe?.hex ?? '').toLowerCase()
  );

/** A colour as an order writes it, for reading: „OFF-WHITE“ → „Off-White“ */
export const readableName = (name: string) =>
  name === name.toUpperCase()
    ? name.toLowerCase().replace(/(^|[\s(/-])\p{L}/gu, (start) => start.toUpperCase())
    : name;

/** The leather as a small area: its grain in its colour, patterns as they are. */
export function leatherSwatchStyle({ type, name, hex, farbe }: CardLeather, image?: string): CSSProperties {
  const { texture } = leatherLook(type, name, farbe?.hex ?? hex);
  const picture = texture ? texture.replace('/leder/', '/leder/klein/') : image;
  return {
    backgroundColor: farbe?.hex ?? (texture ? leatherTint(name, hex) : hex),
    backgroundImage: picture ? `url("${picture}")` : undefined,
    backgroundBlendMode: texture ? 'multiply' : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
  };
}
