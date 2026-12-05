import type { Road } from './block';
import type { Facing } from './venues';
import { polygonDistance } from './block';
import { CROSSING_Z, ISLA_AV_EAST, ISLA_AV_SHORE, ISLA_AV_WEST, ISLA_OUTLINE, ISLA_ROADS, ISLA_ST_NORTH, ISLA_ST_SOUTH, ISLA_WEST_SHORE, ISLA_X } from './isla-larga';

/**
 * How Isla Larga's ground is shared out (docs/FORK-ROADMAP.md, line A): downtown inside the first grid (businesses),
 * neighbourhoods round it (homes), the south for the sports fields, the east shore for the boardwalk, its casinos and
 * resorts, and the boulevard's west end, under where the highway comes down, left open. Each district is a box on the
 * ground (x west..east, z north..south). Lots are cut along the streets' frontages, clear of the beach.
 */
export interface Area {
  west: number;
  east: number;
  north: number;
  south: number;
}

/** Inside the first grid: the avenues, the grid's streets and the boulevard round it. */
export const ISLA_DOWNTOWN: Area = { west: ISLA_AV_WEST + 5, east: ISLA_AV_EAST - 5, north: ISLA_ST_NORTH + 5, south: ISLA_ST_SOUTH - 5 };
/** South of the grid's south street: the sports complex and its fields. */
export const ISLA_SPORTS: Area = { west: ISLA_AV_SHORE - 40, east: ISLA_AV_EAST + 60, north: ISLA_ST_SOUTH + 5, south: 200 };
/** East of the east avenue: the beach, the boardwalk and the casinos and resorts along it. */
export const ISLA_EAST_SHORE: Area = { west: ISLA_AV_EAST + 5, east: ISLA_X + 307, north: ISLA_ST_NORTH - 5, south: ISLA_ST_SOUTH + 5 };
/** The boulevard's west end, west of the shore avenue: under the highway's landing. */
export const ISLA_LANDING: Area = { west: ISLA_WEST_SHORE - 20, east: ISLA_AV_SHORE - 5, north: CROSSING_Z - 35, south: CROSSING_Z + 35 };

/** Every Isla street keeps a 3 m sidewalk each side. */
export const ISLA_SIDEWALK = 3;
/** Nothing is built nearer the coast than this (the beach's 9 m of dry sand and a margin). */
export const ISLA_COAST_CLEAR = 12;

export const overlaps = (a: Area, b: Area, gap = 0): boolean => a.west < b.east + gap && b.west < a.east + gap && a.north < b.south + gap && b.north < a.south + gap;

/** A road's paved band and sidewalks, as a box. */
export function roadBand(r: Road, extra = 0): Area {
  const half = r.width / 2 + ISLA_SIDEWALK + extra;
  return r.axis === 'ew' ? { west: r.from - extra, east: r.to + extra, north: r.at - half, south: r.at + half } : { west: r.at - half, east: r.at + half, north: r.from - extra, south: r.to + extra };
}

/** How far (x, z) is inland of Isla's coast (negative at sea). */
export const inland = (x: number, z: number): number => -polygonDistance(ISLA_OUTLINE, x, z);


/** A lot cut along a street: its footprint, and the way its front faces. */
export interface Lot extends Area {
  /** Which way its front faces: toward the street it fronts. */
  facing: Facing;
  /** The street it fronts. */
  road: Road;
}

export interface LotRule {
  /** Frontage (along the street) and depth of each lot's building, metres. */
  width: number;
  depth: number;
  /** Gap between neighbours along the street, and from the sidewalk to the front (the front yard). */
  gap: number;
  setback: number;
  /** Lots must lie inside one of these. */
  within: readonly Area[];
  /** ...and clear of all of these, by `gap`. */
  avoid: readonly Area[];
  /** Least room between two lots that don't share a frontage (back to back, or round a corner). */
  clearance: number;
  /** Streets to cut lots along (default every Isla street, the east-west ones first). */
  roads?: readonly Road[];
}

/**
 * Lots along both sides of the streets, in street order: each footprint `width` along the street and `depth` back
 * from it, `setback` behind the sidewalk, inside `within`, clear of every street and sidewalk, of the areas to avoid,
 * of the lots already cut and of the beach. Deterministic: the same streets give the same lots.
 */
export function frontageLots(rule: LotRule): Lot[] {
  const lots: Lot[] = [];
  const bands = ISLA_ROADS.map((r) => roadBand(r));
  for (const r of rule.roads ?? [...ISLA_ROADS].sort((a, b) => (a.axis === b.axis ? 0 : a.axis === 'ew' ? -1 : 1))) {
    for (const side of [-1, 1] as const) {
      const front = r.at + side * (r.width / 2 + ISLA_SIDEWALK + rule.setback);
      const back = front + side * rule.depth;
      const [a0, a1] = [Math.min(front, back), Math.max(front, back)];
      for (let t = r.from; t + rule.width <= r.to; t += 1) {
        const lot: Lot =
          r.axis === 'ew'
            ? { west: t, east: t + rule.width, north: a0, south: a1, facing: side < 0 ? 's' : 'n', road: r }
            : { west: a0, east: a1, north: t, south: t + rule.width, facing: side < 0 ? 'e' : 'w', road: r };
        if (!rule.within.some((w) => lot.west >= w.west && lot.east <= w.east && lot.north >= w.north && lot.south <= w.south)) continue;
        if (rule.avoid.some((a) => overlaps(lot, a, rule.gap))) continue;
        if (bands.some((b) => overlaps(lot, b))) continue;
        if (lots.some((o) => overlaps(lot, o, o.road === r ? rule.gap : rule.clearance))) continue;
        const corners = [[lot.west, lot.north], [lot.east, lot.north], [lot.west, lot.south], [lot.east, lot.south], [(lot.west + lot.east) / 2, (lot.north + lot.south) / 2]] as const;
        if (corners.some(([x, z]) => inland(x, z) < ISLA_COAST_CLEAR)) continue;
        lots.push(lot);
        t += rule.width + rule.gap - 1;
      }
    }
  }
  return lots;
}

/** The whole island's box, for lots that may go anywhere the districts above leave free. */
export const ISLA_ANYWHERE: Area = { west: ISLA_X - 93, east: ISLA_X + 307, north: -200, south: 200 };

/** A deterministic hash of (seed, n) in [0, 1), for seeded variety in what the districts build. */
export function islaHash(seed: number, n: number): number {
  let h = (seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
