import type { TextureMode } from './leatherShader';

export type Vec3 = [number, number, number];

/** How a leather looks on the 3D shoe. */
export interface LeatherLook {
  /** Photo of the leather, grey for all but patterns. Unset: a plain colour (laces, soles). */
  texture?: string;
  /** Height map with a real depth (Kroko). Unset: the photo's brightness is the relief. */
  relief?: string;
  mode?: TextureMode;
  repeat?: number;
  /** The photo is not seamless: tiled mirrored, so no hard edge shows. */
  mirrored?: boolean;
  /** Strength of the relief (with `relief`: its depth in scene units). */
  bump?: number;
  roughness: number;
  metalness?: number;
  /** The leather's own gloss 0–1. */
  specular?: number;
  /** How strongly the photo's light and dark show. */
  contrast?: number;
  /** Velvet sheen of a napped leather: strength, spread, share of white in it. */
  sheen?: { strength: number; roughness: number; tint: number };
  /** Lacquer over the leather: strength, roughness, how strongly it mirrors the studio. */
  lacquer?: { strength: number; roughness: number; mirror: number };
  /**
   * Keeps the relief and the shine of the delivered part (its normal and metal/roughness maps), only the colour is
   * new: a zipper is one piece in the file, so its teeth stay teeth and its band stays cloth.
   */
  ownRelief?: boolean;
  /** With `ownRelief`: as rough or shiny as the delivered part, also where the file says it with a number, not a map */
  ownShine?: boolean;
}

/** What a part is made of. */
export interface PartFinish {
  look: LeatherLook;
  /** Leather colour, "#rrggbb". */
  color: string;
}

/** One 3D model, as the stage needs it. */
export interface ShoeModel {
  id: string;
  name: string;
  /** Model file with the shade baked in (see docs in the model's data file). */
  url: string;
  /** Size of that file, for the loading bar (a compressed answer does not tell it). */
  bytes: number;
  /**
   * Pictures of the stitches, white on black, on the model's texture coordinates: one of the whole shoe, or one per
   * part. Unset: they are only painted into the model's own picture, their colour cannot be changed.
   */
  stitches?: string | Record<string, string>;
  /** Files with the thread as objects of their own: part → names of its thread's meshes (not in `meshes`). */
  seams?: Record<string, string[]>;
  /** Mesh names of each part. */
  meshes: Record<string, string[]>;
  /** The part whose upper edge at the heel is the height of the shaft; unset: "collar". */
  edge?: string;
  /** Which end of x the toe points to. */
  toeX: 1 | -1;
  /** Which side of z is the shoe's outer side. */
  outerZ: 1 | -1;
  /** Which side of z is the inner side of the foot (some models are left shoes, shown from the side of their photo). */
  innerZ: 1 | -1;
  /** The sole's heel and midsole are one piece (as the 3D project's `heelOnePiece`): no wedge of its own to see. */
  heelOnePiece?: boolean;
  /**
   * The delivered look of some objects finished otherwise, by mesh name (as the 3D project's `ownLeather`): a croco
   * delivered as a mirror gets a satin shine and no normal map, a foiled heel its colour … Unset: as delivered.
   */
  own?: Record<string, OwnFinish>;
}

/** How one object's delivered material is finished (see ShoeModel.own) */
export interface OwnFinish {
  /** Plain in this colour, in place of the delivered texture's */
  color?: string;
  /** Multiplies the delivered colour (1: as delivered); not with `color` */
  brightness?: number;
  /** In place of the delivered roughness (map) */
  roughness?: number;
  /** In place of the delivered metalness (map) */
  metalness?: number;
  /** Leaves the delivered normal map off (one that is really a colour picture shows a grey, plastic-like sheen) */
  noNormalMap?: boolean;
}

/** What is lit up on the shoe. */
export interface ShoeLight {
  /** Parts with one line round them together */
  parts: readonly string[];
  /** Parts whose stitches are lit up, too */
  seams: readonly string[];
}

/** The camera views to choose from on the stage. */
export type StageView = 'ganz' | 'ferse' | 'boden' | 'spitze';
