import type { StaticBox } from '../casino/geometry';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_RUNWAY, AIRPORT_SPUR_X } from './isla-larga';

/**
 * The airport's terminal: a passenger hall on the apron just west of the spur road, between the control tower and the
 * drawbridge's road. Plan (metres, x east, z south): the hall is 32 x 30 m and 9 m high. Its landside front is the
 * east wall on the spur road, with the entrance (6 m wide) in its middle; inside, check-in desks run along the west
 * wall and rows of seats fill the south half; the airside doors (6 m wide) are in the south wall. From them a marked
 * crossing leads over the apron road to the gate stand: paving from the road to the runway's edge, with a boarding
 * shelter where passengers wait. So a walker goes road, entrance, hall, gates, runway, as through any terminal.
 *
 * Everything solid is a collider (airportTerminalStatics), so the server, prediction and bullets agree on it; the
 * client draws the same parts (client airport-terminal-view.ts).
 */
export const TERMINAL = {
  west: AIRPORT_SPUR_X - 42,
  east: AIRPORT_SPUR_X - 10,
  north: AIRPORT_ISLAND.north + 10,
  south: AIRPORT_ISLAND.north + 40,
  height: 9,
  wall: 0.4,
  roof: 0.4,
  /** Door openings: their width and head. */
  door: 6,
  doorHead: 3.2,
} as const;

const T = TERMINAL;
/** The landside entrance's centre (z) in the east wall, and the airside doors' centre (x) in the south wall. */
export const TERMINAL_ENTRANCE_Z = (T.north + T.south) / 2;
export const TERMINAL_GATE_X = (T.west + T.east) / 2;

/** The check-in desks: a run of counters along the west wall. */
export const TERMINAL_DESKS = { x0: T.west + 3.2, x1: T.west + 4.4, z0: T.north + 3, z1: T.north + 15, top: 1.1 } as const;
/** Seat rows in the south half, each a bench running east-west (centre z), from x0 to x1. */
export const TERMINAL_SEATS = { x0: T.west + 4, x1: T.east - 12, rows: [T.south - 12, T.south - 8.5, T.south - 5] as readonly number[], depth: 1.1, top: 0.45 } as const;

/** The gate stand: paving from the apron road's south kerb to the runway's north edge, in front of the airside doors. */
export const GATE_STAND = {
  west: TERMINAL_GATE_X - 24,
  east: TERMINAL_GATE_X + 24,
  north: AIRPORT_APRON_Z + 5,
  south: AIRPORT_RUNWAY.z - AIRPORT_RUNWAY.width / 2,
} as const;
/** The boarding shelter on the stand: a flat roof on four posts, where the crossing arrives (back from the kerb's palms and lamps). */
export const GATE_SHELTER = { west: TERMINAL_GATE_X - 9, east: TERMINAL_GATE_X + 9, north: GATE_STAND.north + 4, south: GATE_STAND.north + 9, post: 0.3, clear: 3.1, roof: 0.3 } as const;
/** The crossing over the apron road, from the airside doors to the shelter: its centre line (x) and width. */
export const GATE_CROSSING = { x: TERMINAL_GATE_X, width: 5, north: AIRPORT_APRON_Z - 5, south: AIRPORT_APRON_Z + 5 } as const;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** The hall's shell, in a fixed order: north wall, west wall, the east wall's two piers and lintel, the south wall's two piers and lintel, the roof slab. */
export function terminalShell(): StaticBox[] {
  const { west: w, east: e, north: n, south: s, height: h, wall: t, roof, door, doorHead } = T;
  const [ez0, ez1] = [TERMINAL_ENTRANCE_Z - door / 2, TERMINAL_ENTRANCE_Z + door / 2];
  const [gx0, gx1] = [TERMINAL_GATE_X - door / 2, TERMINAL_GATE_X + door / 2];
  return [
    box(w, e, 0, h, n, n + t),
    box(w, w + t, 0, h, n + t, s - t),
    box(e - t, e, 0, h, n + t, ez0),
    box(e - t, e, 0, h, ez1, s - t),
    box(e - t, e, doorHead, h, ez0, ez1),
    box(w, gx0, 0, h, s - t, s),
    box(gx1, e, 0, h, s - t, s),
    box(gx0, gx1, doorHead, h, s - t, s),
    box(w, e, h, h + roof, n, s),
  ];
}

/** What stands inside: the desk run and the seat rows. */
export function terminalFittings(): StaticBox[] {
  const d = TERMINAL_DESKS;
  const b = TERMINAL_SEATS;
  return [box(d.x0, d.x1, 0, d.top, d.z0, d.z1), ...b.rows.map((z) => box(b.x0, b.x1, 0, b.top, z - b.depth / 2, z + b.depth / 2))];
}

/** The boarding shelter's four posts and its roof. */
export function gateShelterStatics(): StaticBox[] {
  const g = GATE_SHELTER;
  const posts = [g.west, g.east - g.post].flatMap((x) => [g.north, g.south - g.post].map((z) => box(x, x + g.post, 0, g.clear, z, z + g.post)));
  return [...posts, box(g.west - 0.5, g.east + 0.5, g.clear, g.clear + g.roof, g.north - 0.5, g.south + 0.5)];
}

/** Every solid of the terminal and its gate stand. */
export function airportTerminalStatics(): StaticBox[] {
  return [...terminalShell(), ...terminalFittings(), ...gateShelterStatics()];
}
