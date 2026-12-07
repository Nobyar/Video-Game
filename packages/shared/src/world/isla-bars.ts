import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';
import { boardwalkAt } from './isla-boardwalk';
import { STAGE_LAWN } from './isla-stage';

/**
 * Isla Larga's bars. Two beach bars on the sand below the boardwalk, in the long gaps between the umbrella sets, each a
 * timber hut backed against the deck with a palm-thatch roof, a counter round its sea side with stools, and shelves of
 * bottles behind; and a stage bar at the edge of the Shoreline Stage's lawn, serving the crowd.
 *
 * All three are open: walk up to the counter from the sand or the lawn, or round its end and behind it. The counter,
 * the back wall and shelves, the roof posts and the stools are solid.
 */
export const ISLA_BAR = {
  /** Along the front (m), and from the back wall to the counter's front. */
  length: 7,
  depth: 4.6,
  /** The counter: its depth, height, and the gap left at one end to step behind it. */
  counter: 0.6,
  counterHeight: 1.1,
  gap: 1,
  /** The back wall's thickness and height; the roof's eaves and ridge heights; the posts' size. */
  wall: 0.2,
  wallHeight: 2.6,
  eaves: 2.6,
  ridge: 3.9,
  post: 0.18,
  /** Stools along the counter's front: spacing, seat height, radius. */
  stoolStep: 0.9,
  stoolHeight: 0.75,
  stoolRadius: 0.18,
  /** How far the beach bars stand seaward of the deck's edge. */
  offDeck: 0.6,
} as const;

export interface IslaBar {
  name: string;
  /** The middle of its back wall's foot, and its yaw: local +z (toward the counter) is (sin yaw, cos yaw). */
  x: number;
  z: number;
  yaw: number;
  colour: number;
}

export const ISLA_BAR_NAMES = ['The Sandbar', 'Driftwood Bar', 'Low Tide'] as const;

/** Distances along the boardwalk of the two beach bars: the middles of the long gaps between umbrella sets. */
export const BEACH_BAR_AT: readonly number[] = [53, 95];

export const ISLA_BARS: readonly IslaBar[] = (() => {
  const out: IslaBar[] = BEACH_BAR_AT.map((s, i) => {
    const p = boardwalkAt(s);
    // Backed against the deck, facing the sea.
    return { name: ISLA_BAR_NAMES[i]!, x: p.x + p.nx * ISLA_BAR.offDeck, z: p.z + p.nz * ISLA_BAR.offDeck, yaw: Math.atan2(p.nx, p.nz), colour: i };
  });
  // The stage bar: on the lawn's east edge, its back to the sea, facing west across the lawn.
  out.push({ name: ISLA_BAR_NAMES[2], x: ISLA_X + 230.5, z: (STAGE_LAWN.north + STAGE_LAWN.south) / 2, yaw: -Math.PI / 2, colour: 2 });
  return out;
})();

/** A point (u along the front, v out from the back wall toward the counter) of bar b in world x, z. */
export function barPoint(b: IslaBar, u: number, v: number): { x: number; z: number } {
  const c = Math.cos(b.yaw);
  const s = Math.sin(b.yaw);
  return { x: b.x + u * c + v * s, z: b.z - u * s + v * c };
}

/** The stools' places (local u, v) in front of the counter. */
export function barStools(): { u: number; v: number }[] {
  const B = ISLA_BAR;
  const out: { u: number; v: number }[] = [];
  const v = B.depth + 0.45;
  for (let u = -B.length / 2 + 0.7; u <= B.length / 2 - B.gap - 0.5; u += B.stoolStep) out.push({ u, v });
  return out;
}

/** Bar b's footprint on the ground, stools included, as an axis-aligned box round its turned corners. */
export function barBounds(b: IslaBar): Area {
  const B = ISLA_BAR;
  const pts = [[-B.length / 2, 0], [B.length / 2, 0], [-B.length / 2, B.depth + 0.8], [B.length / 2, B.depth + 0.8]].map(([u, v]) => barPoint(b, u!, v!));
  return { west: Math.min(...pts.map((p) => p.x)), east: Math.max(...pts.map((p) => p.x)), north: Math.min(...pts.map((p) => p.z)), south: Math.max(...pts.map((p) => p.z)) };
}

/** A box in bar b's frame (centre u, y, v; half sizes along u, y, v), turned with it. */
function local(b: IslaBar, u: number, y: number, v: number, hu: number, hy: number, hv: number): StaticBox {
  const p = barPoint(b, u, v);
  return { x: p.x, y, z: p.z, hx: hu, hy, hz: hv, ry: b.yaw };
}

export function islaBarStatics(): StaticBox[] {
  const B = ISLA_BAR;
  const out: StaticBox[] = [];
  for (const b of ISLA_BARS) {
    // Back wall with its shelves in front of it.
    out.push(local(b, 0, B.wallHeight / 2, B.wall / 2 + 0.2, B.length / 2, B.wallHeight / 2, B.wall / 2 + 0.2));
    // The counter along the front, short of one end, and a return at the other end back toward the wall.
    const run = B.length - B.gap;
    out.push(local(b, -B.gap / 2, B.counterHeight / 2, B.depth - B.counter / 2, run / 2, B.counterHeight / 2, B.counter / 2));
    out.push(local(b, -B.length / 2 + B.counter / 2, B.counterHeight / 2, B.depth / 2 + 0.9, B.counter / 2, B.counterHeight / 2, B.depth / 2 - 0.9));
    // Roof posts at the front corners.
    for (const u of [-B.length / 2 + B.post / 2, B.length / 2 - B.post / 2]) out.push(local(b, u, B.eaves / 2, B.depth + 0.3, B.post / 2, B.eaves / 2, B.post / 2));
    for (const s of barStools()) out.push(local(b, s.u, B.stoolHeight / 2, s.v, B.stoolRadius * 0.8, B.stoolHeight / 2, B.stoolRadius * 0.8));
  }
  return out;
}

export const ISLA_BARS_BOUNDS: Area = (() => {
  const all = ISLA_BARS.map(barBounds);
  return { west: Math.min(...all.map((a) => a.west)), east: Math.max(...all.map((a) => a.east)), north: Math.min(...all.map((a) => a.north)), south: Math.max(...all.map((a) => a.south)) };
})();
