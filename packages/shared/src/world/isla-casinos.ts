import type { StaticBox } from '../casino/geometry';
import { ISLA_AV_EAST, ISLA_ST_NORTH } from './isla-larga';
import { promenadeEdgeX } from './isla-boardwalk';
import type { Area } from './isla-districts';

/**
 * Isla Larga's boardwalk casinos (docs/FORK-ROADMAP.md, A8): a row of casino buildings on the north half of the east
 * shore, between the east avenue's sidewalk and the promenade, each facing the boardwalk with a lit marquee over its
 * doors and its name in lights on a sign above. The names are the island's own.
 *
 * These are facades: each body is one collider (islaCasinoStatics). The roadmap's walk-in casino stays with the
 * mainland's floor for now: its games and tables are fixed to that building (casino/geometry.ts).
 */
export const ISLA_CASINO = {
  /** Room left behind each one, between it and the avenue's sidewalk (a service lane), and in front, to the promenade. */
  back: 3,
  front: 3,
  /** The gap between neighbours. */
  gap: 4,
} as const;

export interface IslaCasino extends Area {
  name: string;
  /** Roof height, and the colours of its lights (index into the client's palette). */
  height: number;
  lights: number;
}

/** The row's north and south ends (z): from the grid's north street's line to short of the boulevard's. */
const ROW_NORTH = ISLA_ST_NORTH + 1;
const ROW_SOUTH = -14;

export const ISLA_CASINO_NAMES = ['Golden Tide Casino', 'Lucky Pelican', 'Coral Crown Casino'] as const;

export const ISLA_CASINOS: readonly IslaCasino[] = (() => {
  const n = ISLA_CASINO_NAMES.length;
  const width = (ROW_SOUTH - ROW_NORTH - (n - 1) * ISLA_CASINO.gap) / n;
  const heights = [16, 12, 14];
  return ISLA_CASINO_NAMES.map((name, i) => {
    const north = ROW_NORTH + i * (width + ISLA_CASINO.gap);
    const south = north + width;
    // The front stands back from the promenade's land edge wherever along the lot it comes nearest.
    let edge = Infinity;
    for (let z = north; z <= south; z += 1) edge = Math.min(edge, promenadeEdgeX(z));
    return { name, west: ISLA_AV_EAST + 5 + 3 + ISLA_CASINO.back, east: edge - ISLA_CASINO.front, north, south, height: heights[i % heights.length]!, lights: i };
  });
})();

export function casinoBox(c: IslaCasino): StaticBox {
  return { x: (c.west + c.east) / 2, y: c.height / 2, z: (c.north + c.south) / 2, hx: (c.east - c.west) / 2, hy: c.height / 2, hz: (c.south - c.north) / 2 };
}

export function islaCasinoStatics(): StaticBox[] {
  return ISLA_CASINOS.map(casinoBox);
}

export const ISLA_CASINOS_BOUNDS: Area = {
  west: Math.min(...ISLA_CASINOS.map((c) => c.west)),
  east: Math.max(...ISLA_CASINOS.map((c) => c.east)),
  north: Math.min(...ISLA_CASINOS.map((c) => c.north)),
  south: Math.max(...ISLA_CASINOS.map((c) => c.south)),
};
