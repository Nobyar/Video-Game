import type { Land } from './block';
import { regionCoast, type FarRegion } from './regions';

/**
 * Cayo Sereno: a private resort island with no bridge, reached only by boat (docs/FORK-ROADMAP.md, line C). It lies in
 * deep water off the plateau's east reef wall, about 250 m east of East Quay, with the wall to its west. A natural
 * island like Isla Larga (kind 'isle'): grass at street level inside the coast and a beach all round shelving into
 * the sea.
 *
 * The island's later pieces (docks, cart paths, houses, the main building, the casino) are placed from the constants
 * here, so they follow it if it moves.
 */

export const PRIVATE_ISLAND_NAME = 'Cayo Sereno';

/** The island's middle: the courtyard garden's centre and the map marker. */
export const PRIVATE_ISLAND_CENTRE = { x: 402, z: -469 } as const;

/** The coast's corners, before the seeded splits make it wander. */
const DRAWN: readonly (readonly [number, number])[] = [
  [330, -466], [337, -500], [358, -523], [394, -534], [432, -529], [461, -510], [476, -477], [473, -442], [454, -418],
  [419, -406], [381, -408], [351, -421], [334, -441],
];

/** The island's shoreline, closed, counter-clockwise in x/z, about 5 m between points. */
export const PRIVATE_ISLAND_OUTLINE: readonly (readonly [number, number])[] = regionCoast(
  { outline: DRAWN, rough: 0.05, seed: 0xc5_e1 } as unknown as FarRegion,
  5,
);

const xs = PRIVATE_ISLAND_OUTLINE.map((p) => p[0]);
const zs = PRIVATE_ISLAND_OUTLINE.map((p) => p[1]);

/** The island as a land: an isle, its bounds the outline's box. */
export const PRIVATE_ISLAND: Land = {
  name: PRIVATE_ISLAND_NAME,
  kind: 'isle',
  west: Math.min(...xs),
  east: Math.max(...xs),
  north: Math.min(...zs),
  south: Math.max(...zs),
  outline: PRIVATE_ISLAND_OUTLINE,
};

/** Every land the private island adds (after the crossing's, so nothing earlier moves its index). */
export const PRIVATE_ISLAND_LANDS: readonly Land[] = [PRIVATE_ISLAND];
