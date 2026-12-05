import type { Land, Mooring } from './block';
import { boatSpec, JET_SKI, VehicleModel } from '../boat';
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

// ---------------------------------------------------------------------------------------------------------------
// The residents' dock

/**
 * The residents' dock off the south shore, facing East Quay across the water: a timber walk on piles from the grass
 * out over the beach to a T-head in water deep enough for a cruiser. Piled lands like the marina's (dock-view.ts
 * dresses them); the walk starts a few metres inside the coast so there is no gap at the sand.
 */
export const RESIDENTS_DOCK = { walkWest: 393.5, walkEast: 396.5, landward: -411, headNorth: -374, headSouth: -370, headWest: 380, headEast: 410 } as const;
export const RESIDENTS_DOCK_LANDS: readonly Land[] = [
  { name: 'Cayo Sereno dock', kind: 'land', piled: true, west: RESIDENTS_DOCK.walkWest, east: RESIDENTS_DOCK.walkEast, north: RESIDENTS_DOCK.landward, south: RESIDENTS_DOCK.headNorth },
  { name: 'Cayo Sereno dock head', kind: 'land', piled: true, west: RESIDENTS_DOCK.headWest, east: RESIDENTS_DOCK.headEast, north: RESIDENTS_DOCK.headNorth, south: RESIDENTS_DOCK.headSouth },
];

/** Water between a moored hull and the timber (m), as at the city's docks. */
const BERTH_GAP = 0.72;
const half = (model: number): number => boatSpec({ model }).halfWidth;

/**
 * The residents' boats, each port side to the timber, BERTH_GAP off it: a cruiser and a speedboat along the head's
 * south face (bow east), a RIB down the walk's west face (bow south) and two jet skis down its east face (bow north), out
 * near the head where the beach has fallen away.
 * Anyone who swims or sails out can take one, as at the estates' docks.
 */
export const RESIDENTS_BERTHS: readonly Mooring[] = [
  { x: 387, z: RESIDENTS_DOCK.headSouth + BERTH_GAP + half(VehicleModel.Paloma), yaw: -Math.PI / 2, model: VehicleModel.Paloma },
  { x: 403, z: RESIDENTS_DOCK.headSouth + BERTH_GAP + half(VehicleModel.Speedboat), yaw: -Math.PI / 2, model: VehicleModel.Speedboat },
  { x: RESIDENTS_DOCK.walkWest - BERTH_GAP - half(VehicleModel.Rib), z: RESIDENTS_DOCK.headNorth - 6.5, yaw: Math.PI, model: VehicleModel.Rib },
  { x: RESIDENTS_DOCK.walkEast + BERTH_GAP + JET_SKI.halfWidth, z: RESIDENTS_DOCK.headNorth - 3.5, yaw: 0, model: VehicleModel.JetSki },
  { x: RESIDENTS_DOCK.walkEast + BERTH_GAP + JET_SKI.halfWidth, z: RESIDENTS_DOCK.headNorth - 8, yaw: 0, model: VehicleModel.JetSki },
];

/** Every land the private island adds (after the crossing's, so nothing earlier moves its index). */
export const PRIVATE_ISLAND_LANDS: readonly Land[] = [PRIVATE_ISLAND, ...RESIDENTS_DOCK_LANDS];
