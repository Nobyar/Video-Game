import type { Land, Road } from './block';
import { regionCoast, type FarRegion } from './regions';

/**
 * The geography east of the city that the Isla Larga crossing joins (docs/PLAN.md, "Isla Larga fixed highway"): the
 * airport island south-east of the mainland with its drawbridge, and Isla Larga itself, 1,140 m east, a natural island
 * with beaches all round. The highway (a viaduct) comes in its own module; this is the ground it lands on. The
 * drawbridge's landing is a stub for now: the mid-bridge island between the mainland and Isla Larga takes its place
 * and joins it to the highway.
 */

// ---------------------------------------------------------------------------------------------------------------
// The airport

/**
 * The airport's origin: the island's north-west corner. Every airport feature (its land, runway, roads, hangars, tower,
 * terminal, lights, vehicles, jet centre) is placed from it, by these constants or by offsets from them, so moving the
 * airport is changing this one point. Never write an absolute airport coordinate elsewhere: measure it from here.
 */
export const AIRPORT_ORIGIN = { x: 160, z: 240 } as const;
const AO = AIRPORT_ORIGIN;
/** The airport island: made land, rectangular as an airport platform is, with its runway east-west. 590 x 205 m. */
export const AIRPORT_ISLAND: Land = { name: 'Airport island', kind: 'land', west: AO.x, east: AO.x + 590, north: AO.z, south: AO.z + 205 };
/** The landing at the drawbridge's north end: a stub until the mid-bridge island's streets reach it. */
export const AIRPORT_LANDING: Land = { name: 'Airport landing', kind: 'land', west: AO.x + 495, east: AO.x + 545, north: AO.z - 118, south: AO.z - 90 };
/** The airport drawbridge: a bascule like the causeway's, 90 m long, from the landing to the island. */
export const AIRPORT_BRIDGE: Land = { name: 'Airport bridge', kind: 'bridge', west: AO.x + 510, east: AO.x + 530, north: AO.z - 90, south: AO.z };

/** The runway, 09/27: its centre line (z), its ends (x) and its width (m). */
export const AIRPORT_RUNWAY = { z: AO.z + 102, west: AO.x + 25, east: AO.x + 565, width: 45 } as const;
/** The spur road's line over the drawbridge (x) and the apron road along the runway's north side (z). */
export const AIRPORT_SPUR_X = AO.x + 520;
export const AIRPORT_APRON_Z = AO.z + 50;
/**
 * The apron road's underpass (mudshark-tunnel.ts APRON_UNDERPASS): west of here the road goes down under the apron,
 * so aircraft taxi from the airline hangars to the runway over it. Just west of the gate shelter, east of the last hangar.
 */
export const AIRPORT_UNDERPASS_EAST = AIRPORT_SPUR_X - 37;
/** Where the underpass turns back on itself in a loop under the west end of the apron (x, its straight run's end). */
export const AIRPORT_UNDERPASS_LOOP_X = AO.x + 80;

export const AIRPORT_LANDS: readonly Land[] = [AIRPORT_LANDING, AIRPORT_BRIDGE, AIRPORT_ISLAND];


// ---------------------------------------------------------------------------------------------------------------
// Isla Larga

/**
 * Isla Larga's coast, from the owner's drawing (islands-proposed-layout.svg) carried 4,617 m west: first 1,207 m when
 * the crossing was shortened by three quarters of a mile, then the rest when the owner cut the bridge to a quarter of
 * its length (4,550 m to 1,140 m) and put the mid-bridge island under it. An irregular island about 250 m across and
 * 320 m long, its west shore at ISLA_X (x 1183) where the highway lands. The drawing's corners are the outline;
 * seeded splits (as the far land's coasts) make the shore wander like a real one.
 */
const ISLA_SHIFT = -4617;
/**
 * The island's own x origin: its west shore, where the highway lands. Everything placed on the island (streets, districts,
 * buildings, beaches) is measured from this, so moving the island (ISLA_SHIFT) carries the whole city with it.
 */
export const ISLA_X = 5800 + ISLA_SHIFT;
const ISLA_DRAWN: readonly (readonly [number, number])[] = [
  [5879, -150], [5935, -163], [5982, -150], [6006, -135], [6024, -120], [6038, -85], [6050, -30], [6048, 15], [6037, 55],
  [6028, 110], [6034, 140], [5984, 150], [5920, 154], [5874, 135], [5835, 120], [5823, 90], [5810, 50], [5799, 5],
  [5802, -30], [5818, -75], [5824, -105], [5854, -135],
];

/** Isla Larga's shoreline, closed, counter-clockwise in x/z, about 6 m between points. */
export const ISLA_OUTLINE: readonly (readonly [number, number])[] = regionCoast(
  { outline: ISLA_DRAWN.map(([x, z]) => [x + ISLA_SHIFT, z] as const), rough: 0.06, seed: 0x15_1a } as unknown as FarRegion,
  6,
);

const xs = ISLA_OUTLINE.map((p) => p[0]);
const zs = ISLA_OUTLINE.map((p) => p[1]);

/**
 * Isla Larga as a land: kind 'isle', its ground inside the outline at street level and a beach sloping into the sea
 * all round it (water.ts treats an isle's shore as sand). Its bounds are the outline's box.
 */
export const ISLA_LARGA: Land = {
  name: 'Isla Larga',
  kind: 'isle',
  west: Math.min(...xs),
  east: Math.max(...xs),
  north: Math.min(...zs),
  south: Math.max(...zs),
  outline: ISLA_OUTLINE,
};

/** Where the highway lands on Isla Larga: its west shore on the crossing's centre line. */
export const ISLA_WEST_SHORE = ISLA_X;
/** The crossing's centre line (z), which carries on as Isla Larga's boulevard. */
export const CROSSING_Z = -9;

/**
 * Isla Larga's streets: the boulevard the highway becomes (2 + 2 lanes) running east across the island, two avenues
 * across it and a street each side (the first grid), and the neighbourhood streets past it: a west avenue nearer the
 * shore, the grid's streets carried west to meet it, and a north street closing the avenues' far ends. Every end is a
 * T or a corner into another, so traffic loops with no dead end. The south of the island is left open for the sports
 * fields and the east shore for the boardwalk (docs/FORK-ROADMAP.md, line A).
 */
/** The boulevard's width and traffic lane (the highway's: isla-highway.ts HIGHWAY_WIDTH and HIGHWAY_LANE_OFFSET). */
const BOULEVARD_WIDTH = 24.2;
const BOULEVARD_LANE = 7.275;
/** The first grid's avenues (x) and streets (z). */
export const ISLA_AV_WEST = ISLA_X + 87;
export const ISLA_AV_EAST = ISLA_X + 182;
export const ISLA_ST_NORTH = -75;
export const ISLA_ST_SOUTH = 60;
/** The neighbourhood streets: the west avenue (x) and the north street (z). */
export const ISLA_AV_SHORE = ISLA_X + 47;
export const ISLA_ST_FAR_NORTH = -120;
/** Every Isla street but the boulevard is a 10 m two-laner. */
export const ISLA_STREET_WIDTH = 10;
const W = ISLA_STREET_WIDTH;
export const ISLA_ROADS: readonly Road[] = [
  // The boulevard carries the highway's 2 + 2 lanes and median on: as wide, its traffic in the same outer lanes.
  { axis: 'ew', at: CROSSING_Z, width: BOULEVARD_WIDTH, from: ISLA_WEST_SHORE + 8, to: ISLA_AV_EAST + 5, laneOffset: BOULEVARD_LANE },
  // The avenues run on north past the grid to the north street.
  { axis: 'ns', at: ISLA_AV_WEST, width: W, from: ISLA_ST_FAR_NORTH - 5, to: ISLA_ST_SOUTH + 5 },
  { axis: 'ns', at: ISLA_AV_EAST, width: W, from: ISLA_ST_FAR_NORTH - 5, to: ISLA_ST_SOUTH + 5 },
  // The grid's streets run on west to the shore avenue.
  { axis: 'ew', at: ISLA_ST_NORTH, width: W, from: ISLA_AV_SHORE - 5, to: ISLA_AV_EAST + 5 },
  { axis: 'ew', at: ISLA_ST_SOUTH, width: W, from: ISLA_AV_SHORE - 5, to: ISLA_AV_EAST + 5 },
  // The neighbourhood streets.
  { axis: 'ns', at: ISLA_AV_SHORE, width: W, from: ISLA_ST_NORTH - 5, to: ISLA_ST_SOUTH + 5 },
  { axis: 'ew', at: ISLA_ST_FAR_NORTH, width: W, from: ISLA_AV_WEST - 5, to: ISLA_AV_EAST + 5 },
];

export const AIRPORT_ROADS: readonly Road[] = [
  // From the landing over the drawbridge onto the island, to a T at the apron road.
  { axis: 'ns', at: AIRPORT_SPUR_X, width: 10, from: AIRPORT_LANDING.north + 2, to: AIRPORT_APRON_Z + 5, highway: true },
  // The apron road along the runway's north side, from where it comes up out of its underpass (west of here it runs
  // under the apron, mudshark-tunnel.ts APRON_UNDERPASS).
  { axis: 'ew', at: AIRPORT_APRON_Z, width: 10, from: AIRPORT_UNDERPASS_EAST, to: AIRPORT_ISLAND.east - 10, highway: true },
];

/** Every land the crossing adds to the city (after the city's own, so nothing earlier moves its index). */
export const CROSSING_LANDS: readonly Land[] = [...AIRPORT_LANDS, ISLA_LARGA];
export const CROSSING_ROADS: readonly Road[] = [...AIRPORT_ROADS, ...ISLA_ROADS];
