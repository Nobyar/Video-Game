import type { Land, Road } from './block';
import { regionCoast, type FarRegion } from './regions';

/**
 * Cayo Pilar: the island half way across the Isla Larga crossing, whose ground the highway passes over on piers
 * (docs/FORK-ROADMAP.md, "Mid-bridge island"). A natural island like Isla Larga (kind 'isle'): grass at street level
 * inside the coast and a beach all round shelving into the bay. About 550 m east-west and 330 m north-south, its west
 * shore 290 m out from the mainland's bayfront and its east shore 300 m short of Isla Larga.
 *
 * The highway crosses it high (isla-highway.ts lifts the deck over the island), so the island's streets pass under it:
 * a frontage street along each side of the highway, where the ramps come down, four avenues across the island, and a
 * street along the north and the south shore. Every end is a T or a corner into another, so traffic loops with no dead
 * end. The airport's drawbridge leaves from the island's south shore on the third avenue (AIRPORT_SPUR_X), which
 * carries on south over it.
 *
 * Kept clear: the debris-field dive site off the plateau's edge (x 292, z -205; the north-west shore stays 50 m from
 * its furthest containers, so their seabed is the deep's as before), Boomer Key and the Mudshark Tunnel's
 * portal island to the west, Cayo Hierro to the north (z -300 and beyond) and the airport island to the south.
 */

export const CAYO_PILAR_NAME = 'Cayo Pilar';

/** The crossing's centre line (z), as isla-larga.ts CROSSING_Z: the highway runs over the island along it. */
const CROSSING = -9;

/**
 * The coast's corners, before the seeded splits make it wander. The edge leaving a point with a third value has that
 * roughness: the south shore where the airport's drawbridge lands (x 650..720) stays straight.
 */
const DRAWN: readonly (readonly [number, number] | readonly [number, number, number])[] = [
  [358, -100], [395, -126], [440, -150], [500, -166], [580, -172], [680, -170], [780, -162], [840, -142], [868, -102], [880, -40],
  [883, 20], [876, 80], [856, 126], [812, 150], [722, 158, 0], [648, 158], [560, 152], [470, 146], [402, 132], [356, 98],
  [336, 42], [331, -20], [340, -80],
];

/** The island's shoreline, closed, counter-clockwise in x/z, about 6 m between points. */
export const CAYO_PILAR_OUTLINE: readonly (readonly [number, number])[] = regionCoast(
  { outline: DRAWN, rough: 0.05, seed: 0x9_11a } as unknown as FarRegion,
  6,
);

const xs = CAYO_PILAR_OUTLINE.map((p) => p[0]);
const zs = CAYO_PILAR_OUTLINE.map((p) => p[1]);

/** The island as a land: an isle, its bounds the outline's box. */
export const CAYO_PILAR: Land = {
  name: CAYO_PILAR_NAME,
  kind: 'isle',
  west: Math.min(...xs),
  east: Math.max(...xs),
  north: Math.min(...zs),
  south: Math.max(...zs),
  outline: CAYO_PILAR_OUTLINE,
};

/** Every street on the island is a 10 m two-laner. */
export const PILAR_STREET_WIDTH = 10;
/** The streets along the shores (z). */
export const PILAR_ST_NORTH = -120;
export const PILAR_ST_SOUTH = 105;
/**
 * The frontage streets either side of the highway (z): far enough out from the deck's edges (z -24 and 6) to leave
 * room beside it for the ramps that come down onto them.
 */
export const PILAR_FRONTAGE_NORTH = CROSSING - 38;
export const PILAR_FRONTAGE_SOUTH = CROSSING + 38;
/** The avenues across the island (x), west to east. The third is the airport's: it carries on over the drawbridge. */
export const PILAR_AVENUES: readonly number[] = [425, 550, 680, 805];
/** The short streets closing the frontage streets' ends, under the highway (x). */
export const PILAR_END_WEST = 362;
export const PILAR_END_EAST = 852;

const W = PILAR_STREET_WIDTH;
const H = W / 2;
const [AV1, , , AV4] = PILAR_AVENUES as [number, number, number, number];
export const CAYO_PILAR_ROADS: readonly Road[] = [
  // The frontage streets, the island's spine either side of the highway, from end street to end street.
  { axis: 'ew', at: PILAR_FRONTAGE_NORTH, width: W, from: PILAR_END_WEST - H, to: PILAR_END_EAST + H },
  { axis: 'ew', at: PILAR_FRONTAGE_SOUTH, width: W, from: PILAR_END_WEST - H, to: PILAR_END_EAST + H },
  // The end streets join them under the highway.
  { axis: 'ns', at: PILAR_END_WEST, width: W, from: PILAR_FRONTAGE_NORTH - H, to: PILAR_FRONTAGE_SOUTH + H, underpass: true },
  { axis: 'ns', at: PILAR_END_EAST, width: W, from: PILAR_FRONTAGE_NORTH - H, to: PILAR_FRONTAGE_SOUTH + H, underpass: true },
  // The shore streets, between the outer avenues.
  { axis: 'ew', at: PILAR_ST_NORTH, width: W, from: AV1 - H, to: AV4 + H },
  { axis: 'ew', at: PILAR_ST_SOUTH, width: W, from: AV1 - H, to: AV4 + H },
  // The avenues, shore street to shore street, under the highway.
  ...PILAR_AVENUES.map((x): Road => ({ axis: 'ns', at: x, width: W, from: PILAR_ST_NORTH - H, to: PILAR_ST_SOUTH + H, underpass: true })),
];

/** The strip under the highway's deck (z), parapet to parapet: the streets cross it, and the camp lives in it. */
export const UNDER_DECK = { north: CROSSING - 15.05, south: CROSSING + 15.05 } as const;

/** Every land and road the island adds (after the others, so nothing earlier moves its index). */
export const CAYO_PILAR_LANDS: readonly Land[] = [CAYO_PILAR];
