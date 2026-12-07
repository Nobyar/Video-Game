import { buildViaduct, planPath, type Viaduct } from '../viaduct';
import type { Ramp, Road } from './block';
import { CAYO_PILAR_ROADS, PILAR_MIDDLE, PILAR_RAMP, PILAR_RAMP_JOINS, PILAR_STREET_WIDTH } from './cayo-pilar';
import { CROSSING_Z } from './isla-larga';
import { HIGHWAY_DECK_WIDTH, HIGHWAY_PROFILE } from './isla-highway';

/**
 * Cayo Pilar's interchange (docs/FORK-ROADMAP.md, line F2): a diamond. Each carriageway has an exit and an entrance,
 * one-lane ramps on their own girders running beside the deck (no crossing at road level, only diverges and merges up
 * top). Each ramp runs PILAR_RAMP.join metres alongside the deck at its height, where the deck's barriers open
 * (isla-highway.ts RAMP_OPENINGS), then PILAR_RAMP.descent metres down to the ground, where it carries on as a short
 * ramp street across the middle avenue (a signalled crossing there, like any of the island's).
 *
 *  - South side (eastbound): off at x 381, down to the ramp street at x 616; on from the ramp street at x 676, up to
 *    merge by x 911.
 *  - North side (westbound): off at x 911, down to x 676; on from x 616, up to merge by x 381.
 *
 * West of the middle avenue the ramps are low over the ground between the end street and the avenue, so the outer
 * avenues stop at the frontage streets (cayo-pilar.ts); the end streets pass under them high up.
 */

/** One lane between barriers: 3.65 m, a 1.2 m left and 2.4 m right shoulder, the barriers' feet (m). */
export const SLIP_WIDTH = 7.5;
/** A ramp's girder under its road (m). */
export const SLIP_DEPTH = 1.8;
/** Fastest a ramp is driven (m/s, 56 mph); lanes.ts slows it for curves (these are straight). */
export const SLIP_SPEED = 25;
/** How far traffic runs alongside the highway before a ramp's own lane starts (or after it ends), lanes.ts. */
const JOIN_RUN = 30;
/** Road height where a ramp meets its street (the island's roads stand a couple of centimetres over the ground). */
const GROUND_H = 0.02;

/** Each ramp's centreline (z): its inner edge against the deck's outer edge. */
export const RAMP_SOUTH_Z = CROSSING_Z + HIGHWAY_DECK_WIDTH / 2 + SLIP_WIDTH / 2;
export const RAMP_NORTH_Z = CROSSING_Z - HIGHWAY_DECK_WIDTH / 2 - SLIP_WIDTH / 2;

/** The island's two-lane streets put traffic 2.5 m right of the centre line (lanes.ts LANE_OFFSET). */
const STREET_LANE = 2.5;

/**
 * The ramp streets: from the west ramps' feet to the east ramps', across the middle avenue. Each lies so that its lane
 * the ramps use runs on in line with them: the south street's eastbound lane on the south ramps' line, the north
 * street's westbound lane on the north ramps'.
 */
export const PILAR_RAMP_ROADS: readonly Road[] = [
  { axis: 'ew', at: RAMP_SOUTH_Z - STREET_LANE, width: PILAR_STREET_WIDTH, from: PILAR_MIDDLE - PILAR_RAMP.street, to: PILAR_MIDDLE + PILAR_RAMP.street },
  { axis: 'ew', at: RAMP_NORTH_Z + STREET_LANE, width: PILAR_STREET_WIDTH, from: PILAR_MIDDLE - PILAR_RAMP.street, to: PILAR_MIDDLE + PILAR_RAMP.street },
];

/** The deck's grade at x (rise per metre east). */
const deckGrade = (x: number): number => (HIGHWAY_PROFILE(x + 0.5) - HIGHWAY_PROFILE(x - 0.5)) / 1;

/** The rounded ends of a ramp's slope (m): its crest off the deck's grade and its sag onto the level street. */
const ROUND = 40;

/**
 * A ramp's slope over `len` metres from its top (height h0, grade g0 going down it, away from the deck) to the ground
 * at h1, level there: a vertical curve at each end and a constant grade between, the gentlest that fits.
 */
function slope(t: number, len: number, h0: number, g0: number, h1: number): number {
  const [A, B] = [ROUND, ROUND];
  const gm = (h1 - h0 - (g0 * A) / 2) / (len - A / 2 - B / 2);
  const u = Math.min(len, Math.max(0, t));
  const hA = h0 + ((g0 + gm) * A) / 2;
  if (u < A) return h0 + g0 * u + ((gm - g0) * u * u) / (2 * A);
  if (u <= len - B) return hA + gm * (u - A);
  const w = u - (len - B);
  return hA + gm * (len - A - B) + gm * w - (gm * w * w) / (2 * B);
}

/**
 * A straight ramp along z from x `from`, heading east (dir 1) or west (-1). An exit starts on the deck (its join, then
 * down); an entrance starts on the ground (up, then its join).
 */
function ramp(id: string, z: number, from: number, dir: 1 | -1, exit: boolean): Ramp {
  const { join, descent } = PILAR_RAMP;
  const length = join + descent;
  const path = planPath(from, z, dir > 0 ? 0 : Math.PI, [{ line: length }]).map((p) => ({ x: p.x, z: p.z }));
  // Where the join meets the slope, and the deck's height and grade (along the ramp's way) there.
  const turn = exit ? join : descent;
  const xTurn = from + dir * turn;
  const [hTurn, gTurn] = [HIGHWAY_PROFILE(xTurn), deckGrade(xTurn) * dir];
  const height = (s: number, x: number): number => {
    if (exit) return s <= join ? HIGHWAY_PROFILE(x) : slope(s - join, descent, hTurn, gTurn, GROUND_H);
    // An entrance's slope is an exit's run backwards: from its top (at the join) down to its foot.
    return s >= descent ? HIGHWAY_PROFILE(x) : slope(descent - s, descent, hTurn, -gTurn, GROUND_H);
  };
  const viaduct = buildViaduct({
    id,
    path,
    height,
    width: SLIP_WIDTH,
    depth: SLIP_DEPTH,
    // Open on the deck's side (its left, either way) along the join.
    gaps: [exit ? { side: -1, s0: -1, s1: join } : { side: -1, s0: descent, s1: length + 1 }],
  });
  return { viaduct, laneFrom: exit ? JOIN_RUN : 0, laneTo: exit ? length : length - JOIN_RUN, speed: SLIP_SPEED };
}

const { west, east } = PILAR_RAMP_JOINS;
const footWest = PILAR_MIDDLE - PILAR_RAMP.street;
const footEast = PILAR_MIDDLE + PILAR_RAMP.street;

export const PILAR_RAMPS: readonly Ramp[] = [
  // Eastbound off, south side: from the west opening down to the ramp street.
  ramp('ramp-pilar-eb-off', RAMP_SOUTH_Z, west.from, 1, true),
  // Eastbound on, south side: from the ramp street up to the east opening.
  ramp('ramp-pilar-eb-on', RAMP_SOUTH_Z, footEast, 1, false),
  // Westbound off, north side: from the east opening down to the ramp street.
  ramp('ramp-pilar-wb-off', RAMP_NORTH_Z, east.to, -1, true),
  // Westbound on, north side: from the ramp street up to the west opening.
  ramp('ramp-pilar-wb-on', RAMP_NORTH_Z, footWest, -1, false),
];
/** Whether (x, z) is on one of the island's streets or its sidewalks (a ramp's column stands clear of them). */
function onStreet(x: number, z: number): boolean {
  return [...CAYO_PILAR_ROADS, ...PILAR_RAMP_ROADS].some((r) => {
    const [u, v] = r.axis === 'ns' ? [x, z] : [z, x];
    return Math.abs(u - r.at) < r.width / 2 + 3 + RAMP_COLUMN && v > r.from - 3 && v < r.to + 3;
  });
}

/** Column spacing under a ramp (m), its column's size (m), and the least clearance under its girder for one to stand. */
export const RAMP_COLUMN_SPACING = 36;
export const RAMP_COLUMN = 1.8;
const COLUMN_CLEAR = 1.5;

/**
 * Where a ramp's columns stand: under its girder's middle every RAMP_COLUMN_SPACING metres, wherever the girder is high
 * enough over the ground (`ground(x, z)`) for one and not on a street. Their tops are the girder's soffit; `yaw` turns the column's long
 * side across the road. Shared, so the client draws them and the physics stands a collider in each on land.
 */
export function rampColumns(v: Viaduct, ground: (x: number, z: number) => number): { x: number; z: number; top: number; foot: number; yaw: number }[] {
  const out: { x: number; z: number; top: number; foot: number; yaw: number }[] = [];
  const length = v.s.at(-1)!;
  for (let s = RAMP_COLUMN_SPACING / 2; s < length; s += RAMP_COLUMN_SPACING) {
    const i = Math.max(0, v.s.findIndex((q) => q >= s));
    const p = v.points[i]!;
    const top = p.h - v.depth;
    const foot = ground(p.x, p.z);
    if (top - foot < COLUMN_CLEAR || onStreet(p.x, p.z)) continue;
    const next = v.points[Math.min(v.points.length - 1, i + 1)]!;
    out.push({ x: p.x, z: p.z, top, foot, yaw: Math.atan2(next.x - p.x, next.z - p.z) + Math.PI / 2 });
  }
  return out;
}

export const PILAR_RAMP_VIADUCTS: readonly Viaduct[] = PILAR_RAMPS.map((r) => r.viaduct);
