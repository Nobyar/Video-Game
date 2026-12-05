import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_AV_EAST, ISLA_X } from './isla-larga';

/**
 * Isla Larga's sports park (docs/FORK-ROADMAP.md, A4), on the open ground south of the grid's south street: a
 * football pitch with its goals, a covered stand on its west touchline and four floodlight masts, two basketball
 * courts west of it, and a fenced tennis court east of it beside the clubhouse. Plan in metres, x east, z south.
 *
 * The goals' frames, the stand, the light masts, the hoops' poles, the tennis fence and the clubhouse are colliders
 * (islaSportsStatics), so the server, prediction and bullets agree on them; the client draws them (client
 * isla-sports-view.ts). The playing surfaces are paint on the ground. The courts are for show: Harbor Key's court
 * stays the one with a game on it.
 */

/**
 * The road kept clear between the pitch and the tennis court: the east avenue (ISLA_AV_EAST) carries on south from here
 * to the airport's drawbridge on the south shore, with its sidewalks.
 */
export const ISLA_AIRPORT_ROAD_CLEAR = { west: ISLA_AV_EAST - 10, east: ISLA_AV_EAST + 10 } as const;
/** The football pitch's touchlines and goal lines: 82 by 46, a park pitch, ending short of the airport road. */
export const ISLA_PITCH: Area = { west: ISLA_X + 85, east: ISLA_X + 167, north: 76, south: 122 };
/** Grass round the pitch (m) inside which nothing stands. */
export const PITCH_RUNOFF = 3;
/** A goal: 7.32 wide between the posts, 2.44 to the bar, 2 deep, the posts 0.12 square. */
export const ISLA_GOAL = { width: 7.32, height: 2.44, depth: 2, post: 0.12 } as const;
/** The stand on the west touchline: its footprint, its rows (each `rise` higher and `tread` further back) and its roof. */
export const ISLA_STAND = { west: ISLA_X + 73, east: ISLA_X + 82, north: 84, south: 114, rows: 8, rise: 0.42, tread: 0.9, roof: 7.2 } as const;
/** The floodlight masts' height. */
export const ISLA_FLOODLIGHT_HEIGHT = 22;
/** Two basketball courts side by side, each 15 by 28, their long sides north-south. */
export const ISLA_COURTS: readonly Area[] = [
  { west: ISLA_X + 39, east: ISLA_X + 54, north: 72, south: 100 },
  { west: ISLA_X + 55.5, east: ISLA_X + 70.5, north: 72, south: 100 },
];
/** The tennis court (a doubles court and its run-off, 18 by 36) and the chain-link fence round it, 3.5 m high. */
export const ISLA_TENNIS: Area = { west: ISLA_X + 195, east: ISLA_X + 213, north: 72, south: 108 };
export const TENNIS_FENCE = 3.5;
/** The fence's gate: a gap in its north side, from x to x + 2. */
export const TENNIS_GATE_X = ISLA_X + 202;
/** The clubhouse south of the tennis court: one storey with a flat roof, its door on its north side. */
export const ISLA_CLUBHOUSE: Area & { height: number } = { west: ISLA_X + 194, east: ISLA_X + 214, north: 112, south: 124, height: 4.2 };

/** The park's bounds on the ground (for the client's draw range, the map and the tests). */
export const ISLA_SPORTS_BOUNDS: Area = { west: ISLA_X + 37, east: ISLA_X + 217, north: 70, south: 126 };

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** Each goal's mouth centre (on its goal line) and which way the net runs back from it (-1 west, +1 east). */
export const ISLA_GOALS: readonly { x: number; z: number; back: -1 | 1 }[] = [
  { x: ISLA_PITCH.west, z: (ISLA_PITCH.north + ISLA_PITCH.south) / 2, back: -1 },
  { x: ISLA_PITCH.east, z: (ISLA_PITCH.north + ISLA_PITCH.south) / 2, back: 1 },
];

/** A goal's frame: two posts and the crossbar on the goal line (the net is drawn only). */
export function goalBoxes(g: (typeof ISLA_GOALS)[number]): StaticBox[] {
  const { width, height, post } = ISLA_GOAL;
  const [n, s] = [g.z - width / 2 - post, g.z + width / 2 + post];
  const [w, e] = g.back < 0 ? [g.x - post, g.x] : [g.x, g.x + post];
  return [box(w, e, 0, height, n, n + post), box(w, e, 0, height, s - post, s), box(w, e, height, height + post, n, s)];
}

/** Where the columns under the stand roof's front edge stand (z). */
export function standColumns(): number[] {
  const { north, south } = ISLA_STAND;
  const n = Math.round((south - north) / 7.5);
  return Array.from({ length: n + 1 }, (_, i) => north + 0.2 + ((south - north - 0.4) * i) / n);
}

/** The stand's rows as steps (the lowest at the touchline end), its back wall, and the roof slab on it. */
export function standBoxes(): StaticBox[] {
  const { west, east, north, south, rows, rise, tread, roof } = ISLA_STAND;
  const out: StaticBox[] = [];
  for (let r = 0; r < rows; r++) out.push(box(east - (r + 1) * tread, east - r * tread, 0, (r + 1) * rise, north, south));
  const back = east - rows * tread;
  out.push(box(west, back, 0, roof, north, south));
  out.push(box(west, east + 1.2, roof, roof + 0.3, north, south));
  // Slim columns carry the roof's front edge, one at each end and every 7.5 m between.
  for (const z of standColumns()) out.push(box(east + 0.75, east + 0.95, 0, roof, z - 0.1, z + 0.1));
  return out;
}

/** The floodlight masts: one off each corner of the pitch, outside the run-off. */
export const ISLA_FLOODLIGHTS: readonly { x: number; z: number }[] = [
  { x: ISLA_PITCH.west - 4, z: ISLA_PITCH.north - 2 },
  { x: ISLA_PITCH.east + 4, z: ISLA_PITCH.north - 2 },
  { x: ISLA_PITCH.west - 4, z: ISLA_PITCH.south + 2 },
  { x: ISLA_PITCH.east + 4, z: ISLA_PITCH.south + 2 },
];

/**
 * Each basketball court's two hoops: the pole's foot, 0.9 m behind the baseline, and which way the board faces. The
 * board stands 1.2 m inside the baseline, on an arm out from the pole (HOOP_REACH).
 */
export const HOOP_REACH = 2.1;
export function hoopsOf(c: Area): { x: number; z: number; facing: 1 | -1 }[] {
  const x = (c.west + c.east) / 2;
  return [
    { x, z: c.north - 0.9, facing: 1 },
    { x, z: c.south + 0.9, facing: -1 },
  ];
}

/** The tennis fence: four sides of chain link (thin, full height), the north side split by the gate. */
export function tennisFenceBoxes(): StaticBox[] {
  const { west: w, east: e, north: n, south: s } = ISLA_TENNIS;
  const t = 0.08;
  const h = TENNIS_FENCE;
  return [
    box(w, TENNIS_GATE_X, 0, h, n - t, n),
    box(TENNIS_GATE_X + 2, e, 0, h, n - t, n),
    box(w, e, 0, h, s, s + t),
    box(w - t, w, 0, h, n - t, s + t),
    box(e, e + t, 0, h, n - t, s + t),
  ];
}

/** Every solid in the park. */
export function islaSportsStatics(): StaticBox[] {
  const c = ISLA_CLUBHOUSE;
  return [
    ...ISLA_GOALS.flatMap(goalBoxes),
    ...standBoxes(),
    ...ISLA_FLOODLIGHTS.map((f) => box(f.x - 0.3, f.x + 0.3, 0, ISLA_FLOODLIGHT_HEIGHT, f.z - 0.3, f.z + 0.3)),
    ...ISLA_COURTS.flatMap(hoopsOf).map((h) => box(h.x - 0.1, h.x + 0.1, 0, 3.4, h.z - 0.1, h.z + 0.1)),
    ...tennisFenceBoxes(),
    box(c.west, c.east, 0, c.height, c.north, c.south),
  ];
}
