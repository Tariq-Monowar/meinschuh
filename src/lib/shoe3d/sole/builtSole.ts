import * as THREE from 'three';
import type { LeatherTextures } from '../leatherTextures';
import type { LoadedShoe } from '../loadShoe';
import type { Vec3 } from '../types';
import { SoleBody, band } from './soleBody';
import { FIRST_OUTSOLE, type SoleChoice, type SoleData } from './soleData';
import { SoleMaterials } from './soleMaterials';

/** Where on the sole's length the heights of heel and ball are typed. From the ball on it rolls off to the toe. */
const HEEL = 0.15;
const BALL = 0.68;
const ROLL_CURVE = 1.6;
/** The cut edge of every layer is slightly broken: so they read as layers glued on each other. */
const BREAK_MM = 0.35;
/**
 * The welt's cross-section, from the inside over its rounded top, down its face and in under it: mm outside
 * the sole's edge, and mm under its top (null: its foot, on the EVA). Its foot twice: a sharp edge.
 */
const WELT: [out: number, down: number | null][] = [
  [-7, 0],
  [-2.2, 0],
  [-0.5, 0],
  [0.2, 0.25],
  [0.45, 0.9],
  [0.45, null],
  [0.45, null],
  [-7, null],
];
/** Points down the edge at every station: five for the midsole and five for the heel wedge, six for the outsole. */
const LAYER_ROWS = 5;
const RUBBER_ROWS = 6;

/** A station on the sole's edge, mm (see EdgeStation). */
interface Station {
  s: number;
  x: number;
  z: number;
  outX: number;
  outZ: number;
  /** The EVA's upper side, under the welt. */
  top: number;
  rise: number;
  pull: number;
  /** How far the sole has rolled off here: 0 up to the ball, 1 at the tip. */
  roll: number;
  /** The back of the heel is ground slightly in underneath: by this share of the depth. */
  back: number;
  /** Way along the edge to here. */
  way: number;
  /** At the heights built now: the EVA's underside, and how far down the edge runs. */
  bottom: number;
  whole: number;
}

function stationsOf({ edge, weltMm }: SoleData): Station[] {
  let way = 0;
  return edge.map(([s, x, z, outX, outZ, feather, rise, pull], j) => {
    if (j) way += Math.hypot(x - edge[j - 1][1], z - edge[j - 1][2]);
    const top = feather - weltMm;
    const roll = Math.max(0, (s - BALL) / (1 - BALL)) ** ROLL_CURVE;
    const back = 0.1 * (1 - THREE.MathUtils.smoothstep(s, 0, 0.16));
    return { s, x, z, outX, outZ, top, rise, pull, roll, back, way, bottom: top, whole: 4 };
  });
}

/** Top and bottom of the EVA where its heights are typed, on the shoe's outer side, in world space. */
export type SoleMarks = Record<'heel' | 'ball' | 'toe', [top: Vec3, bottom: Vec3]>;

/**
 * A sole built to typed heights under the shoe: welt, midsole, heel wedge and outsole. Taken over from the 3D
 * configurator (its components/customizer/sole/) for the one kind the portal builds: a wedge heel, one layer
 * of EVA, rolling off from the ball. The upper is never changed: the shoe is turned to stand on its new sole.
 */
export class BuiltSole {
  /** Its bodies, with the parts of the shoe they stand in for. */
  readonly bodies: { mesh: THREE.Mesh; part: string }[];
  readonly group = new THREE.Group();
  /** As it stands now. */
  marks: SoleMarks | null = null;
  /** The floor under it, in world space. */
  floorY = 0;

  private readonly stations: Station[];
  /** Places in `stations`: the toe, heel and ball on the inner side (the outer side runs back from the toe). */
  private readonly toe: number;
  private readonly heel: number;
  private readonly ball: number;
  private readonly materials: SoleMaterials;
  private readonly midsole: SoleBody;
  private readonly wedge: SoleBody;
  private readonly rubber: SoleBody;
  private readonly tread: SoleBody;
  private readonly spot = new THREE.Vector3();

  constructor(
    private readonly data: SoleData,
    private readonly shoe: LoadedShoe,
    textures: LeatherTextures
  ) {
    const stations = (this.stations = stationsOf(data));
    const count = stations.length;
    this.toe = count / 2;
    this.heel = stations.findIndex(({ s }) => s >= HEEL);
    this.ball = stations.findIndex(({ s }) => s >= BALL);

    const { eva, welt: weltEva, heel: heelEva, rubber } = (this.materials = new SoleMaterials(textures));
    const round = [...stations.keys(), 0];
    // the wedge runs from the ball on the outer side round the heel to the ball on the inner side
    const wedge = [...round.slice(count - this.ball, count), ...round.slice(0, this.ball + 1)];
    const welt = new SoleBody(count * WELT.length, band(round, WELT.length), weltEva);
    // (where two layers are glued on each other nothing can be seen: no faces there)
    this.midsole = new SoleBody(count * LAYER_ROWS, band(round, LAYER_ROWS), eva);
    this.wedge = new SoleBody(count * LAYER_ROWS, band(wedge, LAYER_ROWS), heelEva);
    this.rubber = new SoleBody(count * RUBBER_ROWS, band(round, RUBBER_ROWS), rubber);
    this.tread = new SoleBody((this.toe + 1) * 2, band(round.slice(0, this.toe + 1), 2), rubber);
    // (the ground shadow is made of what is drawn last over a spot of the floor: this has to be the lowest)
    this.tread.mesh.renderOrder = 1;
    this.bodies = [
      { mesh: welt.mesh, part: 'foxing' },
      { mesh: this.midsole.mesh, part: 'midsole' },
      { mesh: this.wedge.mesh, part: 'heel' },
      { mesh: this.rubber.mesh, part: 'outsole' },
      { mesh: this.tread.mesh, part: 'outsole' },
    ];

    // the welt follows the upper, whatever the heights: placed once
    stations.forEach((at, j) =>
      WELT.forEach(([out, down], r) => {
        const o = out - at.pull;
        const y = at.top + at.rise + (down === null ? 0 : data.weltMm - down);
        welt.set(j * WELT.length + r, at.x + at.outX * o, y, at.z + at.outZ * o, at.way, y - out);
      })
    );
    welt.update();

    const { group } = this;
    group.position.x = data.heelX;
    group.scale.set(data.toeX, 1, data.innerZ).multiplyScalar(data.unitsPerMm);
    group.visible = false;
    group.add(...this.bodies.map(({ mesh }) => mesh));
    shoe.tilt.add(group);
  }

  /** Colours it. Done once the picture of the Laufsohle's tread is there: until then the one before stays. */
  async wear({ evaColor, weltColor = evaColor, heelColor = evaColor, outsole }: SoleChoice): Promise<void> {
    const { materials } = this;
    materials.eva.color.set(evaColor);
    materials.welt.color.set(weltColor);
    materials.heel.color.set(heelColor);
    this.tread.mesh.material = await materials.setOutsole(outsole ?? FIRST_OUTSOLE);
  }

  /** Builds it to these heights and stands the shoe on it, in place of the delivered sole. */
  shape({ heelMm, ballMm, toeMm, outsole }: SoleChoice) {
    const { stations, rubber, tread, toe, spot } = this;
    const count = stations.length;
    const [heel, ball] = [stations[this.heel], stations[this.ball]];
    // heel and ball stand on the floor: there the EVA is exactly as high as typed
    const heelY = heel.top - heelMm;
    const ballY = ball.top - ballMm;
    const slope = (ballY - heelY) / (BALL - HEEL);
    // the outsole's edge, rounded at the bottom: how far under the EVA and how far in its points lie
    const { mm } = outsole ?? FIRST_OUTSOLE;
    const bend = Math.min(1.2, mm / 4);
    const drops = [0, 0.4, mm / 2, mm - bend, mm - bend * 0.3, mm];
    const insets = [BREAK_MM, 0, 0, 0, bend * 0.3, bend];

    stations.forEach((at, j) => {
      const { s, top } = at;
      const floor = heelY + slope * (s - HEEL);
      // the midsole: as thick as the ball, from there on thinner to the toe; nothing reaches below the floor
      const thick = ballMm + (toeMm - ballMm) * at.roll;
      const mid = Math.min(top - Math.min(1, thick), Math.max(top - thick, floor));
      // the wedge fills the room under it, up to the ball
      at.bottom = s <= BALL ? Math.min(mid, floor) : mid;
      at.whole = Math.max(4, top - (s < BALL ? floor : at.bottom));
      this.layer(this.midsole, j, at, top, mid);
      this.layer(this.wedge, j, at, mid, at.bottom);
      for (let r = 0; r < RUBBER_ROWS; r++) this.put(rubber, j * RUBBER_ROWS + r, at, at.bottom, insets[r], drops[r]);
      // (the tread spans from this last point to the one across; its picture lies flat, seen from below)
      if (j <= toe) tread.set(j * 2, spot.x, spot.y, spot.z, spot.z, spot.x);
      if (j >= toe || !j) tread.set(((count - j) % count) * 2 + 1, spot.x, spot.y, spot.z, spot.z, spot.x);
    });
    for (const body of [this.midsole, this.wedge, rubber, tread]) body.update();

    // turned round its middle the upper moves least; it stays, and the floor goes to where the sole ends
    const { tilt } = this.shoe;
    const [x, y] = this.data.middle;
    tilt.rotation.z = -Math.atan((ballY - heelY) / (this.data.toeX * (ball.x - heel.x)));
    tilt.position.set(x, y, 0).sub(spot.set(x, y, 0).applyEuler(tilt.rotation));
    this.show(true);
    const world = (p: THREE.Vector3): Vec3 => this.group.localToWorld(p).toArray();
    // (a hair lower: the ground shadow is taken from the floor upwards and would miss a sole level with it)
    this.floorY = world(spot.set(heel.x, heelY - mm - 0.2, 0))[1];
    const mark = (at: Station): [Vec3, Vec3] => [world(this.edge(at, at.top, 0)), world(this.edge(at, at.bottom, 0))];
    this.marks = {
      heel: mark(stations[count - this.heel]),
      ball: mark(stations[count - this.ball]),
      toe: mark(stations[toe]),
    };
  }

  /** Puts the shoe on its delivered sole again. */
  hide() {
    this.shoe.tilt.rotation.z = 0;
    this.shoe.tilt.position.set(0, 0, 0);
    this.marks = null;
    this.show(false);
  }

  private show(on: boolean) {
    this.group.visible = on;
    for (const { mesh, part } of this.shoe.meshes) if (this.bodies.some((b) => b.part === part)) mesh.visible = !on;
    this.shoe.tilt.updateMatrixWorld(true);
  }

  /** The five points of one layer of EVA down the edge, between two heights. */
  private layer(body: SoleBody, station: number, at: Station, upper: number, lower: number) {
    const first = station * LAYER_ROWS;
    const high = upper - lower;
    const step = Math.min(0.5, high / 4);
    const broken = BREAK_MM * Math.min(1, high / 1.5);
    // (under the welt the edge rises with it and stays square: broken, it reads as a dark gap)
    if (upper === at.top) this.put(body, first, at, upper + at.rise, 0);
    else this.put(body, first, at, upper, broken);
    this.put(body, first + 1, at, upper - step, 0);
    this.put(body, first + 2, at, (upper + lower) / 2, 0);
    this.put(body, first + 3, at, lower + step, 0);
    this.put(body, first + 4, at, lower, broken);
  }

  private put(body: SoleBody, i: number, at: Station, y: number, inset: number, drop = 0) {
    const p = this.edge(at, y, inset);
    p.y -= drop;
    body.set(i, p.x, p.y, p.z, at.way, at.top - p.y);
  }

  /** The edge at height `y`, moved in by `inset`: as far in as the welt at the top, on the sole's outline at the floor. */
  private edge({ x, z, outX, outZ, top, pull, back, whole }: Station, y: number, inset: number): THREE.Vector3 {
    const depth = Math.max(0, top - y);
    const inward = pull ? inset + pull * (1 - Math.min(1, depth / whole) ** 0.8) : inset;
    return this.spot.set(x + back * Math.min(depth, 40) - outX * inward, y, z - outZ * inward);
  }

  dispose() {
    for (const { mesh } of this.bodies) mesh.geometry.dispose();
    this.materials.dispose();
  }
}
