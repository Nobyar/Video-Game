import type { Land, Mooring, Pose } from './block';
import { BLACKJACK_TABLE, ROULETTE_TABLE, type CasinoVenue, type StaticBox } from '../casino/geometry';
import { boatSpec, JET_SKI, VehicleModel } from '../boat';
import { isleGridLine } from '../viaduct-physics';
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

/** The outline's box: the island's bounds. */
const BOUNDS = { west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) } as const;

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

// ---------------------------------------------------------------------------------------------------------------
// The beach houses

/** A beach house: its middle, its size (x by z), and which way its glass front and deck face (out to the sea). */
export interface BeachHouse {
  id: string;
  x: number;
  z: number;
  w: number;
  d: number;
  face: 'n' | 's' | 'e' | 'w';
}

/** Wall height and the roof slab's top and overhang (m); the deck's depth out from the front. */
export const BEACH_HOUSE_WALL = 3.6;
export const BEACH_HOUSE_ROOF = 4.0;
export const BEACH_HOUSE_EAVE = 0.7;
export const BEACH_HOUSE_DECK = 2.6;

/** The side of the house nearest the sea, from the island's middle out. */
const facing = (x: number, z: number): BeachHouse['face'] => {
  const dx = x - COURTYARD.x;
  const dz = z - COURTYARD.z;
  return Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : dz > 0 ? 's' : 'n';
};

/**
 * Six single-storey beach houses round the island on the grass's edge, each a white box with a flat roof oversailing
 * a glass front and a timber deck toward the sea: two south-west, two south-east by the dock, and one either side of
 * the main building to the north. Solid from outside (no walk-in yet).
 */
export const BEACH_HOUSES: readonly BeachHouse[] = (
  [
    ['house-sw', 355, -440],
    ['house-s', 372, -429],
    ['house-se', 428, -426],
    ['house-e', 448, -436],
    ['house-nw', 359, -497],
    ['house-ne', 443, -500],
  ] as const
).map(([id, x, z]) => ({ id, x, z, w: 10, d: 8, face: facing(x, z) }));

/** A house's solids: its body, and the roof slab over it with the eaves. */
export function beachHouseStatics(h: BeachHouse): StaticBox[] {
  return [
    { x: h.x, y: BEACH_HOUSE_WALL / 2, z: h.z, hx: h.w / 2, hy: BEACH_HOUSE_WALL / 2, hz: h.d / 2 },
    { x: h.x, y: (BEACH_HOUSE_WALL + BEACH_HOUSE_ROOF) / 2, z: h.z, hx: h.w / 2 + BEACH_HOUSE_EAVE, hy: (BEACH_HOUSE_ROOF - BEACH_HOUSE_WALL) / 2, hz: h.d / 2 + BEACH_HOUSE_EAVE },
  ];
}

/** The deck in front of a house's glass front: a rectangle (x0, x1, z0, z1). */
export function beachHouseDeck(h: BeachHouse): [number, number, number, number] {
  const [hw, hd, k] = [h.w / 2, h.d / 2, BEACH_HOUSE_DECK];
  if (h.face === 'n') return [h.x - hw, h.x + hw, h.z - hd - k, h.z - hd];
  if (h.face === 's') return [h.x - hw, h.x + hw, h.z + hd, h.z + hd + k];
  if (h.face === 'w') return [h.x - hw - k, h.x - hw, h.z - hd, h.z + hd];
  return [h.x + hw, h.x + hw + k, h.z - hd, h.z + hd];
}

/** Every solid on the island, for physics: the cart garage, the beach houses, the pools' rims, the garden, the main building and the stage. */
export function privateIslandStatics(): StaticBox[] {
  return [...cartGarageStatics(), ...BEACH_HOUSES.flatMap(beachHouseStatics), ...HOUSE_POOLS.flatMap(housePoolRim), ...gardenStatics(), ...mainBuildingStatics(), ...danceStageStatics(), ...islandBarStatics(), ...islandCasinoStatics(), ...islandCasinoTableStatics(), ...superyachtStatics(), ...gangwayStatics()];
}

// ---------------------------------------------------------------------------------------------------------------
// The houses' pools

/** A pool's water surface and its deep end's floor (m), and the treads down into it at one end. */
export const HOUSE_POOL_SURFACE = -0.15;
export const HOUSE_POOL_FLOOR = -1.45;
const TREADS = [-0.35, -0.7, -1.05] as const;
const TREAD_RUN = 0.5;
/** The stone rim round a pool (m wide), over the heightfield's drop into the pit. */
export const HOUSE_POOL_RIM = 2;

/**
 * A house's pool: a 4 by 6 m pit beside the house, its edges on the island heightfield's grid, its long side along the
 * house's side wall, treads down at the end nearest the house's front.
 */
export interface HousePool {
  house: string;
  west: number;
  east: number;
  north: number;
  south: number;
  floor: number;
  /** Which end the treads are at. */
  steps: 'n' | 's' | 'e' | 'w';
}

const pool = (house: string, cx: number, cz: number, w: number, d: number, steps: HousePool['steps']): HousePool => {
  const west = isleGridLine(BOUNDS, 'x', cx - w / 2);
  const north = isleGridLine(BOUNDS, 'z', cz - d / 2);
  return { house, west, east: west + w, north, south: north + d, floor: HOUSE_POOL_FLOOR, steps };
};

/** Four of the houses have a pool beside them (the south and east houses stand too near the shore and the paths). */
export const HOUSE_POOLS: readonly HousePool[] = [
  pool('house-sw', 355, -449, 6, 4, 'w'),
  pool('house-se', 438, -426, 4, 6, 's'),
  pool('house-nw', 359, -488, 6, 4, 'w'),
  pool('house-ne', 443, -491, 6, 4, 'e'),
];

/** The floor's height at (x, z) in a pool: down its treads from the steps' end, then the flat deep floor. */
export function housePoolFloor(p: HousePool, x: number, z: number): number {
  const s = p.steps === 'n' ? z - p.north : p.steps === 's' ? p.south - z : p.steps === 'w' ? x - p.west : p.east - x;
  const k = Math.floor(s / TREAD_RUN);
  return k < TREADS.length ? TREADS[Math.max(0, k)]! : p.floor;
}

/** A pool's floor as colliders: a band for each tread and one for the deep floor, from under the pit's floor up. */
export function housePoolFloors(p: HousePool): StaticBox[] {
  const bottom = p.floor - 0.5;
  const along = p.steps === 'n' || p.steps === 's';
  const len = along ? p.south - p.north : p.east - p.west;
  const bands = [...TREADS.map((top, i) => ({ from: i * TREAD_RUN, to: (i + 1) * TREAD_RUN, top })), { from: TREADS.length * TREAD_RUN, to: len, top: p.floor }];
  return bands.map(({ from, to, top }) => {
    // From the steps' end inward.
    const [a, b] = p.steps === 'n' || p.steps === 'w' ? [from, to] : [len - to, len - from];
    const [x0, x1, z0, z1] = along ? [p.west, p.east, p.north + a, p.north + b] : [p.west + a, p.west + b, p.north, p.south];
    return { x: (x0 + x1) / 2, y: (bottom + top) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (top - bottom) / 2, hz: (z1 - z0) / 2 };
  });
}

/** The stone rim round a pool, as colliders: four slabs over the heightfield's slope, their tops just over the grass. */
export const HOUSE_POOL_RIM_TOP = 0.06;
export function housePoolRim(p: HousePool): StaticBox[] {
  const r = HOUSE_POOL_RIM;
  const bottom = p.floor - 0.5;
  const y = (bottom + HOUSE_POOL_RIM_TOP) / 2;
  const hy = (HOUSE_POOL_RIM_TOP - bottom) / 2;
  const mx = (p.west + p.east) / 2;
  const mz = (p.north + p.south) / 2;
  return [
    { x: mx, y, z: p.north - r / 2, hx: (p.east - p.west) / 2 + r, hy, hz: r / 2 },
    { x: mx, y, z: p.south + r / 2, hx: (p.east - p.west) / 2 + r, hy, hz: r / 2 },
    { x: p.west - r / 2, y, z: mz, hx: r / 2, hy, hz: (p.south - p.north) / 2 },
    { x: p.east + r / 2, y, z: mz, hx: r / 2, hy, hz: (p.south - p.north) / 2 },
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// The courtyard garden

/**
 * The garden in the ring's middle: a paved round plaza with a two-tier fountain at its centre, a clipped hedge round
 * its edge broken by eight gaps (one every 45 degrees, so every spoke off the ring walks straight in), flower beds
 * inside the hedge, four benches facing the fountain, and royal palms on the grass between the hedge and the ring.
 * The fountain's basin, the hedges and the benches are colliders; the beds are low enough to step over.
 */
export const GARDEN = {
  /** The fountain basin's outer radius, its wall's thickness and its rim's height (m). */
  basin: 2.6,
  basinWall: 0.3,
  basinRim: 0.55,
  /** The fountain's pedestal (radius, height) and its upper bowl (radius, at the pedestal's top). */
  pedestal: 0.45,
  pedestalTop: 1.5,
  bowl: 1.1,
  /** The hedge's centre-line radius, its thickness and height, and the width of each gap in it. */
  hedge: 11,
  hedgeThick: 0.9,
  hedgeHeight: 1.1,
  hedgeGap: 2.8,
  /** The flower beds' centre-line radius and their width. */
  beds: 9.2,
  bedWidth: 1.4,
  /** The benches' radius from the fountain (on the diagonals, facing in). */
  benches: 6,
  /** The palms' radius (between the hedge and the ring). */
  palms: 15.5,
} as const;

/** Angles round the garden, from south (+z) turning toward +x like the ring's: the gaps, every 45 degrees. */
const GAP_DEG = [0, 45, 90, 135, 180, 225, 270, 315] as const;
const at = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180;
  return [COURTYARD.x + Math.sin(a) * r, COURTYARD.z + Math.cos(a) * r];
};

/** A run of straight pieces along an arc of radius r from deg a0 to a1, `n` of them, `w` wide and `h` high. */
function arcBoxes(r: number, a0: number, a1: number, n: number, w: number, h: number): StaticBox[] {
  const step = (a1 - a0) / n;
  const len = 2 * r * Math.sin(((step / 2) * Math.PI) / 180);
  return Array.from({ length: n }, (_, i) => {
    const mid = a0 + step * (i + 0.5);
    const [x, z] = at(mid, r);
    // A piece along the arc runs at right angles to the radius: its length on local x, turned by the angle.
    return { x, y: h / 2, z, hx: len / 2 + 0.02, hy: h / 2, hz: w / 2, ry: (mid * Math.PI) / 180 };
  });
}

/** The hedge's arcs, each from one gap to the next. */
export function gardenHedges(): StaticBox[] {
  const g = GARDEN;
  const gapDeg = ((g.hedgeGap / 2 / g.hedge) * 180) / Math.PI;
  return GAP_DEG.flatMap((d) => arcBoxes(g.hedge, d + gapDeg, d + 45 - gapDeg, 4, g.hedgeThick, g.hedgeHeight));
}

/** The flower beds' arcs (drawn only: no colliders), in the same runs as the hedge. */
export function gardenBeds(): StaticBox[] {
  const g = GARDEN;
  const gapDeg = ((g.hedgeGap / 2 / g.beds) * 180) / Math.PI;
  return GAP_DEG.flatMap((d) => arcBoxes(g.beds, d + gapDeg, d + 45 - gapDeg, 4, g.bedWidth, 0.25));
}

/** The fountain's solids: the basin's wall in eight straight pieces round it, and the pedestal. */
export function fountainStatics(): StaticBox[] {
  const g = GARDEN;
  return [
    ...arcBoxes(g.basin - g.basinWall / 2, 0, 360, 8, g.basinWall, g.basinRim),
    { x: COURTYARD.x, y: g.pedestalTop / 2, z: COURTYARD.z, hx: g.pedestal, hy: g.pedestalTop / 2, hz: g.pedestal },
  ];
}

/** The benches: on the diagonals, each turned to face the fountain (its long side across the radius). */
export const GARDEN_BENCHES: readonly Pose[] = [45, 135, 225, 315].map((d) => {
  const [x, z] = at(d, GARDEN.benches);
  return { x, z, yaw: (d * Math.PI) / 180 };
});
export const GARDEN_BENCH = { length: 1.8, depth: 0.55, seat: 0.45, back: 0.9 } as const;
export function benchStatics(b: Pose): StaticBox[] {
  return [{ x: b.x, y: GARDEN_BENCH.seat / 2, z: b.z, hx: GARDEN_BENCH.length / 2, hy: GARDEN_BENCH.seat / 2, hz: GARDEN_BENCH.depth / 2, ry: b.yaw }];
}

/** Every solid in the garden. */
export function gardenStatics(): StaticBox[] {
  return [...fountainStatics(), ...gardenHedges(), ...GARDEN_BENCHES.flatMap(benchStatics)];
}

/** The garden's palms, between the gaps' walkways (halfway round from each), on the grass outside the hedge. */
export const GARDEN_PALMS: readonly [x: number, z: number, scale: number][] = GAP_DEG.map((d, i) => [...at(d + 22.5, GARDEN.palms), 1.15 + (i % 3) * 0.1]);

// ---------------------------------------------------------------------------------------------------------------
// The main building

/**
 * The resort's main building, north of the garden across the ring: two white storeys with a glass front onto the
 * garden, and a rooftop patio behind a parapet, reached by an open stair up its east side. Solid from outside (no
 * walk-in yet); its roof, parapet, stair and the patio's pergola posts and bar are colliders.
 */
export const MAIN_BUILDING = { west: 386, east: 418, north: -512, south: -490, storey: 3.6, storeys: 2 } as const;
/** The roof's height: where the patio's floor is. */
export const MAIN_ROOF = MAIN_BUILDING.storey * MAIN_BUILDING.storeys;
export const MAIN_PARAPET = { height: 1.1, thick: 0.25 } as const;
/** The stair up the east side: its steps' rise and run, its width, and where it starts (its first step's south edge). */
export const MAIN_STAIR = { rise: 0.18, run: 0.28, width: 1.6, start: MAIN_BUILDING.south - 1 } as const;
const STAIR_STEPS = Math.round(MAIN_ROOF / MAIN_STAIR.rise);
/** The landing at the stair's top, level with the roof, and the gap it opens in the east parapet. */
export const MAIN_LANDING = { north: MAIN_STAIR.start - STAIR_STEPS * MAIN_STAIR.run - 1.8, south: MAIN_STAIR.start - STAIR_STEPS * MAIN_STAIR.run } as const;

/** The stair's steps, each solid down to the ground, south to north, with a rail along the outer side of each. */
export function mainStairStatics(): StaticBox[] {
  const b = MAIN_BUILDING;
  const s = MAIN_STAIR;
  const x0 = b.east;
  const x1 = b.east + s.width;
  const out: StaticBox[] = [];
  for (let i = 1; i <= STAIR_STEPS; i++) {
    const top = i * s.rise;
    const z = s.start - (i - 0.5) * s.run;
    out.push({ x: (x0 + x1) / 2, y: top / 2, z, hx: s.width / 2, hy: top / 2, hz: s.run / 2 });
    // The rail: a thin wall from the step up to a metre over it, on the outer edge.
    out.push({ x: x1 + 0.06, y: top + 0.5, z, hx: 0.06, hy: 0.5, hz: s.run / 2 });
  }
  const l = MAIN_LANDING;
  out.push({ x: (x0 + x1) / 2, y: MAIN_ROOF / 2, z: (l.north + l.south) / 2, hx: s.width / 2, hy: MAIN_ROOF / 2, hz: (l.south - l.north) / 2 });
  out.push({ x: x1 + 0.06, y: MAIN_ROOF + 0.5, z: (l.north + l.south) / 2, hx: 0.06, hy: 0.5, hz: (l.south - l.north) / 2 });
  out.push({ x: (x0 + x1) / 2 + 0.06, y: MAIN_ROOF + 0.5, z: l.north - 0.06, hx: s.width / 2 + 0.06, hy: 0.5, hz: 0.06 });
  return out;
}

/** The parapet round the roof's edge: four walls, the east one broken where the landing meets it. */
export function parapetStatics(): StaticBox[] {
  const b = MAIN_BUILDING;
  const t = MAIN_PARAPET.thick;
  const y = MAIN_ROOF + MAIN_PARAPET.height / 2;
  const hy = MAIN_PARAPET.height / 2;
  const mx = (b.west + b.east) / 2;
  const mz = (b.north + b.south) / 2;
  const l = MAIN_LANDING;
  const east = b.east - t / 2;
  return [
    { x: mx, y, z: b.north + t / 2, hx: (b.east - b.west) / 2, hy, hz: t / 2 },
    { x: mx, y, z: b.south - t / 2, hx: (b.east - b.west) / 2, hy, hz: t / 2 },
    { x: b.west + t / 2, y, z: mz, hx: t / 2, hy, hz: (b.south - b.north) / 2 },
    // East, north of the gap and south of it.
    { x: east, y, z: (b.north + l.north) / 2, hx: t / 2, hy, hz: (l.north - b.north) / 2 },
    { x: east, y, z: (l.south + b.south) / 2, hx: t / 2, hy, hz: (b.south - l.south) / 2 },
  ];
}

/**
 * The patio on the roof: a pergola over its west half (four posts and a slatted top), a bar counter along the north
 * parapet, and loungers along the south one looking over the garden.
 */
export const PATIO = {
  pergola: { west: 389, east: 401, north: -508, south: -496, height: 2.6 },
  bar: { west: 404, east: 412, north: -510.6, south: -509.6, height: 1.1 },
  loungers: [392, 396, 400, 404, 408, 412].map((x) => ({ x, z: MAIN_BUILDING.south - 1.8, yaw: 0 })) as readonly Pose[],
} as const;

export function patioStatics(): StaticBox[] {
  const p = PATIO.pergola;
  const bar = PATIO.bar;
  const posts = [p.west, p.east].flatMap((x) => [p.north, p.south].map((z): StaticBox => ({ x, y: MAIN_ROOF + p.height / 2, z, hx: 0.12, hy: p.height / 2, hz: 0.12 })));
  return [...posts, { x: (bar.west + bar.east) / 2, y: MAIN_ROOF + bar.height / 2, z: (bar.north + bar.south) / 2, hx: (bar.east - bar.west) / 2, hy: bar.height / 2, hz: (bar.south - bar.north) / 2 }];
}

/** Every solid of the main building: its body (roof on top), the parapet, the stair and the patio's pergola and bar. */
export function mainBuildingStatics(): StaticBox[] {
  const b = MAIN_BUILDING;
  const body: StaticBox = { x: (b.west + b.east) / 2, y: MAIN_ROOF / 2, z: (b.north + b.south) / 2, hx: (b.east - b.west) / 2, hy: MAIN_ROOF / 2, hz: (b.south - b.north) / 2 };
  return [body, ...parapetStatics(), ...mainStairStatics(), ...patioStatics()];
}

// ---------------------------------------------------------------------------------------------------------------
// The stage and dance floor

/**
 * The open-air stage and dance floor at the west spoke's end: a raised stage on the west with the DJ's booth on it
 * under a lighting truss, speaker stacks at its front corners, and a lit dance floor in front of it where the spoke
 * arrives. The DJ plays original synthesized house music (client audio/club-music.ts) at ISLAND_TEMPO, on the world
 * clock like the Beach Club's, and the floor's tiles flash on its beat.
 */
export const ISLAND_STAGE = { west: 352, east: 359, north: -472, south: -460, rise: 1.0 } as const;
export const ISLAND_DANCE_FLOOR = { west: 361, east: 373, north: -474, south: -458, top: 0.08, tile: 1 } as const;
/** The DJ's booth on the stage, facing east over the floor. */
export const ISLAND_DJ_BOOTH = { west: 355.4, east: 356.4, north: -467.6, south: -464.4, height: 1.05 } as const;
/** Where the music plays from: the DJ's decks. */
export const ISLAND_DJ = { x: (ISLAND_DJ_BOOTH.west + ISLAND_DJ_BOOTH.east) / 2, z: (ISLAND_DJ_BOOTH.north + ISLAND_DJ_BOOTH.south) / 2, y: ISLAND_STAGE.rise + 1.4 } as const;
export const ISLAND_TEMPO = 124;
/** The stage's steps, up its back (west) half's south end: from the grass up to the stage's top. */
export const ISLAND_STAGE_STEPS = { west: 352.6, east: 354.8, count: 4 } as const;
/** The speaker stacks: one each side of the stage's front. */
export const ISLAND_SPEAKERS: readonly { x: number; z: number }[] = [
  { x: ISLAND_STAGE.east - 1, z: ISLAND_STAGE.north + 0.6 },
  { x: ISLAND_STAGE.east - 1, z: ISLAND_STAGE.south - 0.6 },
];
export const ISLAND_SPEAKER = { half: 0.5, height: 2.2 } as const;
/** The truss's four posts (at the stage's corners) and its height. */
export const ISLAND_TRUSS = { height: 5, post: 0.15 } as const;

export function danceStageStatics(): StaticBox[] {
  const st = ISLAND_STAGE;
  const f = ISLAND_DANCE_FLOOR;
  const b = ISLAND_DJ_BOOTH;
  const steps = ISLAND_STAGE_STEPS;
  const rise = st.rise / steps.count;
  const out: StaticBox[] = [
    { x: (st.west + st.east) / 2, y: st.rise / 2, z: (st.north + st.south) / 2, hx: (st.east - st.west) / 2, hy: st.rise / 2, hz: (st.south - st.north) / 2 },
    { x: (f.west + f.east) / 2, y: f.top / 2, z: (f.north + f.south) / 2, hx: (f.east - f.west) / 2, hy: f.top / 2, hz: (f.south - f.north) / 2 },
    { x: (b.west + b.east) / 2, y: st.rise + b.height / 2, z: (b.north + b.south) / 2, hx: (b.east - b.west) / 2, hy: b.height / 2, hz: (b.south - b.north) / 2 },
  ];
  // The steps: each a run of 0.35 m south of the stage, the lowest furthest out.
  for (let i = 1; i < steps.count; i++) {
    const top = i * rise;
    const z = st.south + (steps.count - i - 0.5) * 0.35;
    out.push({ x: (steps.west + steps.east) / 2, y: top / 2, z, hx: (steps.east - steps.west) / 2, hy: top / 2, hz: 0.175 });
  }
  for (const s of ISLAND_SPEAKERS) out.push({ x: s.x, y: st.rise + ISLAND_SPEAKER.height / 2, z: s.z, hx: ISLAND_SPEAKER.half, hy: ISLAND_SPEAKER.height / 2, hz: ISLAND_SPEAKER.half });
  for (const x of [st.west + 0.2, st.east - 0.2]) for (const z of [st.north + 0.2, st.south - 0.2]) {
    // The front posts stand on the stage beside the speakers; the back ones too.
    out.push({ x, y: st.rise + ISLAND_TRUSS.height / 2, z, hx: ISLAND_TRUSS.post, hy: ISLAND_TRUSS.height / 2, hz: ISLAND_TRUSS.post });
  }
  return out;
}

/**
 * The beach bar beside the dance floor, on its north side: a counter facing south over the floor, the bartender
 * behind it and stools-free standing room in front for the patrons.
 */
export const ISLAND_BAR = { west: 363, east: 371, north: -478.6, south: -477.6, height: 1.1 } as const;

/** The bar's shade: a canvas roof on four posts over the counter and the bartender (its corners and height). */
export const ISLAND_BAR_SHADE = { west: ISLAND_BAR.west - 0.5, east: ISLAND_BAR.east + 0.5, north: ISLAND_BAR.north - 2, south: ISLAND_BAR.south + 1.6, height: 3 } as const;

/** The counter and the shade's four posts. */
export function islandBarStatics(): StaticBox[] {
  const b = ISLAND_BAR;
  const sh = ISLAND_BAR_SHADE;
  const posts = [sh.west, sh.east].flatMap((x) => [sh.north, sh.south].map((z): StaticBox => ({ x, y: sh.height / 2, z, hx: 0.1, hy: sh.height / 2, hz: 0.1 })));
  return [{ x: (b.west + b.east) / 2, y: b.height / 2, z: (b.north + b.south) / 2, hx: (b.east - b.west) / 2, hy: b.height / 2, hz: (b.south - b.north) / 2 }, ...posts];
}

/** The floor's height at (x, z) where it isn't the grass: on the stage or the dance floor (null elsewhere). */
export function islandFloor(x: number, z: number): number | null {
  const st = ISLAND_STAGE;
  if (x >= st.west && x <= st.east && z >= st.north && z <= st.south) return st.rise;
  const f = ISLAND_DANCE_FLOOR;
  if (x >= f.west && x <= f.east && z >= f.north && z <= f.south) return f.top;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// The casino

/**
 * The island's casino, east of the garden at the east spoke's end: one tall hall you walk (or drive a cart) into
 * through wide doors in its west face under a marquee, with dark glass high up each side. Its walls and roof are
 * colliders; the floor is the grass's level, so nothing to step over at the door. The games inside are C12.
 */
export const ISLAND_CASINO = { west: 432, east: 451, north: -480, south: -457, height: 7, wall: 0.3, roof: 0.3 } as const;
/** The doorway in the west wall: its middle (on the east spoke's line), half its width, and its height. */
export const ISLAND_CASINO_DOOR = { z: -466, halfWidth: 2, height: 3.4 } as const;

export function islandCasinoStatics(): StaticBox[] {
  const c = ISLAND_CASINO;
  const d = ISLAND_CASINO_DOOR;
  const t = c.wall;
  const hy = c.height / 2;
  const mx = (c.west + c.east) / 2;
  const mz = (c.north + c.south) / 2;
  const doorN = d.z - d.halfWidth;
  const doorS = d.z + d.halfWidth;
  return [
    { x: mx, y: hy, z: c.north + t / 2, hx: (c.east - c.west) / 2, hy, hz: t / 2 },
    { x: mx, y: hy, z: c.south - t / 2, hx: (c.east - c.west) / 2, hy, hz: t / 2 },
    { x: c.east - t / 2, y: hy, z: mz, hx: t / 2, hy, hz: (c.south - c.north) / 2 },
    // The west wall either side of the doors, and over them.
    { x: c.west + t / 2, y: hy, z: (c.north + doorN) / 2, hx: t / 2, hy, hz: (doorN - c.north) / 2 },
    { x: c.west + t / 2, y: hy, z: (doorS + c.south) / 2, hx: t / 2, hy, hz: (c.south - doorS) / 2 },
    { x: c.west + t / 2, y: (d.height + c.height) / 2, z: d.z, hx: t / 2, hy: (c.height - d.height) / 2, hz: d.halfWidth },
    { x: mx, y: c.height + c.roof / 2, z: mz, hx: (c.east - c.west) / 2, hy: c.roof / 2, hz: (c.south - c.north) / 2 },
  ];
}

/**
 * The games in the hall (C12): Palma de Sal's blackjack table and roulette table, laid out as there (casino/geometry.ts)
 * and moved into the hall's middle, with the same rules, stakes and wallet. No slot machines here.
 */
export const ISLAND_CASINO_VENUE: CasinoVenue = {
  dx: 501,
  dz: -618.6,
  walkIn: true,
  slots: false,
  inRoom: (x, z) => inIslandCasino(x, z),
};

/** The two tables' solids in the hall, where the venue puts them. */
export function islandCasinoTableStatics(): StaticBox[] {
  const v = ISLAND_CASINO_VENUE;
  return [BLACKJACK_TABLE, ROULETTE_TABLE].map((t) => ({ x: t.x + v.dx, y: t.height / 2, z: t.z + v.dz, hx: t.hx, hy: t.height / 2, hz: t.hz }));
}

/** Whether (x, z) is inside the casino's hall (inside its walls). */
export function inIslandCasino(x: number, z: number): boolean {
  const c = ISLAND_CASINO;
  return x > c.west + c.wall && x < c.east - c.wall && z > c.north + c.wall && z < c.south - c.wall;
}

// ---------------------------------------------------------------------------------------------------------------
// The yacht pier and the superyacht

/**
 * The yacht pier off the east shore: a long timber pier on piles from the grass out past where the beach falls away,
 * its outer half over water deep enough for a big yacht. A 40 m superyacht lies moored along its north face, and its
 * south face is left free for a visitor's boat. The yacht lies past the island's beach (BEACH_REACH), where people
 * aboard stand on its decks rather than wading on the beach's slope under it. The superyacht is moored for good (scenery you can board, not a
 * vehicle): a gangway's steps on the pier lead up to its main deck, and a stair at the stern climbs to the upper deck.
 */
export const YACHT_PIER = { landward: 468, seaward: 562, north: -478, south: -474 } as const;
export const YACHT_PIER_LANDS: readonly Land[] = [
  { name: 'Cayo Sereno yacht pier', kind: 'land', piled: true, overDeep: true, west: YACHT_PIER.landward, east: YACHT_PIER.seaward, north: YACHT_PIER.north, south: YACHT_PIER.south },
];

/**
 * The superyacht: bow east, port side to the pier. Its hull runs from the keel to the main deck; the superstructure
 * stands on the deck amidships, and the upper deck is its roof. Lengths along x, from the stern (west).
 */
export const SUPERYACHT = {
  stern: 518,
  bow: 558,
  /** Where the hull's sides start to close in toward the bow. */
  shoulder: 549,
  beam: 8.4,
  keel: -3.4,
  deck: 1.4,
  /** The bulwark round the main deck: its height over the deck and its thickness. */
  rail: 1.0,
  railThick: 0.15,
  /** The superstructure, from its aft face to its forward face, inset from the sides, and the upper deck's height. */
  houseAft: 526,
  houseFore: 544,
  houseInset: 1.2,
  upper: 4.4,
} as const;
/** The hull's middle line: BERTH_GAP off the pier's north face. */
export const SUPERYACHT_Z = YACHT_PIER.north - BERTH_GAP - SUPERYACHT.beam / 2;
/** The gangway: steps on the pier from its deck up to the main deck's height, against the yacht's side. */
export const YACHT_GANGWAY = { x: 522, halfWidth: 1.3, rise: 0.2, run: 0.3 } as const;
/** The stair from the main deck at the stern up to the upper deck, against the superstructure's aft face on the starboard side (clear of the gangway). */
export const YACHT_STAIR = { halfWidth: 0.6, rise: 0.2, run: 0.3, z: SUPERYACHT_Z - 1.4 } as const;

export function superyachtStatics(): StaticBox[] {
  const y = SUPERYACHT;
  const z = SUPERYACHT_Z;
  const hb = y.beam / 2;
  const out: StaticBox[] = [];
  // The hull: a box from the stern to the shoulder, and two angled sides closing to the bow with a box between.
  out.push({ x: (y.stern + y.shoulder) / 2, y: (y.keel + y.deck) / 2, z, hx: (y.shoulder - y.stern) / 2, hy: (y.deck - y.keel) / 2, hz: hb });
  const run = y.bow - y.shoulder;
  const side = Math.hypot(run, hb);
  const angle = Math.atan2(hb, run);
  for (const k of [-1, 1]) {
    // Each bow side: a thin wall from the shoulder's corner to the stem, turned in toward the middle line.
    out.push({ x: (y.shoulder + y.bow) / 2, y: (y.keel + y.deck) / 2, z: z + (k * hb) / 2, hx: side / 2, hy: (y.deck - y.keel) / 2, hz: 0.2, ry: k * angle });
  }
  // The foredeck between the bow sides: boxes stepping in toward the stem, so the deck is walkable to the point.
  for (let i = 0; i < 4; i++) {
    const x0 = y.shoulder + (run * i) / 4;
    const x1 = y.shoulder + (run * (i + 1)) / 4;
    const w = hb * (1 - (i + 1) / 4) + 0.05;
    out.push({ x: (x0 + x1) / 2, y: (y.keel + y.deck) / 2, z, hx: (x1 - x0) / 2, hy: (y.deck - y.keel) / 2, hz: Math.max(0.2, w) });
  }
  // The bulwark: along each side to the shoulder and across the stern, a gap on the port side for the gangway.
  const ry = y.deck + y.rail / 2;
  const gw0 = YACHT_GANGWAY.x - YACHT_GANGWAY.halfWidth - 0.1;
  const gw1 = YACHT_GANGWAY.x + YACHT_GANGWAY.halfWidth + 0.1;
  out.push({ x: (y.stern + y.shoulder) / 2, y: ry, z: z - hb + y.railThick / 2, hx: (y.shoulder - y.stern) / 2, hy: y.rail / 2, hz: y.railThick / 2 });
  out.push({ x: (y.stern + gw0) / 2, y: ry, z: z + hb - y.railThick / 2, hx: (gw0 - y.stern) / 2, hy: y.rail / 2, hz: y.railThick / 2 });
  out.push({ x: (gw1 + y.shoulder) / 2, y: ry, z: z + hb - y.railThick / 2, hx: (y.shoulder - gw1) / 2, hy: y.rail / 2, hz: y.railThick / 2 });
  out.push({ x: y.stern + y.railThick / 2, y: ry, z, hx: y.railThick / 2, hy: y.rail / 2, hz: hb });
  for (const k of [-1, 1]) out.push({ x: (y.shoulder + y.bow) / 2, y: ry, z: z + (k * hb) / 2, hx: side / 2, hy: y.rail / 2, hz: y.railThick / 2, ry: k * angle });
  // The superstructure: its walls and roof as one block (no walk-in), the upper deck on top behind a rail.
  const hz = hb - y.houseInset;
  out.push({ x: (y.houseAft + y.houseFore) / 2, y: (y.deck + y.upper) / 2, z, hx: (y.houseFore - y.houseAft) / 2, hy: (y.upper - y.deck) / 2, hz });
  for (const k of [-1, 1]) out.push({ x: (y.houseAft + y.houseFore) / 2, y: y.upper + 0.5, z: z + k * (hz - 0.075), hx: (y.houseFore - y.houseAft) / 2, hy: 0.5, hz: 0.075 });
  out.push({ x: y.houseFore - 0.075, y: y.upper + 0.5, z, hx: 0.075, hy: 0.5, hz });
  // The stair at the stern, rising forward (east) to the upper deck against the superstructure's aft face.
  const s = YACHT_STAIR;
  const steps = Math.round((y.upper - y.deck) / s.rise);
  for (let i = 1; i <= steps; i++) {
    const top = y.deck + i * s.rise;
    const x = y.houseAft - (steps - i + 0.5) * s.run;
    out.push({ x, y: (y.deck + top) / 2, z: s.z, hx: s.run / 2, hy: (top - y.deck) / 2, hz: s.halfWidth });
  }
  return out;
}

/**
 * The gangway: steps on the pier rising north from its deck, the last one a landing over the gap to the hull at the
 * main deck's height.
 */
export function gangwayStatics(): StaticBox[] {
  const g = YACHT_GANGWAY;
  const steps = Math.round(SUPERYACHT.deck / g.rise) - 1;
  const out: StaticBox[] = [];
  for (let i = 1; i <= steps; i++) {
    const top = i * g.rise;
    const z = YACHT_PIER.north + (steps - i + 0.5) * g.run;
    out.push({ x: g.x, y: top / 2, z, hx: g.halfWidth, hy: top / 2, hz: g.run / 2 });
  }
  // The landing: at the deck's height, from the pier's edge across the water to the hull.
  out.push({ x: g.x, y: SUPERYACHT.deck / 2, z: YACHT_PIER.north - BERTH_GAP / 2, hx: g.halfWidth, hy: SUPERYACHT.deck / 2, hz: BERTH_GAP / 2 + 0.02 });
  return out;
}

/** The island as a land: an isle, its bounds the outline's box, with the houses' pools cut into its ground. */
export const PRIVATE_ISLAND: Land = {
  name: PRIVATE_ISLAND_NAME,
  kind: 'isle',
  ...BOUNDS,
  outline: PRIVATE_ISLAND_OUTLINE,
  pits: HOUSE_POOLS.map(({ west, east, north, south, floor }) => ({ west, east, north, south, floor })),
};

/** Every land the private island adds (after the crossing's, so nothing earlier moves its index). */
export const PRIVATE_ISLAND_LANDS: readonly Land[] = [PRIVATE_ISLAND, ...RESIDENTS_DOCK_LANDS, ...YACHT_PIER_LANDS];
