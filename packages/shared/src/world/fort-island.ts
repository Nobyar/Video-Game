import type { Land, Road } from './block';
import { AVENUES_X, MAINLAND_BOUNDS, ROAD_WIDTH, STREETS_Z } from './mainland';
import { regionCoast, type FarRegion } from './regions';

/**
 * Boomer Key: a small island in the bay east of the mainland, north of the Isla Larga highway, that carries Fort Boomer,
 * a five-sided brick fort inside a moat. One road bridge, the Boomer Key Bridge, joins it to the mainland: the mainland's
 * north street (z -45) carries on east over it from avenue 32, across the promenade, and ends on the island in a
 * turning circle at the fort's gate.
 *
 * A natural island like Isla Larga and Cayo Sereno (kind 'isle'): grass at street level inside the coast and a beach all
 * round shelving into the bay. Unlike them it stands on the plateau, so its beach (BEACH_REACH, 37 m) stays short of
 * the plateau's east edge (x 270) and of every other shore. The coast's west edge, where the bridge lands, is straight.
 *
 * The fort and its moat (a later piece) are placed from FORT_CENTRE, so they follow the island if it moves.
 */

export const FORT_ISLAND_NAME = 'Boomer Key';
export const FORT_NAME = 'Fort Boomer';

/** The street the bridge carries: the mainland's north street. */
export const FORT_ROAD_Z = STREETS_Z[0]!;

/** The bridge: a bascule like the military island's, 90 m long and 20 m wide, from the promenade to the island. */
export const FORT_BRIDGE: Land = {
  name: 'Boomer Key Bridge',
  kind: 'bridge',
  west: MAINLAND_BOUNDS.east,
  east: MAINLAND_BOUNDS.east + 90,
  north: FORT_ROAD_Z - 10,
  south: FORT_ROAD_Z + 10,
};

/** The island's west shore, where the bridge lands (x). */
export const FORT_ISLAND_WEST = FORT_BRIDGE.east;

/** The fort's middle (its parade ground), and the map marker. */
export const FORT_CENTRE = { x: 178, z: -94 } as const;

/**
 * The coast's corners, before the seeded splits make it wander. The edge leaving a point with a third value has that
 * roughness: the bridge's landing (x 133, z -64..-27) stays straight, and the south shore along the road wanders little.
 */
const DRAWN: readonly (readonly [number, number] | readonly [number, number, number])[] = [
  [FORT_ISLAND_WEST, -27, 0], [FORT_ISLAND_WEST, -64], [136, -100], [147, -127], [166, -147], [190, -152], [211, -141],
  [220, -113], [221, -80], [218, -52], [204, -32, 0.02], [182, -26, 0.02], [157, -24, 0.02],
];

/** The island's shoreline, closed, counter-clockwise in x/z, about 4 m between points. */
export const FORT_ISLAND_OUTLINE: readonly (readonly [number, number])[] = regionCoast(
  { outline: DRAWN, rough: 0.04, seed: 0xb0_0e } as unknown as FarRegion,
  4,
);

const xs = FORT_ISLAND_OUTLINE.map((p) => p[0]);
const zs = FORT_ISLAND_OUTLINE.map((p) => p[1]);

/** The island as a land: an isle, its bounds the outline's box. */
export const FORT_ISLAND: Land = {
  name: FORT_ISLAND_NAME,
  kind: 'isle',
  west: Math.min(...xs),
  east: Math.max(...xs),
  north: Math.min(...zs),
  south: Math.max(...zs),
  outline: FORT_ISLAND_OUTLINE,
};

/** Where the road's turning circle ends (x): south of the fort's gate. */
export const FORT_ROAD_END = FORT_CENTRE.x + 5;

/**
 * The road to the fort: from avenue 32's crossing (as the military spine's two halves overlap theirs, the mainland's
 * street keeps its own end at the avenue's far kerb) east over the bridge to a turning circle on the island. A dead
 * end, so the city's traffic never turns onto it; marked a highway (as the airport island's roads are) so it doesn't
 * count toward the city's traffic either, which stays sized and seeded as it was.
 */
export const FORT_ROAD: Road = {
  axis: 'ew',
  at: FORT_ROAD_Z,
  width: ROAD_WIDTH,
  from: AVENUES_X[AVENUES_X.length - 1]! - ROAD_WIDTH / 2,
  to: FORT_ROAD_END,
  culDeSac: 'to',
  highway: true,
};

/** Every land the fort island adds (after the others, so nothing earlier moves its index). */
export const FORT_ISLAND_LANDS: readonly Land[] = [FORT_BRIDGE, FORT_ISLAND];
export const FORT_ISLAND_ROADS: readonly Road[] = [FORT_ROAD];
