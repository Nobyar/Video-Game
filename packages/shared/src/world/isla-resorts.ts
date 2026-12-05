import type { StaticBox } from '../casino/geometry';
import { LOUNGER } from '../leisure/beach';
import { ISLA_AV_EAST, ISLA_ST_SOUTH } from './isla-larga';
import { promenadeEdgeX } from './isla-boardwalk';
import type { Area } from './isla-districts';

/**
 * Isla Larga's beach resorts (docs/FORK-ROADMAP.md, A9): two hotels on the south half of the east shore, between the
 * east avenue's service lane and the promenade, south of the boulevard's line so its end stays open to the boardwalk.
 * Each is a tower at the back, its rooms looking out to sea over a walled pool deck in front, with a gate in the deck's
 * front wall onto the promenade.
 *
 * The tower and the deck's walls are solid (islaResortStatics); the deck, the pool and its loungers are scenery on the
 * ground, so the pool is a painted water surface rather than one to swim in.
 */
export const ISLA_RESORT = {
  /** Room left behind each (a service lane off the avenue's sidewalk) and in front, before the promenade. */
  back: 3,
  front: 3,
  gap: 4,
  /** The tower's depth (x) and its storey height. */
  tower: 11,
  storey: 3.2,
  /** The deck's wall: height, thickness, and the gate's width in its front. */
  wall: 1,
  thick: 0.3,
  gate: 4,
  /** The pool's margins: from the tower's face, from the front wall, and from the deck's ends. */
  poolBack: 2.2,
  poolFront: 3.2,
  poolEnds: 3.5,
} as const;

export interface DeckLounger {
  x: number;
  z: number;
  /** Turn about +Y; a lounger's head is its local -x. */
  yaw: number;
  /** Whether an umbrella stands beside it. */
  umbrella: boolean;
}

export interface IslaResort extends Area {
  name: string;
  storeys: number;
  /** The tower's front face (x); the deck runs from here to `east`. */
  towerEast: number;
  pool: Area;
  loungers: readonly DeckLounger[];
  /** Index into the client's palette. */
  colour: number;
}

export const ISLA_RESORT_NAMES = ['Hotel Marisol', 'Isla Bay Resort'] as const;

/** The row's ends (z): south of the boulevard's line (z -9, 24 m wide, and its sidewalks) to the south street's. */
const ROW_NORTH = 8;
const ROW_SOUTH = ISLA_ST_SOUTH + 2;

export const ISLA_RESORTS: readonly IslaResort[] = (() => {
  const n = ISLA_RESORT_NAMES.length;
  const length = (ROW_SOUTH - ROW_NORTH - (n - 1) * ISLA_RESORT.gap) / n;
  const storeys = [9, 7];
  return ISLA_RESORT_NAMES.map((name, i) => {
    const north = ROW_NORTH + i * (length + ISLA_RESORT.gap);
    const south = north + length;
    let edge = Infinity;
    for (let z = north; z <= south; z += 1) edge = Math.min(edge, promenadeEdgeX(z));
    const west = ISLA_AV_EAST + 5 + 3 + ISLA_RESORT.back;
    const east = edge - ISLA_RESORT.front;
    const towerEast = west + ISLA_RESORT.tower;
    const pool: Area = { west: towerEast + ISLA_RESORT.poolBack, east: east - ISLA_RESORT.poolFront, north: north + ISLA_RESORT.poolEnds, south: south - ISLA_RESORT.poolEnds };
    // Loungers in a row between the pool and the front wall, heads to the wall, an umbrella between every pair, and a
    // gap in the row at the gate.
    const loungers: DeckLounger[] = [];
    const x = pool.east + 0.25 + LOUNGER.length / 2;
    const mid = (north + south) / 2;
    let k = 0;
    for (let z = pool.north + 0.4; z <= pool.south - 0.4; z += LOUNGER.width + 0.55) {
      if (Math.abs(z - mid) < ISLA_RESORT.gate / 2 + 0.4) continue;
      loungers.push({ x, z, yaw: Math.PI, umbrella: k++ % 2 === 1 });
    }
    return { name, west, east, north, south, storeys: storeys[i % storeys.length]!, towerEast, pool, loungers, colour: i };
  });
})();

export const resortHeight = (r: IslaResort): number => r.storeys * ISLA_RESORT.storey;

export function resortTowerBox(r: IslaResort): StaticBox {
  const h = resortHeight(r);
  return { x: (r.west + r.towerEast) / 2, y: h / 2, z: (r.north + r.south) / 2, hx: (r.towerEast - r.west) / 2, hy: h / 2, hz: (r.south - r.north) / 2 };
}

/** The deck's walls: both ends, and the front either side of the gate. */
export function resortWallBoxes(r: IslaResort): StaticBox[] {
  const { wall: h, thick: t, gate } = ISLA_RESORT;
  const y = h / 2;
  const deck = r.east - r.towerEast;
  const mid = (r.north + r.south) / 2;
  const half = (r.south - r.north - gate) / 4;
  return [
    { x: r.towerEast + deck / 2, y, z: r.north + t / 2, hx: deck / 2, hy: h / 2, hz: t / 2 },
    { x: r.towerEast + deck / 2, y, z: r.south - t / 2, hx: deck / 2, hy: h / 2, hz: t / 2 },
    { x: r.east - t / 2, y, z: r.north + half, hx: t / 2, hy: h / 2, hz: half },
    { x: r.east - t / 2, y, z: mid + gate / 2 + half, hx: t / 2, hy: h / 2, hz: half },
  ];
}

export function islaResortStatics(): StaticBox[] {
  return ISLA_RESORTS.flatMap((r) => [resortTowerBox(r), ...resortWallBoxes(r)]);
}

export const ISLA_RESORTS_BOUNDS: Area = {
  west: Math.min(...ISLA_RESORTS.map((r) => r.west)),
  east: Math.max(...ISLA_RESORTS.map((r) => r.east)),
  north: Math.min(...ISLA_RESORTS.map((r) => r.north)),
  south: Math.max(...ISLA_RESORTS.map((r) => r.south)),
};
