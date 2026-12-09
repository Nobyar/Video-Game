import { buildViaduct, planPath, verticalProfile, VIADUCT_BARRIER_WIDTH, VIADUCT_STEP, type Divider, type Viaduct } from '../viaduct';
import { WATER_LEVEL } from '../water';
import { insideLand, type Road } from './block';
import { CROSSING_Z, ISLA_WEST_SHORE } from './isla-larga';
import { CAYO_PILAR, PILAR_RAMP_JOINS, PILAR_UNDERPASSES } from './cayo-pilar';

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
/**
 * The deck's height over Cayo Pilar (cayo-pilar.ts), the island half way across: high enough that its streets pass
 * under the girder with about 7 m to spare (nearly 6 at the west end street), and there's room under it for what
 * gathers there.
 */
export const PILAR_DECK = 10;
/** The steepest the road climbs or falls (3 %, a highway's). */
const MAX_GRADE = 0.03;
/** Where the climb leaves the mainland's level mouth, and where the deck is up at PILAR_DECK (x). */
const CLIMB_FROM = HIGHWAY_WEST + 40;
const PILAR_UP = CLIMB_FROM + PILAR_DECK / MAX_GRADE;
/** Where the deck starts down past Cayo Pilar's east shore, to land on Isla Larga at the same grade. */
const PILAR_DOWN = LANDING - PILAR_DECK / MAX_GRADE;

/**
 * The road profile through its points of intersection (x, height): level at street height off the mainland's seawall,
 * up 3 % to the deck over Cayo Pilar (rounded off on a 4 km crest: 0.2 g at 200 mph), level across the island and down
 * 3 % to Isla Larga's boulevard.
 */
const PVIS: readonly (readonly [number, number])[] = [
  [HIGHWAY_WEST, 0.02],
  [CLIMB_FROM, 0.02],
  [PILAR_UP, PILAR_DECK],
  [PILAR_DOWN, PILAR_DECK],
  [LANDING, 0.02],
  [HIGHWAY_EAST + 60, 0.02],
];
export const HIGHWAY_PROFILE: (x: number) => number = ((profile) => (x: number) => profile(x - HIGHWAY_WEST))(
  verticalProfile(PVIS.map(([x, h]) => [x - HIGHWAY_WEST, h] as const), 4000),
);

/**
 * Piers (x): 60 m spans over the water, a 90 m one over the reef wall (about x 270) so no pier lands on the
 * debris-field dive site. On Cayo Pilar they stand between the streets that pass under the deck (PIER_STREET_CLEAR from
 * each street's centre line), so the columns are on open ground; there they have colliders (physics.ts).
 */
export const PIER_STREET_CLEAR = 13;
export const HIGHWAY_PIER_XS: readonly number[] = (() => {
  const xs = [100, 160, 220];
  // From past the reef wall to Isla Larga, about 60 m apart; over the island each one is nudged off any street it would
  // stand on.
  for (let x = 310; x < ISLA_WEST_SHORE - 20; x += 58) {
    const hit = PILAR_UNDERPASSES.find((st) => Math.abs(x - st) < PIER_STREET_CLEAR);
    xs.push(hit === undefined ? x : hit + PIER_STREET_CLEAR * (x < hit ? -1 : 1));
  }
  return xs;
})();

/** A pier's column, one under each carriageway's middle: its size along x and z (m). */
export const PIER_COLUMN = { x: 2.6, z: 3.2 } as const;

/**
 * The pier columns standing on Cayo Pilar's ground, where people walk and drive round them: each one's middle (x, z)
 * and its top, the girder's soffit (the caps over them are out of reach). Out in the water nothing comes near them.
 */
export function landPierColumns(): { x: number; z: number; top: number }[] {
  return HIGHWAY_PIER_XS.filter((x) => x > CAYO_PILAR.west && x < CAYO_PILAR.east).flatMap((x) =>
    [WB_Z, EB_Z].filter((z) => insideLand(CAYO_PILAR, x, z)).map((z) => ({ x, z, top: HIGHWAY_PROFILE(x) - girderDepth(x) })),
  );
}

/** The girder's depth at x: the full box where the deck is high, thinning near each end so it stays out of the water. */
export const girderDepth = (x: number): number => Math.max(1, Math.min(APPROACH_DEPTH, HIGHWAY_PROFILE(x) - WATER_LEVEL - 0.4));

/** Where the parapets end on Isla Larga: once the road is down near the ground, it runs on as the boulevard, open to the avenue. */
export const PARAPET_END = ISLA_WEST_SHORE + 62;

/** The low barriers, from the seawall to where the parapets end: the median, and the sidewalks' barriers each side. */
const ALONG = PARAPET_END - HIGHWAY_WEST;
/**
 * Where Cayo Pilar's ramps run alongside the deck (cayo-pilar.ts PILAR_RAMP_JOINS), as distances along it: both sides
 * are open there (no parapet, no sidewalk barrier), so traffic changes over between the carriageway and the ramp.
 */
export const RAMP_OPENINGS: readonly { s0: number; s1: number }[] = [PILAR_RAMP_JOINS.west, PILAR_RAMP_JOINS.east].map((j) => ({ s0: j.from - HIGHWAY_WEST, s1: j.to - HIGHWAY_WEST }));
/** The stretches of 0..ALONG between the ramp openings. */
const SIDEWALK_RUNS: readonly [number, number][] = (() => {
  const runs: [number, number][] = [];
  let at = 0;
  for (const o of RAMP_OPENINGS) {
    runs.push([at, o.s0]);
    at = o.s1;
  }
  runs.push([at, ALONG]);
  return runs;
})();
export const HIGHWAY_DIVIDERS: readonly Divider[] = [
  { offset: 0, width: MEDIAN_BARRIER_WIDTH, height: DIVIDER_HEIGHT, s0: 0, s1: ALONG },
  ...([-1, 1] as const).flatMap((side) =>
    SIDEWALK_RUNS.map(([s0, s1]) => ({
      offset: side * (HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2),
      width: VIADUCT_BARRIER_WIDTH,
      height: DIVIDER_HEIGHT,
      s0,
      s1,
    })),
  ),
];

/** The deck: one viaduct for both carriageways and both sidewalks, parapets both sides, open where the ramps join. */
export const HIGHWAY_DECK: Viaduct = buildViaduct({
  id: 'highway',
  path: planPath(HIGHWAY_WEST, CROSSING_Z, 0, [{ line: HIGHWAY_EAST - HIGHWAY_WEST }]).map((p) => ({ x: p.x, z: p.z })),
  height: (_s, x) => HIGHWAY_PROFILE(x),
  width: HIGHWAY_DECK_WIDTH,
  depth: APPROACH_DEPTH,
  gaps: ([-1, 1] as const).flatMap((side) => [{ side, s0: ALONG, s1: HIGHWAY_EAST - HIGHWAY_WEST + 1 }, ...RAMP_OPENINGS.map((o) => ({ side, ...o }))]),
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
  // Free-flowing nodes where Cayo Pilar's ramps leave and join (pilar-ramps.ts): the eastbound exit and westbound
  // entrance at the west opening's west end, the eastbound entrance and westbound exit at the east opening's east end.
  nodes: [PILAR_RAMP_JOINS.west.from, PILAR_RAMP_JOINS.east.to],
};

/** Points the viaducts are sampled at (for tests and builders that walk them). */
export const HIGHWAY_STEP = VIADUCT_STEP;
