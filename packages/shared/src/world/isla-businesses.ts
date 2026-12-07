import type { StaticBox } from '../casino/geometry';
import { frontageLots, ISLA_DOWNTOWN, islaHash, type Lot } from './isla-districts';

/**
 * Isla Larga's businesses (docs/FORK-ROADMAP.md, A3): downtown, inside the first grid, a row of shops and offices
 * built up to the sidewalk along the boulevard, the grid's streets and the avenues. Each has a glass shopfront under a
 * striped awning with its name on a board above, and one to four floors over it. The names are the island's own.
 *
 * Each body is a collider (islaBusinessStatics), so the server, prediction and bullets agree on it; the client draws
 * the same box with its shopfront, sign and floors (client isla-businesses-view.ts).
 */
export const ISLA_BUSINESS = {
  /** Frontage and depth of a building, and the gap between neighbours (a service passage). */
  width: 14,
  depth: 14,
  gap: 1.5,
  clearance: 1,
  /** The shop floor's height, and each floor's over it. */
  ground: 4.4,
  floor: 3.4,
} as const;

/** The island's shops and offices, in the order they're handed out to the lots. */
export const ISLA_BUSINESS_NAMES: readonly string[] = [
  'Isla Market',
  'Marea Surf Shop',
  'Sol Pharmacy',
  'Palm Hardware',
  'Cayo Books',
  'Flamingo Florist',
  'Larga Barbers',
  'Pelican Cycles',
  'Azul Opticians',
  'Seagrape Boutique',
  'Tide Laundry',
  'Palmetto Realty',
  'Blue Heron Insurance',
  'Coral Electronics',
  'Brisa Dive Center',
  'Mango Bakery',
  'Sandpiper Toys',
  'Lighthouse Print',
  'Breeze Fitness',
  'Shell & Pearl Jewelers',
  'Island Pet Supply',
  'Harbor Bank',
  'Sunrise Dental',
  'Manatee Music',
];

export interface IslaBusiness extends Lot {
  id: number;
  name: string;
  /** Floors over the shop floor (0..3). */
  floors: number;
  /** Index into the client's facade palette, and its awning's. */
  colour: number;
  awning: number;
  /** The body's height (ground to the roof slab). */
  height: number;
}

const SEED = 0x15_a3;

/** Every business downtown, in street order. */
export const ISLA_BUSINESSES: readonly IslaBusiness[] = frontageLots({
  width: ISLA_BUSINESS.width,
  depth: ISLA_BUSINESS.depth,
  gap: ISLA_BUSINESS.gap,
  clearance: ISLA_BUSINESS.clearance,
  setback: 0,
  within: [ISLA_DOWNTOWN],
  avoid: [],
}).map((lot, id): IslaBusiness => {
  const floors = Math.floor(islaHash(SEED, id * 3) * 4);
  return {
    ...lot,
    id,
    name: ISLA_BUSINESS_NAMES[id % ISLA_BUSINESS_NAMES.length]!,
    floors,
    colour: Math.floor(islaHash(SEED, id * 3 + 1) * 8),
    awning: Math.floor(islaHash(SEED, id * 3 + 2) * 6),
    height: ISLA_BUSINESS.ground + floors * ISLA_BUSINESS.floor,
  };
});

/** A business's body, as one box. */
export function businessBox(b: IslaBusiness): StaticBox {
  return { x: (b.west + b.east) / 2, y: b.height / 2, z: (b.north + b.south) / 2, hx: (b.east - b.west) / 2, hy: b.height / 2, hz: (b.south - b.north) / 2 };
}

export function islaBusinessStatics(): StaticBox[] {
  return ISLA_BUSINESSES.map(businessBox);
}

/** The businesses' bounds on the ground (for the client's draw range and the tests). */
export const ISLA_BUSINESSES_BOUNDS = {
  west: Math.min(...ISLA_BUSINESSES.map((b) => b.west)),
  east: Math.max(...ISLA_BUSINESSES.map((b) => b.east)),
  north: Math.min(...ISLA_BUSINESSES.map((b) => b.north)),
  south: Math.max(...ISLA_BUSINESSES.map((b) => b.south)),
} as const;
