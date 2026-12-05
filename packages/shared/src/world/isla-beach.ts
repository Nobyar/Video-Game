import type { StaticBox } from '../casino/geometry';
import type { BeachSet } from '../leisure/beach';
import { ISLA_LARGA, ISLA_OUTLINE, ISLA_X } from './isla-larga';
import { ISLA_AIRPORT_ROAD_CLEAR } from './isla-sports';
import { islaHash, inland } from './isla-districts';

/**
 * Isla Larga's beach furniture (docs/FORK-ROADMAP.md, A5): umbrella sets (an umbrella between two loungers, as on
 * Harbor Key) along the dry sand of the east beach, where the boardwalk will run, and the south beach below the
 * sports park, their feet to the sea; and three lifeguard stands looking out over them.
 *
 * The loungers and umbrellas are knockable props (props.ts knockableProps, after Harbor Key's), so a car sends them
 * flying as it does on the mainland. The lifeguard stands' huts are colliders (islaBeachStatics); you can walk under
 * them between the legs.
 */

/** How far inland of the coast the sets' umbrellas stand (m): on the dry sand, which runs 9 m in. */
export const ISLA_SETS_INLAND = 4.5;
/** Spacing along the shore between sets (m). */
export const ISLA_SETS_STEP = 7;

/**
 * The stretches of coast that get furniture: the east beach and the south beach (by the coast points' position). The
 * south beach leaves the airport road's landing (ISLA_AIRPORT_ROAD_CLEAR, with 3 m for a set's spread) bare.
 */
const onEastBeach = (x: number, z: number): boolean => x > ISLA_X + 212 && z > -75 && z < 60;
const onAirportRoad = (x: number): boolean => x > ISLA_AIRPORT_ROAD_CLEAR.west - 3 && x < ISLA_AIRPORT_ROAD_CLEAR.east + 3;
const onSouthBeach = (x: number, z: number): boolean => z > 115 && x > ISLA_X + 77 && x < ISLA_X + 207 && !onAirportRoad(x);

/** A point `d` m inland of the coast at outline index i, and the outward normal there. */
function shorePoint(i: number, d: number): { x: number; z: number; nx: number; nz: number } {
  const n = ISLA_OUTLINE.length;
  const [ax, az] = ISLA_OUTLINE[(i - 2 + n) % n]!;
  const [bx, bz] = ISLA_OUTLINE[(i + 2) % n]!;
  const len = Math.hypot(bx - ax, bz - az);
  // Outward normal of a counter-clockwise outline (x/z, z south): right of the direction of travel.
  const [nx, nz] = [(bz - az) / len, -(bx - ax) / len];
  const [px, pz] = ISLA_OUTLINE[i]!;
  return { x: px - nx * d, z: pz - nz * d, nx, nz };
}

function islaSets(): BeachSet[] {
  const out: BeachSet[] = [];
  let since = Infinity;
  let last: [number, number] | null = null;
  let k = 0;
  ISLA_OUTLINE.forEach(([x, z], i) => {
    if (last) since += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    if (!(onEastBeach(x, z) || onSouthBeach(x, z))) {
      since = Infinity;
      return;
    }
    if (since < ISLA_SETS_STEP) return;
    since = 0;
    k++;
    // Some places left empty, so the line doesn't read as a ruled row.
    if (islaHash(0x15_a5, k) < 0.18) return;
    const p = shorePoint(i, ISLA_SETS_INLAND + (islaHash(0x15_a5, k + 500) - 0.5));
    // A lounger's feet (its +x) point out to sea: local +x turns to (cos yaw, -sin yaw).
    const yaw = Math.atan2(-p.nz, p.nx) + (islaHash(0x15_a5, k + 900) - 0.5) * 0.14;
    out.push({ x: p.x, z: p.z, colour: Math.floor(islaHash(0x15_a5, k + 1300) * 4), yaw });
  });
  return out.filter((s) => inland(s.x, s.z) > 2.5);
}


/** A lifeguard stand: a hut on four legs over a deck, with a ramp up from behind, facing the sea. */
export const LIFEGUARD_STAND = { width: 2.6, depth: 2.4, deck: 1.8, hut: 2.3, legs: 0.15, ramp: 4 } as const;

export interface LifeguardStand {
  x: number;
  z: number;
  /** Which way it looks (radians, like a lounger's yaw: its front, local +x, turns to (cos, -sin)). */
  yaw: number;
}

/** Three stands: the east beach's north and south ends, and the middle of the south beach. */
export const LIFEGUARD_STANDS: readonly LifeguardStand[] = (() => {
  const picks: LifeguardStand[] = [];
  const wanted = [
    (x: number, z: number) => onEastBeach(x, z) && z < -40,
    (x: number, z: number) => onEastBeach(x, z) && z > 30,
    (x: number, z: number) => onSouthBeach(x, z) && x > ISLA_X + 132,
  ];
  for (const want of wanted) {
    const i = ISLA_OUTLINE.findIndex(([x, z]) => want(x, z));
    const p = shorePoint(i, 6.5);
    picks.push({ x: p.x, z: p.z, yaw: Math.atan2(-p.nz, p.nx) });
  }
  return picks;
})();

/** A stand's hut and deck as one solid, turned to its yaw (the legs and ramp are open). */
/** Every umbrella set on Isla's beaches, clear of the lifeguard stands. */
export const ISLA_BEACH_SETS: readonly BeachSet[] = islaSets().filter((s) => LIFEGUARD_STANDS.every((g) => Math.hypot(s.x - g.x, s.z - g.z) > 5));

export function lifeguardBox(s: LifeguardStand): StaticBox {
  const { width, depth, deck, hut } = LIFEGUARD_STAND;
  return { x: s.x, y: deck + hut / 2, z: s.z, hx: depth / 2, hy: hut / 2, hz: width / 2, ry: s.yaw };
}

export function islaBeachStatics(): StaticBox[] {
  return LIFEGUARD_STANDS.map(lifeguardBox);
}

/** The beaches' furniture bounds (the island's, for the client's draw range). */
export const ISLA_BEACH_BOUNDS = { west: ISLA_LARGA.west, east: ISLA_LARGA.east, north: ISLA_LARGA.north, south: ISLA_LARGA.south } as const;
