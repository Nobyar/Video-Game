import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { WATER_LEVEL } from '../water';
import { ISLA_MARINA_BERTHS, ISLA_MARINA_SPINE } from './isla-marina';

/**
 * The yachts moored at Puerto Isla (isla-marina.ts): a motor cruiser in each berth between the finger piers, bows out
 * to the west, and a larger motor yacht lying alongside the spine pier in the fairway. They're moored scenery, not
 * vehicles: their hulls and cabins are solid (a swimmer or a boat runs into them, a player can stand on their decks),
 * and they sit still on the water.
 */
export interface IslaYacht {
  name: string;
  /** The hull's middle on the water, and its heading: the bow points along (cos yaw, -sin yaw), like three's rotateY. */
  x: number;
  z: number;
  yaw: number;
  length: number;
  beam: number;
  /** How far the hull reaches below the water line, and how high its deck stands above it. */
  draft: number;
  freeboard: number;
  /** The cabin: its length along the deck (from just aft of the foredeck), and its height over the deck. */
  cabin: number;
  cabinHeight: number;
  /** A flybridge over the cabin. */
  flybridge: boolean;
  colour: number;
}

export const ISLA_YACHT_NAMES = ['Sea Lark', 'Blue Haven', 'Marisol II', 'Isla Bella'] as const;

/** How much water a moored hull keeps from the deck it lies against (m). */
export const YACHT_BERTH_GAP = 0.9;

export const ISLA_YACHTS: readonly IslaYacht[] = (() => {
  const out: IslaYacht[] = ISLA_MARINA_BERTHS.map((b, i): IslaYacht => {
    const length = 13;
    // Bow out to the west, the stern a little off the spine.
    const x = b.east - YACHT_BERTH_GAP - length / 2;
    return { name: ISLA_YACHT_NAMES[i]!, x, z: (b.north + b.south) / 2, yaw: Math.PI, length, beam: 4.2, draft: 1.1, freeboard: 1.3, cabin: 6, cabinHeight: 1.9, flybridge: i % 2 === 0, colour: i };
  });
  // The big one alongside the spine's west face, in the fairway, bow north.
  const fairway = { north: -88.5, south: -71.5 };
  const beam = 5.2;
  out.push({ name: ISLA_YACHT_NAMES[3], x: ISLA_MARINA_SPINE.west - YACHT_BERTH_GAP - beam / 2, z: (fairway.north + fairway.south) / 2, yaw: Math.PI / 2, length: 15, beam, draft: 1.3, freeboard: 1.7, cabin: 8, cabinHeight: 2.2, flybridge: true, colour: 3 });
  return out;
})();

/** A point (a along the hull from its middle toward the bow, b to starboard) of yacht y, in world x, z. */
export function yachtPoint(y: IslaYacht, a: number, b: number): { x: number; z: number } {
  const c = Math.cos(y.yaw);
  const s = Math.sin(y.yaw);
  // Local +x is the bow, local +z starboard; turned like three's rotateY(yaw).
  return { x: y.x + a * c + b * s, z: y.z - a * s + b * c };
}

/** The hull's footprint on the water, as an axis-aligned box round its turned corners. */
export function yachtBounds(y: IslaYacht): Area {
  const pts = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => yachtPoint(y, (a! * y.length) / 2, (b! * y.beam) / 2));
  return { west: Math.min(...pts.map((p) => p.x)), east: Math.max(...pts.map((p) => p.x)), north: Math.min(...pts.map((p) => p.z)), south: Math.max(...pts.map((p) => p.z)) };
}

/** The deck's height (y) and the hull's bottom. */
export const yachtDeckY = (y: IslaYacht): number => WATER_LEVEL + y.freeboard;
export const yachtKeelY = (y: IslaYacht): number => WATER_LEVEL - y.draft;

/** Where the cabin sits along the hull (its middle, from the hull's middle toward the bow). */
export const yachtCabinAt = (y: IslaYacht): number => y.length / 2 - 2.6 - y.cabin / 2;

export function islaYachtStatics(): StaticBox[] {
  const out: StaticBox[] = [];
  for (const y of ISLA_YACHTS) {
    const deck = yachtDeckY(y);
    const keel = yachtKeelY(y);
    // The hull, a little inside its widest lines (the bow narrows).
    out.push({ x: y.x, y: (deck + keel) / 2, z: y.z, hx: y.length * 0.47, hy: (deck - keel) / 2, hz: y.beam * 0.44, ry: y.yaw });
    const cab = yachtPoint(y, yachtCabinAt(y), 0);
    out.push({ x: cab.x, y: deck + y.cabinHeight / 2, z: cab.z, hx: y.cabin / 2, hy: y.cabinHeight / 2, hz: y.beam * 0.34, ry: y.yaw });
  }
  return out;
}

export const ISLA_YACHTS_BOUNDS: Area = (() => {
  const all = ISLA_YACHTS.map(yachtBounds);
  return { west: Math.min(...all.map((a) => a.west)), east: Math.max(...all.map((a) => a.east)), north: Math.min(...all.map((a) => a.north)), south: Math.max(...all.map((a) => a.south)) };
})();
