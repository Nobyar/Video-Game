import type { StaticBox } from '../casino/geometry';
import { ISLA_LARGA } from './isla-larga';
import { frontageLots, ISLA_ANYWHERE, ISLA_DOWNTOWN, ISLA_EAST_SHORE, ISLA_LANDING, ISLA_SPORTS, islaHash, type Lot } from './isla-districts';
import type { Facing } from './venues';

/**
 * Isla Larga's homes (docs/FORK-ROADMAP.md, A2): detached houses along the neighbourhood streets round downtown, each
 * on its own lot behind a front yard, one or two storeys, in the bay's stucco colours under a tiled hip roof or a flat
 * roof behind a parapet. Lots are cut along the streets' frontages (isla-districts.ts), so the houses follow the
 * streets if those move.
 *
 * The house's body is a collider (islaHomeStatics), so the server, prediction and bullets agree on it; the client draws
 * the same box with its roof, windows, door and yard (client isla-homes-view.ts). The roof above the body and the
 * yard's low wall are drawn only.
 */
export const ISLA_HOME = {
  /** Frontage and depth of a house, its front yard, and the gap between neighbours. */
  width: 10,
  depth: 10,
  setback: 3,
  gap: 3,
  /** Least room between houses back to back or round a corner. */
  clearance: 1.5,
  /** One storey's height, and the plinth the ground floor stands on. */
  storey: 3.2,
  plinth: 0.3,
} as const;

export interface IslaHome extends Lot {
  id: number;
  storeys: 1 | 2;
  /** 'hip': a tiled hip roof; 'flat': a flat roof behind a parapet. */
  roof: 'hip' | 'flat';
  /** Index into the client's stucco palette. */
  colour: number;
  /** The body's height (ground to the eaves or the roof slab). */
  height: number;
}

const SEED = 0x15_a2;

function homeOf(lot: Lot, id: number): IslaHome {
  const storeys = islaHash(SEED, id * 3) < 0.55 ? 2 : 1;
  const roof = islaHash(SEED, id * 3 + 1) < 0.6 ? 'hip' : 'flat';
  const colour = Math.floor(islaHash(SEED, id * 3 + 2) * 8);
  return { ...lot, id, storeys, roof, colour, height: ISLA_HOME.plinth + storeys * ISLA_HOME.storey };
}

/** Every home on the island, in street order. */
export const ISLA_HOMES: readonly IslaHome[] = frontageLots({
  width: ISLA_HOME.width,
  depth: ISLA_HOME.depth,
  gap: ISLA_HOME.gap,
  clearance: ISLA_HOME.clearance,
  setback: ISLA_HOME.setback,
  within: [ISLA_ANYWHERE],
  avoid: [ISLA_DOWNTOWN, ISLA_SPORTS, ISLA_EAST_SHORE, ISLA_LANDING],
}).map(homeOf);

/** Whether the layout has Isla Larga (and so its homes). */
export const hasIsla = (lands: readonly { name: string }[]): boolean => lands.some((l) => l.name === ISLA_LARGA.name);

/** A home's front door: the middle of its front wall, and the outward direction it faces (unit x, z). */
export function homeFront(h: IslaHome): { x: number; z: number; nx: number; nz: number } {
  const cx = (h.west + h.east) / 2;
  const cz = (h.north + h.south) / 2;
  const n: Record<Facing, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  const [nx, nz] = n[h.facing];
  return { x: h.facing === 'e' ? h.east : h.facing === 'w' ? h.west : cx, z: h.facing === 'n' ? h.north : h.facing === 's' ? h.south : cz, nx, nz };
}

/** A home's body, as one box. */
export function homeBox(h: IslaHome): StaticBox {
  return { x: (h.west + h.east) / 2, y: h.height / 2, z: (h.north + h.south) / 2, hx: (h.east - h.west) / 2, hy: h.height / 2, hz: (h.south - h.north) / 2 };
}

/** Every home's solids. */
export function islaHomeStatics(): StaticBox[] {
  return ISLA_HOMES.map(homeBox);
}

/** The homes' bounds on the ground (for the client's draw range and the tests). */
export const ISLA_HOMES_BOUNDS = {
  west: Math.min(...ISLA_HOMES.map((h) => h.west)),
  east: Math.max(...ISLA_HOMES.map((h) => h.east)),
  north: Math.min(...ISLA_HOMES.map((h) => h.north)),
  south: Math.max(...ISLA_HOMES.map((h) => h.south)),
} as const;
