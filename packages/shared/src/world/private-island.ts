import type { Land, Mooring, Pose } from './block';
import type { StaticBox } from '../casino/geometry';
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

// ---------------------------------------------------------------------------------------------------------------
// The site plan and its cart paths

/**
 * Where the resort's parts stand on the island, laid out round the courtyard garden in the middle: the main building
 * north of it, the casino east, the open-air stage and dance floor west, and the dock path south. The beach houses sit
 * on the grass's edge facing the sea. Every later piece reads its place from here.
 */
export const COURTYARD = { x: 402, z: -466, r: 12 } as const;
/** The cart ring round the courtyard (its centre line's radius) and every cart path's width (m). */
export const CART_RING_RADIUS = 20;
export const CART_PATH_WIDTH = 2.6;

/** A cart path: a polyline of points in x/z, closed when `loop`. */
export interface CartPath {
  points: readonly (readonly [number, number])[];
  loop?: boolean;
}

const ringPoint = (deg: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [COURTYARD.x + Math.sin(a) * CART_RING_RADIUS, COURTYARD.z + Math.cos(a) * CART_RING_RADIUS];
};

/**
 * The cart paths: a ring round the courtyard, a spoke down to the residents' dock, spokes west to the dance floor and
 * east to the casino, and branches off them past the beach houses, the south-east one carrying on up the east shore.
 * (Angles round the ring are from south, +z, turning toward +x.)
 */
export const CART_PATHS: readonly CartPath[] = [
  { points: Array.from({ length: 32 }, (_, i) => ringPoint((i * 360) / 32)), loop: true },
  // South to the dock: down from the ring to the walk's landward end.
  { points: [ringPoint(0), [COURTYARD.x, -432], [398, -418], [(RESIDENTS_DOCK.walkWest + RESIDENTS_DOCK.walkEast) / 2, RESIDENTS_DOCK.landward + 1]] },
  // West to the dance floor, east to the casino's door.
  { points: [ringPoint(270), [374, COURTYARD.z]] },
  { points: [ringPoint(90), [432, COURTYARD.z]] },
  // South-west and south-east past the beach houses, off the dock path.
  { points: [[COURTYARD.x, -432], [380, -436], [362, -447]] },
  { points: [[COURTYARD.x, -432], [426, -435], [446, -446], [458, -462], [462, -478]] },
  // North-west and north-east round the main building to the houses beyond it.
  { points: [ringPoint(225), [372, -494]] },
  { points: [ringPoint(135), [436, -496]] },
];

// ---------------------------------------------------------------------------------------------------------------
// The golf carts and their garage

/**
 * The cart garage by the dock path, a few steps from where the walk comes ashore: a white timber shed open to the
 * west, toward the path, with room for two carts side by side. Its back and side walls and its roof are colliders.
 */
export const CART_GARAGE = { west: 406, east: 416, north: -428, south: -419, height: 2.7, wall: 0.2, roof: 0.18 } as const;

/** The garage's solids: the back (east) wall, the north and south walls, and the roof. */
export function cartGarageStatics(): StaticBox[] {
  const g = CART_GARAGE;
  const midX = (g.west + g.east) / 2;
  const midZ = (g.north + g.south) / 2;
  const hx = (g.east - g.west) / 2;
  const hz = (g.south - g.north) / 2;
  return [
    { x: g.east - g.wall / 2, y: g.height / 2, z: midZ, hx: g.wall / 2, hy: g.height / 2, hz },
    { x: midX, y: g.height / 2, z: g.north + g.wall / 2, hx, hy: g.height / 2, hz: g.wall / 2 },
    { x: midX, y: g.height / 2, z: g.south - g.wall / 2, hx, hy: g.height / 2, hz: g.wall / 2 },
    { x: midX, y: g.height + g.roof / 2, z: midZ, hx: hx + 0.3, hy: g.roof / 2, hz: hz + 0.3 },
  ];
}

/** The two golf carts (VehicleModel.GolfCart, golf-cart.ts) parked in the garage, noses out to the west. */
export const GOLF_CART_SPOTS: readonly (Pose & { model: number })[] = [-1, 1].map((k) => ({
  x: (CART_GARAGE.west + CART_GARAGE.east) / 2 + 0.6,
  z: (CART_GARAGE.north + CART_GARAGE.south) / 2 + k * 2.2,
  yaw: Math.PI / 2,
  model: VehicleModel.GolfCart,
}));
