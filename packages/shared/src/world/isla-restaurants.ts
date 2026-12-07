import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';
import { ISLA_AIRPORT_ROAD_CLEAR } from './isla-sports';

/**
 * Isla Larga's beachfront restaurants (docs/FORK-ROADMAP.md, A10): a row of four along the south shore, between the
 * sports park and the beach (three west of the airport road, one east of it), each facing the sea over a railed terrace. Three are closed buildings (one collider each);
 * the fourth, Casa Marea, is a walk-in: a door in its front wall opens onto a dining room with tables, a bar counter
 * and the kitchen pass at the back. Its walls, roof, counter and tables are solid, so the room is walked through, not
 * through its furniture.
 */
export const ISLA_RESTAURANT = {
  /** The west three's first lot (x), each lot's width, and the lots' north and south edges (z): south of the sports park's runoff, short of the sand. */
  west: ISLA_X + 110,
  width: 18.5,
  north: 128,
  south: 139,
  gap: 3,
  /** The building's depth from the lot's back (north); the rest, to the south edge, is the terrace. */
  depth: 8,
  /** Ceiling height inside and the roof slab's thickness. */
  height: 3.6,
  roof: 0.3,
  /** Walls: thickness, the door's width and height (in the middle of the front wall). */
  wall: 0.25,
  door: 2,
  doorHeight: 2.4,
  /** The terrace rail: height and thickness, with a gap opposite the door. */
  rail: 1,
  railThick: 0.12,
} as const;

export interface IslaRestaurant extends Area {
  name: string;
  /** The walk-in one: its walls, roof and furniture are solid and its door open; the rest are solid blocks. */
  walkIn: boolean;
  /** The building's front wall (z); the terrace runs from here to `south`. */
  front: number;
  /** Index into the client's palette. */
  colour: number;
}

export const ISLA_RESTAURANT_NAMES = ['La Concha', 'Casa Marea', 'Pelican Grill', 'Blue Hook Fish House'] as const;
/** Which of them is the walk-in. */
export const WALK_IN_RESTAURANT = 'Casa Marea';

export const ISLA_RESTAURANTS: readonly IslaRestaurant[] = (() => {
  const R = ISLA_RESTAURANT;
  return ISLA_RESTAURANT_NAMES.map((name, i) => {
    // The last one stands across the airport road from the rest.
    const west = i < 3 ? R.west + i * (R.width + R.gap) : ISLA_AIRPORT_ROAD_CLEAR.east + 2;
    return { name, west, east: west + R.width, north: R.north, south: R.south, front: R.north + R.depth, walkIn: name === WALK_IN_RESTAURANT, colour: i };
  });
})();

export const WALK_IN = ISLA_RESTAURANTS.find((r) => r.walkIn)!;

/** A dining table: centre, and a seat on each side (x). Round tops, 0.9 m across. */
export interface DiningTable {
  x: number;
  z: number;
}
export const DINING_TABLE = { radius: 0.45, height: 0.75 } as const;
/** The bar counter along the walk-in's east wall: its box on the ground (stools stand on its west side). */
export const BAR_COUNTER = { depth: 0.7, height: 1.05 } as const;

/** The walk-in's dining room, inside its walls. */
export const DINING_ROOM: Area = (() => {
  const w = ISLA_RESTAURANT.wall;
  return { west: WALK_IN.west + w, east: WALK_IN.east - w, north: WALK_IN.north + w, south: WALK_IN.front - w };
})();

/** The kitchen pass: a counter across the back (north) of the room, the kitchen behind it walled off. */
export const KITCHEN_DEPTH = 1.6;

/** The bar along the room's east wall, from the kitchen pass to short of the front. */
export const BAR: Area = { west: DINING_ROOM.east - BAR_COUNTER.depth, east: DINING_ROOM.east, north: DINING_ROOM.north + KITCHEN_DEPTH + 0.2, south: DINING_ROOM.south - 1.4 };

/** Two rows of tables between the door's aisle and the bar, clear of the kitchen pass and the walls. */
export const DINING_TABLES: readonly DiningTable[] = (() => {
  const room = DINING_ROOM;
  const mid = (WALK_IN.west + WALK_IN.east) / 2;
  const out: DiningTable[] = [];
  const zs = [room.north + KITCHEN_DEPTH + 1.3, room.south - 1.1];
  for (const z of zs) {
    for (let x = room.west + 1.3; x <= BAR.west - 1.4; x += 2.6) {
      // Keep an aisle from the door straight in.
      if (Math.abs(x - mid) < 1.6) continue;
      out.push({ x, z });
    }
  }
  return out;
})();

/** Every restaurant's solids: a block for each closed one; the walk-in's walls (door left open), roof, kitchen pass, bar
 * and tables; and every terrace's rail, open opposite the middle of the front. */
export function islaRestaurantStatics(): StaticBox[] {
  const R = ISLA_RESTAURANT;
  const out: StaticBox[] = [];
  for (const r of ISLA_RESTAURANTS) {
    const cx = (r.west + r.east) / 2;
    const w = r.east - r.west;
    const top = R.height + R.roof;
    if (!r.walkIn) out.push({ x: cx, y: top / 2, z: (r.north + r.front) / 2, hx: w / 2, hy: top / 2, hz: (r.front - r.north) / 2 });
    else {
      const t = R.wall;
      const h = R.height;
      const depth = r.front - r.north;
      const side = (w - R.door) / 2;
      out.push(
        { x: cx, y: h / 2, z: r.north + t / 2, hx: w / 2, hy: h / 2, hz: t / 2 },
        { x: r.west + t / 2, y: h / 2, z: (r.north + r.front) / 2, hx: t / 2, hy: h / 2, hz: depth / 2 },
        { x: r.east - t / 2, y: h / 2, z: (r.north + r.front) / 2, hx: t / 2, hy: h / 2, hz: depth / 2 },
        { x: r.west + side / 2, y: h / 2, z: r.front - t / 2, hx: side / 2, hy: h / 2, hz: t / 2 },
        { x: r.east - side / 2, y: h / 2, z: r.front - t / 2, hx: side / 2, hy: h / 2, hz: t / 2 },
        // Over the door, up to the ceiling.
        { x: cx, y: (R.doorHeight + h) / 2, z: r.front - t / 2, hx: R.door / 2, hy: (h - R.doorHeight) / 2, hz: t / 2 },
        { x: cx, y: h + R.roof / 2, z: (r.north + r.front) / 2, hx: w / 2, hy: R.roof / 2, hz: depth / 2 },
        // The kitchen pass, counter height, across the back of the room.
        { x: cx, y: BAR_COUNTER.height / 2, z: DINING_ROOM.north + KITCHEN_DEPTH, hx: (DINING_ROOM.east - DINING_ROOM.west) / 2, hy: BAR_COUNTER.height / 2, hz: 0.25 },
        { x: (BAR.west + BAR.east) / 2, y: BAR_COUNTER.height / 2, z: (BAR.north + BAR.south) / 2, hx: (BAR.east - BAR.west) / 2, hy: BAR_COUNTER.height / 2, hz: (BAR.south - BAR.north) / 2 },
        ...DINING_TABLES.map((d) => ({ x: d.x, y: DINING_TABLE.height / 2, z: d.z, hx: DINING_TABLE.radius * 0.8, hy: DINING_TABLE.height / 2, hz: DINING_TABLE.radius * 0.8 })),
      );
    }
    // The terrace rail: both ends and the front, open in the middle of the front.
    const rt = R.railThick;
    const y = R.rail / 2;
    const deck = r.south - r.front;
    const half = (w - R.door - 1) / 2;
    out.push(
      { x: r.west + rt / 2, y, z: r.front + deck / 2, hx: rt / 2, hy: R.rail / 2, hz: deck / 2 },
      { x: r.east - rt / 2, y, z: r.front + deck / 2, hx: rt / 2, hy: R.rail / 2, hz: deck / 2 },
      { x: r.west + half / 2, y, z: r.south - rt / 2, hx: half / 2, hy: R.rail / 2, hz: rt / 2 },
      { x: r.east - half / 2, y, z: r.south - rt / 2, hx: half / 2, hy: R.rail / 2, hz: rt / 2 },
    );
  }
  return out;
}

export const ISLA_RESTAURANTS_BOUNDS: Area = { west: ISLA_RESTAURANTS[0]!.west, east: ISLA_RESTAURANTS[ISLA_RESTAURANTS.length - 1]!.east, north: ISLA_RESTAURANT.north, south: ISLA_RESTAURANT.south };
