import { buildViaduct, planPath, verticalProfile, VIADUCT_BARRIER_WIDTH, VIADUCT_STEP, type Divider, type Viaduct } from '../viaduct';
import { WATER_LEVEL } from '../water';
import type { Road } from './block';
import { CROSSING_Z, ISLA_WEST_SHORE } from './isla-larga';

/**
 * The Isla Larga highway (docs/PLAN.md, "Isla Larga fixed highway"): a dual carriageway on a low girder bridge from the
 * mainland's bayfront (x 43) to Isla Larga's west shore (x 1183), 1,140 m straight along z -9, with a gentle hump in
 * the middle that boats pass under (the mid-bridge island's work raises it over that island). One deck carries both carriageways and a sidewalk each side: a low concrete
 * median between the carriageways and a low barrier between each carriageway and its sidewalk, all solid and all low
 * enough to jump, so there is no gap anywhere to fall through to the water. The deck's outer edges have the full
 * parapet and rail.
 */

/** Where the structure starts (the mainland's seawall) and where it ends on Isla Larga's boulevard. */
export const HIGHWAY_WEST = 43;
export const HIGHWAY_EAST = ISLA_WEST_SHORE + 107;
/** One carriageway: two 3.65 m lanes, a 3.0 m outer shoulder and a 1.2 m inner one. */
export const LANE_WIDTH = 3.65;
export const OUTER_SHOULDER = 3.0;
export const INNER_SHOULDER = 1.2;
export const MEDIAN = 1.2;
export const CARRIAGEWAY = 2 * LANE_WIDTH + OUTER_SHOULDER + INNER_SHOULDER;
/** The roadway's width, traffic barrier face to traffic barrier face (24.2 m): what the streets at each end carry on. */
export const HIGHWAY_WIDTH = 2 * CARRIAGEWAY + MEDIAN;
/** Each sidewalk's walking width, between the traffic barrier and the parapet (m). */
export const HIGHWAY_SIDEWALK = 2.5;
/** The whole deck, parapet to parapet: the roadway, then a sidewalk and its parapet each side (30.1 m). */
export const HIGHWAY_DECK_WIDTH = HIGHWAY_WIDTH + 2 * (HIGHWAY_SIDEWALK + VIADUCT_BARRIER_WIDTH);
/** The low barriers on the deck: the median's and each sidewalk's (m). Under JUMP_HEIGHT (0.99 m), so a hop clears them. */
export const DIVIDER_HEIGHT = 0.8;
export const MEDIAN_BARRIER_WIDTH = 0.6;
/** Each carriageway's centre line (z): eastbound on the south side (right-hand traffic), westbound on the north. */
export const EB_Z = CROSSING_Z + MEDIAN / 2 + CARRIAGEWAY / 2;
export const WB_Z = CROSSING_Z - MEDIAN / 2 - CARRIAGEWAY / 2;
/** Traffic keeps to the right-hand (outer) lane: its centre from the highway's centre line. */
export const HIGHWAY_LANE_OFFSET = MEDIAN / 2 + INNER_SHOULDER + LANE_WIDTH + LANE_WIDTH / 2;
/** The speed limit, 65 mph, which highway traffic cruises at. */
export const HIGHWAY_SPEED = 29;

/** The girder's depth under the road where the deck is high enough for all of it. */
export const APPROACH_DEPTH = 2.6;
/** Where the road comes back down to street level on Isla Larga, past its west shore. */
const LANDING = ISLA_WEST_SHORE + 34;
/** The hump's top (PVI), half way across: the vertical curve rounds it off to about +7.6. */
const HUMP = 8;
const HUMP_X = (HIGHWAY_WEST + 40 + LANDING) / 2;

/**
 * The road profile through its points of intersection (x, height): level at street height off the mainland, up about
 * 1.4 % to a rounded hump half way across (a 4 km crest: 0.2 g at 200 mph) and down again to the island's boulevard.
 */
const PVIS: readonly (readonly [number, number])[] = [
  [HIGHWAY_WEST, 0.02],
  [HIGHWAY_WEST + 40, 0.02],
  [HUMP_X, HUMP],
  [LANDING, 0.02],
  [HIGHWAY_EAST + 60, 0.02],
];
export const HIGHWAY_PROFILE: (x: number) => number = ((profile) => (x: number) => profile(x - HIGHWAY_WEST))(
  verticalProfile(PVIS.map(([x, h]) => [x - HIGHWAY_WEST, h] as const), 4000),
);

/** The girder's depth at x: the full box where the deck is high, thinning near each end so it stays out of the water. */
export const girderDepth = (x: number): number => Math.max(1, Math.min(APPROACH_DEPTH, HIGHWAY_PROFILE(x) - WATER_LEVEL - 0.4));

/** Where the parapets end on Isla Larga: once the road is down near the ground, it runs on as the boulevard, open to the avenue. */
export const PARAPET_END = ISLA_WEST_SHORE + 62;

/** The low barriers, from the seawall to where the parapets end: the median, and the sidewalks' barriers each side. */
const ALONG = PARAPET_END - HIGHWAY_WEST;
export const HIGHWAY_DIVIDERS: readonly Divider[] = [
  { offset: 0, width: MEDIAN_BARRIER_WIDTH, height: DIVIDER_HEIGHT, s0: 0, s1: ALONG },
  ...([-1, 1] as const).map((side) => ({
    offset: side * (HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2),
    width: VIADUCT_BARRIER_WIDTH,
    height: DIVIDER_HEIGHT,
    s0: 0,
    s1: ALONG,
  })),
];

/** The deck: one viaduct for both carriageways and both sidewalks, parapets both sides. */
export const HIGHWAY_DECK: Viaduct = buildViaduct({
  id: 'highway',
  path: planPath(HIGHWAY_WEST, CROSSING_Z, 0, [{ line: HIGHWAY_EAST - HIGHWAY_WEST }]).map((p) => ({ x: p.x, z: p.z })),
  height: (_s, x) => HIGHWAY_PROFILE(x),
  width: HIGHWAY_DECK_WIDTH,
  depth: APPROACH_DEPTH,
  gaps: ([-1, 1] as const).map((side) => ({ side, s0: ALONG, s1: HIGHWAY_EAST - HIGHWAY_WEST + 1 })),
  dividers: HIGHWAY_DIVIDERS,
});
export const HIGHWAY_VIADUCTS: readonly Viaduct[] = [HIGHWAY_DECK];

/**
 * The highway as a road, for traffic lanes and the map: from the mainland's avenue 32 (whose crossing it starts at) to
 * Isla Larga's first avenue. It goes in the layout's `highways`: the viaduct carries it, and only its short mouth on
 * the mainland (x 37..43) is drawn as street.
 */
export const HIGHWAY_ROAD: Road = {
  axis: 'ew',
  at: CROSSING_Z,
  width: HIGHWAY_WIDTH,
  from: 27,
  to: HIGHWAY_EAST,
  laneOffset: HIGHWAY_LANE_OFFSET,
  speed: HIGHWAY_SPEED,
};

/** Points the viaducts are sampled at (for tests and builders that walk them). */
export const HIGHWAY_STEP = VIADUCT_STEP;
