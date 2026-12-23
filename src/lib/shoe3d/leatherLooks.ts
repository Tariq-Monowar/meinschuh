import type { LeatherLook } from './types';

/**
 * How each leather of the CRM colour card looks on the 3D shoe. Tuned in the 3D configurator
 * (data/customizer/materials.ts there) against photos of the real leathers.
 *
 * Keyed by what an order stores: the `ledertyp` value and the colour's Italian name.
 */
const FOLDER = '/konfigurator/leder';

const VITELLO: LeatherLook = { texture: `${FOLDER}/vitello-v1.webp`, mode: 'grain', roughness: 0.42, bump: 2.6, metalness: 0.03, specular: 0.5 };
const NAPPA: LeatherLook = { texture: `${FOLDER}/nappa-v1.webp`, mode: 'grain', roughness: 0.38, bump: 1.6, metalness: 0.02, specular: 0.45 };
const SOFTVELOUR: LeatherLook = {
  texture: `${FOLDER}/softvelour-v1.webp`,
  mode: 'relief',
  roughness: 1,
  bump: 0.4,
  contrast: 1.6,
  specular: 0.3,
  sheen: { strength: 0.9, roughness: 0.5, tint: 0.25 },
};
const NUBUK: LeatherLook = {
  texture: `${FOLDER}/nubuk-v1.webp`,
  mode: 'relief',
  roughness: 0.92,
  bump: 1.2,
  contrast: 1.4,
  specular: 0.45,
  sheen: { strength: 0.6, roughness: 0.55, tint: 0.2 },
};
const HIRSCH: LeatherLook = {
  texture: `${FOLDER}/hirschleder-v1.webp`,
  mode: 'relief',
  roughness: 0.6,
  bump: 1.4,
  metalness: 0.02,
  contrast: 1.15,
  specular: 0.8,
  sheen: { strength: 0.15, roughness: 0.7, tint: 0.1 },
};
const MESH: LeatherLook = { texture: `${FOLDER}/mesh-v1.webp`, mirrored: true, mode: 'pattern', repeat: 1.6, roughness: 0.85, bump: 0.06 };
const PYTHON: LeatherLook = { texture: `${FOLDER}/python-v1.webp`, mode: 'pattern', repeat: 1.3, roughness: 0.65, bump: 0.07, metalness: 0.1 };
const TECA: LeatherLook = { texture: `${FOLDER}/teca-v1.webp`, mirrored: true, mode: 'pattern', repeat: 1.4, roughness: 0.5, bump: 0.05 };
const SOFT_TOUCH: LeatherLook = { texture: `${FOLDER}/softtouch-v1.webp`, mirrored: true, mode: 'pattern', repeat: 1.4, roughness: 0.6, bump: 0.04 };
const KROKO: LeatherLook = {
  texture: `${FOLDER}/kroko-v1.webp`,
  relief: `${FOLDER}/kroko-relief-v1.webp`,
  mode: 'pattern',
  repeat: 0.75,
  roughness: 0.45,
  bump: 0.0035,
  lacquer: { strength: 1, roughness: 0.12, mirror: 0.22 },
};
/** A leather the card names but we have no photo of: a calm smooth surface. */
const PLAIN: LeatherLook = { roughness: 0.6 };

const BY_TYPE: Record<string, LeatherLook> = {
  'kalbleder-vitello': VITELLO,
  nappa: NAPPA,
  softvelourleder: SOFTVELOUR,
  nubukleder: NUBUK,
  'hirschleder-gemustert': HIRSCH,
  'performance-textil': TECA,
  'fashion-mesh-gepolstert': MESH,
  'soft-touch-material-gepraegt': SOFT_TOUCH,
  'textil-python-effekt': PYTHON,
  glitter: { ...TECA, metalness: 0.35 },
  'luxury-glitter-fabric': { ...TECA, metalness: 0.35 },
  'metallic-finish': { ...NAPPA, roughness: 0.36, bump: 1.2, metalness: 0.55 },
  // linings: the surface of their category
  'lining-leder': NAPPA,
  'lining-sport-mesh': TECA,
  'lining-comfort': SOFTVELOUR,
};

/** Dark napped leathers came out darker than in the 3D configurator (three 0.179 reflects less sheen light). */
const isDark = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 70;
};

/** The look of a leather, by its `ledertyp` (or lining id) and the colour's Italian name. */
export function leatherLook(type: string, name: string, hex: string): LeatherLook {
  const n = name.toLowerCase();
  if (/coccodrillo|kroko|croc/.test(n)) return KROKO;
  if (/mesh braun/.test(n)) return { ...MESH, texture: `${FOLDER}/mesh-braun-v1.webp` };
  if (/glitter/.test(n)) return { ...TECA, roughness: 0.45, metalness: 0.35 };
  if (type === 'nappa' && /gold|oro|silver|argento/.test(n)) return { ...NAPPA, roughness: 0.36, bump: 1.2, metalness: /silver|argento/.test(n) ? 0.6 : 0.55 };
  if (type === 'textil-python-effekt' && /platin/.test(n)) return { ...PYTHON, metalness: 0.15 };
  const look = BY_TYPE[type] ?? PLAIN;
  if (look.sheen && look.mode === 'relief' && isDark(hex)) return { ...look, sheen: { ...look.sheen, strength: Math.min(1.25, look.sheen.strength * 1.4) } };
  return look;
}

/** Kroko is a printed photo of a black patent leather: tinted with the card's colour it looked like plastic. */
export const leatherTint = (name: string, hex: string) => (/coccodrillo|kroko|croc/i.test(name) ? '#ffffff' : hex);

/**
 * The finish of one leather of a design. `farbe`: the leather in another colour of the card, as shoe-conf does it
 * (DynamicShoeModel there): a pattern (Kroko, Python, Mesh …) with a colour is drawn from its own photo in „relief“ –
 * the surface in the colour, the light lines of the photo lighter (Kroko: dark plates, light cracks, the lacquer on
 * top). Without a colour the pattern shows its printed colours, a leather its own.
 */
export function leatherFinish(leather: { type: string; name: string; hex: string; farbe?: { hex: string } | null }) {
  const { type, name, hex } = leather;
  const dye = leather.farbe?.hex;
  const look = leatherLook(type, name, dye ?? hex);
  if (!dye) return { look, color: leatherTint(name, hex) };
  return { look: look.mode === 'pattern' ? { ...look, mode: 'relief' as const } : look, color: dye };
}

/** The leather a part is delivered with, in another colour: its own relief and shine stay. */
export const ORIGINAL_DYED_LOOK: LeatherLook = { roughness: 1, metalness: 0, specular: 0.5, ownRelief: true, ownShine: true };

/** Laces: smooth as the ones the model is delivered with, only in these colours. */
export const LACE_LOOK: LeatherLook = { roughness: 0.42, metalness: 0.03, specular: 0.5 };
/** Painted or plated metal. */
export const EYELET_LOOK: LeatherLook = { roughness: 0.34, metalness: 0.55 };
/** A zipper's textile band, its teeth and shine as delivered. */
export const ZIPPER_BAND_LOOK: LeatherLook = { roughness: 0.7, metalness: 0.05, specular: 0.4, ownRelief: true };
/** A zipper seen by its plated metal teeth. */
export const ZIPPER_METAL_LOOK: LeatherLook = { roughness: 0.32, metalness: 0.75, ownRelief: true };
/** EVA and rubber of the delivered sole. */
export const SOLE_LOOK: LeatherLook = { roughness: 0.74, metalness: 0.02 };
