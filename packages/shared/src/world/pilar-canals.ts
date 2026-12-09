import type { StaticBox } from '../casino/geometry';
import type { Bounds, CanalRect } from './block';
import { PILAR_CANALS } from './cayo-pilar';

/**
 * Cayo Pilar's canals (the water is cut in cayo-pilar.ts PILAR_CANALS): what stands round it. Concrete seawalls line
 * every edge, flush with the bank, except where two canals meet and at the slipways; arched footbridges cross the main
 * canal to each islet, the short canals between the islets, and the south canal to the strip of shore beyond it.
 *
 * Walls and bridges are solid (pilarCanalStatics): a bridge's deck a hand's height over the bank (people step up onto
 * it; a car's wheels don't climb it), its railings either side. The client draws them (client pilar-canals-view.ts).
 */
export const PILAR_CANALS_NAME = 'Los Canales';

/** The canal quarter: the lobe south of its south street's sidewalk, the canals and their islets, to the shore. Kept free of the town's lots. */
export const PILAR_CANAL_DISTRICT: Bounds = { west: 836, east: 962, north: 238, south: 320 };

/** A seawall: one straight run along a canal's edge, inside the water, from the floor up to the bank. */
export interface Seawall {
  axis: 'ew' | 'ns';
  /** The edge's line (z for 'ew', x for 'ns'), and the run along it. */
  at: number;
  from: number;
  to: number;
  /** Which way the water lies from the edge: +1 toward +z or +x, -1 the other way. */
  water: 1 | -1;
}
export const SEAWALL = { thickness: 0.4 } as const;

const sideOf = (r: CanalRect, side: 'n' | 's' | 'e' | 'w'): Seawall =>
  side === 'n' ? { axis: 'ew', at: r.north, from: r.west, to: r.east, water: 1 }
  : side === 's' ? { axis: 'ew', at: r.south, from: r.west, to: r.east, water: -1 }
  : side === 'w' ? { axis: 'ns', at: r.west, from: r.north, to: r.south, water: 1 }
  : { axis: 'ns', at: r.east, from: r.north, to: r.south, water: -1 };

/** Cuts the spans where another canal lies across the edge (a junction) out of a run, leaving the walled pieces. */
function walled(w: Seawall, own: CanalRect): Seawall[] {
  let pieces: [number, number][] = [[w.from, w.to]];
  for (const o of PILAR_CANALS.rects) {
    if (o === own) continue;
    // The other canal touches this edge from the far side: its span along the edge is open water.
    const [lo, hi, near, far] = w.axis === 'ew' ? [o.west, o.east, o.north, o.south] : [o.north, o.south, o.west, o.east];
    const touches = w.water === 1 ? far === w.at : near === w.at;
    if (!touches) continue;
    pieces = pieces.flatMap(([a, b]): [number, number][] => (hi <= a || lo >= b ? [[a, b]] : [...(lo > a ? [[a, lo] as [number, number]] : []), ...(hi < b ? [[hi, b] as [number, number]] : [])]));
  }
  return pieces.filter(([a, b]) => b - a > 0.05).map(([from, to]) => ({ ...w, from, to }));
}

/** Every seawall: each canal's four edges, less its junctions and its slipway ends. */
export const PILAR_SEAWALLS: readonly Seawall[] = PILAR_CANALS.rects.flatMap((r) =>
  (['n', 's', 'e', 'w'] as const).filter((side) => !r.ramps?.some((q) => q.side === side)).flatMap((side) => walled(sideOf(r, side), r)),
);

/** A footbridge: its middle, the way it crosses (along x or along z), its span (bank to bank, plus its landings) and width. */
export interface Footbridge {
  x: number;
  z: number;
  /** 'ns': it crosses an east-west canal, running north-south; 'ew' the other way. */
  axis: 'ns' | 'ew';
  length: number;
}
export const FOOTBRIDGE = { width: 2.6, deck: 0.16, rail: 1.05, rise: 0.9, landing: 1.2 } as const;

const [MAIN, WEST_CUT, EAST_CUT, SOUTH] = PILAR_CANALS.rects as [CanalRect, CanalRect, CanalRect, CanalRect];
const across = (r: CanalRect, along: number, axis: 'ns' | 'ew'): Footbridge =>
  axis === 'ns'
    ? { x: along, z: (r.north + r.south) / 2, axis, length: r.south - r.north + 2 * FOOTBRIDGE.landing }
    : { x: (r.west + r.east) / 2, z: along, axis, length: r.east - r.west + 2 * FOOTBRIDGE.landing };
const midIslet = PILAR_CANALS.islets[0]!;

/** The footbridges: over the main canal to each islet, between the islets, and over the south canal. */
export const PILAR_FOOTBRIDGES: readonly Footbridge[] = [
  across(MAIN, (MAIN.west + WEST_CUT.west) / 2, 'ns'),
  across(MAIN, (midIslet.west + midIslet.east) / 2, 'ns'),
  across(MAIN, (EAST_CUT.east + MAIN.east) / 2, 'ns'),
  across(WEST_CUT, (midIslet.north + midIslet.south) / 2, 'ew'),
  across(EAST_CUT, (midIslet.north + midIslet.south) / 2, 'ew'),
  across(SOUTH, (midIslet.west + midIslet.east) / 2, 'ns'),
];

/** A footbridge's box on the ground. */
export function footbridgeBounds(b: Footbridge): Bounds {
  const [hl, hw] = [b.length / 2, FOOTBRIDGE.width / 2];
  return b.axis === 'ns' ? { west: b.x - hw, east: b.x + hw, north: b.z - hl, south: b.z + hl } : { west: b.x - hl, east: b.x + hl, north: b.z - hw, south: b.z + hw };
}

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** The canals' solids: the seawalls (floor to bank), and each footbridge's deck and railings. */
export function pilarCanalStatics(): StaticBox[] {
  const out: StaticBox[] = [];
  const T = SEAWALL.thickness;
  const y0 = PILAR_CANALS.floor - 0.5;
  for (const w of PILAR_SEAWALLS) {
    const [a, b] = [w.at, w.at + w.water * T];
    out.push(w.axis === 'ew' ? box(w.from, w.to, y0, 0, Math.min(a, b), Math.max(a, b)) : box(Math.min(a, b), Math.max(a, b), y0, 0, w.from, w.to));
  }
  const F = FOOTBRIDGE;
  for (const fb of PILAR_FOOTBRIDGES) {
    const r = footbridgeBounds(fb);
    out.push(box(r.west, r.east, -0.3, F.deck, r.north, r.south));
    // The railings along both long sides.
    if (fb.axis === 'ns') for (const x of [r.west, r.east - 0.08]) out.push(box(x, x + 0.08, F.deck, F.deck + F.rail, r.north + F.landing * 0.5, r.south - F.landing * 0.5));
    else for (const z of [r.north, r.south - 0.08]) out.push(box(r.west + F.landing * 0.5, r.east - F.landing * 0.5, F.deck, F.deck + F.rail, z, z + 0.08));
  }
  return out;
}
