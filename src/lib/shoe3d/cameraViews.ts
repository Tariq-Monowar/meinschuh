import * as THREE from 'three';
import type { ShoeModel, StageView } from './types';

/** More than the buttons offer: views of the place a field of the form is about. */
export type CameraView = StageView | 'sohle' | 'innen' | 'schaftrand' | 'schnuerung' | 'seite' | 'innenseite' | 'hinten' | 'absatz';

interface ViewSpec {
  /** Degrees round the shoe from its outer side: + towards the toe, − towards the heel. */
  turn: number;
  /** Degrees over the floor. */
  lift: number;
  /** Share of the shoe's length to show, 0 heel … 1 toe. */
  from: number;
  to: number;
  /** Share of the free room the framed piece fills. (Over 1: seen from above, the shoe is far from filling its box.) */
  fill: number;
  /** Room under the delivered sole, in scene units: for the highest sole that can be built, and its measures. */
  below?: number;
}

const VIEWS: Record<CameraView, ViewSpec> = {
  ganz: { turn: 16, lift: 9, from: 0, to: 1, fill: 0.94 },
  ferse: { turn: -24, lift: 10, from: -0.14, to: 0.52, fill: 0.92 },
  // (straight from the side, or a sole flat on the floor looks slanted; heights are chosen in this view: the camera
  // stands so that it need not move while they change)
  boden: { turn: 0, lift: 0, from: 0, to: 1, fill: 0.92, below: 0.26 },
  spitze: { turn: 52, lift: 14, from: 0.46, to: 1, fill: 0.86 },
  sohle: { turn: 12, lift: -52, from: 0, to: 1, fill: 0.92 },
  innen: { turn: -38, lift: 52, from: 0, to: 0.48, fill: 1.42 },
  schaftrand: { turn: -28, lift: 18, from: -0.05, to: 0.55, fill: 1.08 },
  schnuerung: { turn: 48, lift: 30, from: 0.12, to: 0.88, fill: 1.1 },
  seite: { turn: 4, lift: 8, from: 0, to: 0.72, fill: 0.98 },
  innenseite: { turn: 170, lift: 9, from: 0, to: 0.8, fill: 0.96 },
  absatz: { turn: -90, lift: 3, from: -0.02, to: 0.3, fill: 0.95 },
  hinten: { turn: -52, lift: 9, from: -0.04, to: 0.4, fill: 1.02 },
};

/** Views from under the floor: the camera may stay there while the user turns the shoe. */
const BELOW_FLOOR = new Set<CameraView>(['boden', 'sohle']);
export const maxPolarAngle = (view: CameraView) => (BELOW_FLOOR.has(view) ? Math.PI - 0.05 : Math.PI / 2 - 0.05);

export interface CameraPose {
  position: THREE.Vector3;
  target: THREE.Vector3;
}

/**
 * Where the camera stands for a view: as close as the framed piece of the shoe allows, whatever the stage's
 * shape. `aspect` and `fov` are those of the room left free by the controls lying over the stage; `floorY`: where
 * a built sole ends.
 */
export function poseOf(view: CameraView, shoe: ShoeModel, box: THREE.Box3, fov: number, aspect: number, floorY = Infinity): CameraPose {
  const { turn, lift, from, to, fill, below = 0 } = VIEWS[view];
  const length = box.max.x - box.min.x;
  const heelX = shoe.toeX > 0 ? box.min.x : box.max.x;
  const xAt = (share: number) => heelX + shoe.toeX * share * length;
  const piece = box.clone();
  piece.min.x = Math.min(xAt(from), xAt(to));
  piece.max.x = Math.max(xAt(from), xAt(to));
  piece.min.y = Math.min(piece.min.y - below, floorY);

  const [a, b] = [THREE.MathUtils.degToRad(turn), THREE.MathUtils.degToRad(lift)];
  const back = new THREE.Vector3(Math.sin(a) * Math.cos(b) * shoe.toeX, Math.sin(b), Math.cos(a) * Math.cos(b) * shoe.outerZ);
  const right = new THREE.Vector3(0, 1, 0).cross(back).normalize();
  const up = back.clone().cross(right);
  const target = piece.getCenter(new THREE.Vector3());

  const tanY = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * fill;
  const tanX = tanY * aspect;
  let distance = 0;
  const corner = new THREE.Vector3();
  for (let i = 0; i < 8; i++) {
    corner
      .set(i & 1 ? piece.max.x : piece.min.x, i & 2 ? piece.max.y : piece.min.y, i & 4 ? piece.max.z : piece.min.z)
      .sub(target);
    const depth = corner.dot(back);
    distance = Math.max(distance, depth + Math.abs(corner.dot(right)) / tanX, depth + Math.abs(corner.dot(up)) / tanY);
  }
  return { position: target.clone().addScaledVector(back, distance), target };
}
