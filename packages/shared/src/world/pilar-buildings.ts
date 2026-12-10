import { createRng, type Rng } from '../rng';
import { insideLand, polygonDistance, type Footprint, type FootprintKind, type Road } from './block';
import {
  CAYO_PILAR,
  CAYO_PILAR_ROADS,
  PILAR_FRONTAGE_NORTH,
  PILAR_FRONTAGE_SOUTH,
  PILAR_LOBE_STREETS,
  PILAR_MIDDLE,
  PILAR_ST_NORTH,
  PILAR_ST_SHORE,
  PILAR_ST_SOUTH,
  PILAR_STREET_WIDTH,
} from './cayo-pilar';
import { AIRPORT_SPUR_X } from './isla-larga';
import { SIDEWALK } from './mainland';
import { PILAR_PARK } from './pilar-park';
import { PILAR_POLICE_LOT } from './pilar-police';
import { PILAR_CANAL_DISTRICT } from './pilar-canals';

/**
 * Cayo Pilar's buildings (docs/FORK-ROADMAP.md, line F4): the island's town, lots cut along its streets' frontages so
 * they follow the streets if those move. Every size: a few apartment blocks and office towers downtown round the middle
 * avenue either side of the highway, shops, cafés and garages along the frontage streets and the main cross streets,
 * and detached houses out on the shore streets and the south-east lobe.
 *
 * They are plain kit buildings (not walk-in, not destructible): the kit draws their facades from the footprint and the
 * street they face (kit-plan.ts), each is one box collider, and they stream by cell like the city's. Nothing stands in
 * the strip between the frontage streets: the highway, its ramps and the camps under it keep all of that.
 *
 * Seeded, so the server and every client lay out the same town.
 */

/**
 * Room kept clear for other things on the island: Ephue Bank's lot on avenue 500 (its own thread's), with a margin, and
 * Parque Pilar on the north shore (pilar-park.ts), the police station's block (pilar-police.ts), and the canal quarter
 * in the south-east lobe (pilar-canals.ts).
 */
export const PILAR_RESERVED: readonly { west: number; east: number; north: number; south: number }[] = [
  { west: 465, east: 498, north: 38, south: 69 },
  PILAR_PARK,
  PILAR_POLICE_LOT,
  PILAR_CANAL_DISTRICT,
];

/** From a street's centre line to the face of a building on it: half the street, the sidewalk, and a little apron. */
const FRONT = PILAR_STREET_WIDTH / 2 + SIDEWALK + 0.5;
/** Least gap from a building to the shore (inside the coast; the beach is outside it). */
const SHORE_CLEARANCE = 8;
/** Least gap between two buildings' walls (back to back, side by side or round a corner). */
const CLEARANCE = 2;
/** The strip (z) the highway, its ramps and the camps keep: from the north frontage street's far sidewalk to the south one's. */
const HIGHWAY_STRIP = { north: PILAR_FRONTAGE_NORTH + FRONT - 0.5, south: PILAR_FRONTAGE_SOUTH - FRONT + 0.5 } as const;
/** The airliners approach over the south-east lobe (the runway runs east-west south of it): only low houses there. */
const LOBE_NORTH = PILAR_LOBE_STREETS[0]! - FRONT - 20;
const LOBE_WEST = 820;
/** The airport spur off the south shore street, over the drawbridge (a road of the crossing's, not the island's). */
const SPUR: Road = { axis: 'ns', at: AIRPORT_SPUR_X, width: 10, from: PILAR_ST_SHORE - 5, to: 260 };

/** What a street's lots are for. */
type District = 'downtown' | 'main' | 'homes';

interface Plan {
  kind: FootprintKind;
  /** Frontage, depth and roof height, each as [least, most]. */
  w: readonly [number, number];
  d: readonly [number, number];
  h: readonly [number, number];
  /** Gap to the next lot along the street, [least, most]. */
  gap: readonly [number, number];
}

const PLANS: Record<string, Plan> = {
  house: { kind: 'house', w: [10, 13], d: [10, 12], h: [6.5, 7.5], gap: [4, 7] },
  shop: { kind: 'storefront', w: [12, 22], d: [12, 18], h: [7, 12], gap: [2, 4] },
  cafe: { kind: 'cafe', w: [12, 14], d: [10, 12], h: [6, 6.5], gap: [3, 5] },
  garage: { kind: 'garage', w: [14, 18], d: [10, 14], h: [7, 8], gap: [3, 5] },
  apartments: { kind: 'apartments', w: [14, 20], d: [14, 20], h: [12, 24], gap: [3, 6] },
  tower: { kind: 'tower', w: [15, 20], d: [15, 20], h: [26, 44], gap: [4, 8] },
};

/** Which plan a lot gets, by its district: weights over PLANS' keys. */
const MIX: Record<District, readonly (readonly [string, number])[]> = {
  downtown: [['tower', 3], ['apartments', 3], ['shop', 3], ['cafe', 1]],
  main: [['shop', 5], ['cafe', 2], ['garage', 2], ['apartments', 2]],
  homes: [['house', 8], ['apartments', 1], ['shop', 1]],
};

const pick = (rng: Rng, mix: readonly (readonly [string, number])[], plans: Record<string, Plan> = PLANS): Plan => {
  let r = rng.next() * mix.reduce((n, [, w]) => n + w, 0);
  for (const [key, w] of mix) if ((r -= w) < 0) return plans[key]!;
  return plans[mix[0]![0]]!;
};
const between = (rng: Rng, [a, b]: readonly [number, number]): number => a + rng.next() * (b - a);
/** Half-metre steps, so the kit's modules sit evenly and the numbers stay readable. */
const half = (v: number): number => Math.round(v * 2) / 2;

/** The district a road's lots belong to, at the point `along` it. */
function district(r: Road, along: number): District {
  const x = r.axis === 'ns' ? r.at : along;
  const z = r.axis === 'ew' ? r.at : along;
  const nearMiddle = Math.abs(x - PILAR_MIDDLE) < 110;
  if (nearMiddle && z > PILAR_ST_NORTH - 10 && z < PILAR_ST_SOUTH + 10) return 'downtown';
  if (z > LOBE_NORTH && x > LOBE_WEST) return 'homes';
  if (r.axis === 'ew' && (r.at === PILAR_FRONTAGE_NORTH || r.at === PILAR_FRONTAGE_SOUTH || r.at === PILAR_ST_NORTH || r.at === PILAR_ST_SOUTH)) return 'main';
  if (r.axis === 'ns' && r.at === PILAR_MIDDLE) return 'main';
  return 'homes';
}

interface Rect {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

const overlaps = (a: Rect, b: Rect, pad = 0): boolean => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.z0 < b.z1 + pad && a.z1 > b.z0 - pad;

/** A road and its sidewalks, as a rectangle. */
const corridor = (r: Road): Rect => {
  const half = r.width / 2 + SIDEWALK;
  return r.axis === 'ew' ? { x0: r.from, x1: r.to, z0: r.at - half, z1: r.at + half } : { x0: r.at - half, x1: r.at + half, z0: r.from, z1: r.to };
};

/** Whether a lot is on the island's grass, clear of the shore. */
function onIsland(b: Rect): boolean {
  const pts: [number, number][] = [];
  for (const fx of [0, 0.5, 1]) for (const fz of [0, 0.5, 1]) pts.push([b.x0 + (b.x1 - b.x0) * fx, b.z0 + (b.z1 - b.z0) * fz]);
  return pts.every(([x, z]) => insideLand(CAYO_PILAR, x, z) && polygonDistance(CAYO_PILAR.outline!, x, z) < -SHORE_CLEARANCE);
}

function layOut(): Footprint[] {
  const rng = createRng(0x9_b1d);
  const roads = [...CAYO_PILAR_ROADS, SPUR];
  const corridors = roads.map(corridor);
  const placed: Rect[] = [];
  const out: Footprint[] = [];
  const fits = (b: Rect, low: boolean): boolean =>
    onIsland(b) &&
    !(b.z1 > HIGHWAY_STRIP.north && b.z0 < HIGHWAY_STRIP.south) &&
    !corridors.some((c) => overlaps(b, c, 0.4)) &&
    !PILAR_RESERVED.some((r) => overlaps(b, { x0: r.west, x1: r.east, z0: r.north, z1: r.south })) &&
    !placed.some((p) => overlaps(b, p, CLEARANCE)) &&
    (low || b.z1 < LOBE_NORTH || b.x1 < LOBE_WEST);
  for (const r of CAYO_PILAR_ROADS) {
    for (const side of [-1, 1] as const) {
      let at = r.from + 1;
      while (at < r.to - 8) {
        const d = district(r, at);
        const plan = pick(rng, MIX[d]);
        const w = half(between(rng, plan.w));
        const depth = half(between(rng, plan.d));
        const h = half(between(rng, plan.h));
        const near = r.at + side * FRONT;
        const far = near + side * depth;
        const [a0, a1] = [at, at + w];
        const [c0, c1] = [Math.min(near, far), Math.max(near, far)];
        const rect: Rect = r.axis === 'ew' ? { x0: a0, x1: a1, z0: c0, z1: c1 } : { x0: c0, x1: c1, z0: a0, z1: a1 };
        if (a1 <= r.to && fits(rect, h <= 8)) {
          placed.push(rect);
          out.push({
            id: `pilar-${out.length}`,
            kind: plan.kind,
            x: (rect.x0 + rect.x1) / 2,
            z: (rect.z0 + rect.z1) / 2,
            w: rect.x1 - rect.x0,
            d: rect.z1 - rect.z0,
            h,
          });
          at = a1 + half(between(rng, plan.gap));
        } else at += 3;
      }
    }
  }
  return out;
}

/** Every building on Cayo Pilar, appended after the city's (so no earlier building's index, and pane ids, move). */
export const PILAR_BUILDINGS: readonly Footprint[] = layOut();

/**
 * The infill (the owner's ask of 2026-12-09, "more buildings to fill the island"): the corners the street frontages
 * left empty, packed in rows with their own seed, so the town's lots above don't move. Each zone has its own mix and
 * the side its buildings front onto (the bay, the sea, or the street beside them), since most stand back from a street.
 */
interface InfillZone {
  name: string;
  area: { west: number; east: number; north: number; south: number };
  mix: readonly (readonly [string, number])[];
  /** The face its buildings front onto; 'road' faces each one toward the nearest street. */
  front: 'n' | 'e' | 's' | 'w' | 'road';
  /** The least gap between two of the zone's buildings. */
  gap: number;
}

const INFILL_PLANS: Record<string, Plan> = {
  ...PLANS,
  flats: { kind: 'apartments', w: [16, 24], d: [12, 16], h: [12, 20], gap: [6, 8] },
  offices: { kind: 'tower', w: [16, 22], d: [14, 18], h: [16, 26], gap: [5, 7] },
  bayCafe: { kind: 'cafe', w: [10, 14], d: [8, 10], h: [6, 6.5], gap: [3, 5] },
  smallFlats: { kind: 'apartments', w: [12, 16], d: [10, 13], h: [10, 15], gap: [4, 6] },
  smallOffices: { kind: 'tower', w: [12, 16], d: [11, 14], h: [14, 20], gap: [4, 6] },
};

export const PILAR_INFILL_ZONES: readonly InfillZone[] = [
  // The south-west corner, west of the south shore street's end: an apartment complex round its courtyards.
  { name: 'Residencias Pilar Sur', area: { west: 300, east: 570, north: 92, south: 170 }, mix: [['flats', 4], ['smallFlats', 3], ['shop', 1]], front: 's', gap: 7 },
  // The north-west corner between the park and the north frontage street: offices, shops and flats.
  { name: 'Pilar Norte', area: { west: 300, east: 497, north: -175, south: -118 }, mix: [['offices', 2], ['smallOffices', 2], ['shop', 2], ['smallFlats', 2]], front: 'e', gap: 5 },
  // The north shore east of the park, behind the north street's lots: a row of cafés looking out over the bay.
  { name: 'El Malecón', area: { west: 655, east: 975, north: -235, south: -186 }, mix: [['bayCafe', 4], ['shop', 1]], front: 'n', gap: 3 },
  // The west and east shores beyond the end streets.
  { name: 'west shore', area: { west: 300, east: 357, north: -118, south: 92 }, mix: [['smallFlats', 3], ['shop', 2], ['cafe', 1]], front: 'e', gap: 4 },
  { name: 'east shore', area: { west: 948, east: 995, north: -186, south: 236 }, mix: [['smallFlats', 2], ['shop', 2], ['house', 2]], front: 'w', gap: 4 },
  // Last, the blocks' insides behind the street lots, town-wide: back-lot flats, garages and workshops off the streets.
  { name: 'back lots', area: { west: 300, east: 995, north: -175, south: 170 }, mix: [['smallFlats', 3], ['garage', 3], ['shop', 1]], front: 'road', gap: 6 },
];

/** The side of `r` that faces the nearest of `corridors` (by the gap between them). */
function nearestSide(r: Rect, corridors: readonly Rect[]): 'n' | 'e' | 's' | 'w' {
  let best = Infinity;
  let side: 'n' | 'e' | 's' | 'w' = 's';
  for (const c of corridors) {
    const across = c.x0 < r.x1 && c.x1 > r.x0;
    const along = c.z0 < r.z1 && c.z1 > r.z0;
    const options: [number, 'n' | 'e' | 's' | 'w'][] = [];
    if (across) options.push([r.z0 - c.z1, 'n'], [c.z0 - r.z1, 's']);
    if (along) options.push([r.x0 - c.x1, 'w'], [c.x0 - r.x1, 'e']);
    for (const [gap, s] of options) if (gap >= 0 && gap < best) [best, side] = [gap, s];
  }
  return side;
}

function layOutInfill(): Footprint[] {
  const rng = createRng(0x1_f111);
  const corridors = [...CAYO_PILAR_ROADS, SPUR].map(corridor);
  const town: Rect[] = PILAR_BUILDINGS.map((q) => ({ x0: q.x - q.w / 2, x1: q.x + q.w / 2, z0: q.z - q.d / 2, z1: q.z + q.d / 2 }));
  const placed: Rect[] = [];
  const out: Footprint[] = [];
  const fits = (r: Rect, low: boolean, pad: number): boolean =>
    onIsland(r) &&
    !(r.z1 > HIGHWAY_STRIP.north && r.z0 < HIGHWAY_STRIP.south) &&
    !corridors.some((c) => overlaps(r, c, 1)) &&
    !PILAR_RESERVED.some((q) => overlaps(r, { x0: q.west, x1: q.east, z0: q.north, z1: q.south }, CLEARANCE)) &&
    !town.some((q) => overlaps(r, q, CLEARANCE + 1)) &&
    !placed.some((q) => overlaps(r, q, pad)) &&
    (low || r.z1 < LOBE_NORTH || r.x1 < LOBE_WEST);
  // Row by row, 2 m apart, each spot trying a lot both ways round: the shore strips are shallow and ragged.
  for (const zone of PILAR_INFILL_ZONES) {
    const { west, east, north, south } = zone.area;
    for (let z = north; z < south; z += 2) {
      for (let x = west; x < east; ) {
        const def = pick(rng, zone.mix, INFILL_PLANS);
        const [a, c] = [half(between(rng, def.w)), half(between(rng, def.d))];
        const h = half(between(rng, def.h));
        const fit = ([[a, c], [c, a]] as const).map(([w, d]): Rect => ({ x0: x, x1: x + w, z0: z, z1: z + d })).find((r) => r.x1 <= east && r.z1 <= south && fits(r, h <= 8, zone.gap));
        if (fit) {
          placed.push(fit);
          const [w, d] = [fit.x1 - fit.x0, fit.z1 - fit.z0];
          out.push({ id: `pilar-infill-${out.length}`, kind: def.kind, x: x + w / 2, z: z + d / 2, w, d, h, front: zone.front === 'road' ? nearestSide(fit, corridors) : zone.front });
          x += w + zone.gap;
        } else x += 2;
      }
    }
  }
  return out;
}

/** The infill's buildings, appended after the town's. */
export const PILAR_INFILL: readonly Footprint[] = layOutInfill();

