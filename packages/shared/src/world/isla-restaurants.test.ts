import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import {
  BAR,
  DINING_ROOM,
  DINING_TABLE,
  DINING_TABLES,
  ISLA_RESTAURANT,
  ISLA_RESTAURANT_NAMES,
  ISLA_RESTAURANTS,
  ISLA_RESTAURANTS_BOUNDS,
  KITCHEN_DEPTH,
  WALK_IN,
  WALK_IN_RESTAURANT,
  islaRestaurantStatics,
} from './isla-restaurants';
import { inland, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { ISLA_AIRPORT_ROAD_CLEAR, ISLA_SPORTS_BOUNDS } from './isla-sports';
import { ISLA_BEACH_SETS, LIFEGUARD_STANDS } from './isla-beach';
import { ISLA_RESORTS } from './isla-resorts';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_BUSINESSES } from './isla-businesses';
import { islaStatics } from './isla-city';
import { mapPois } from './map';

beforeAll(() => initPhysics());

const inside = (p: { x: number; z: number }, a: { west: number; east: number; north: number; south: number }) => p.x >= a.west && p.x <= a.east && p.z >= a.north && p.z <= a.south;

describe("Isla Larga's beachfront restaurants", () => {
  it('builds four named restaurants, Casa Marea the walk-in', () => {
    expect(ISLA_RESTAURANTS.map((r) => r.name)).toEqual([...ISLA_RESTAURANT_NAMES]);
    expect(ISLA_RESTAURANTS.filter((r) => r.walkIn).map((r) => r.name)).toEqual([WALK_IN_RESTAURANT]);
    expect(mapPois(CITY).some((p) => p.name === WALK_IN_RESTAURANT)).toBe(true);
  });

  it('lines them up on dry ground by the south beach, clear of the airport road, the sports park, roads and the rest of the city', () => {
    const { west, east } = ISLA_AIRPORT_ROAD_CLEAR;
    for (const r of ISLA_RESTAURANTS) {
      for (const [x, z] of [[r.west, r.north], [r.east, r.north], [r.west, r.south], [r.east, r.south]] as const) expect(inland(x, z), `${r.name} ${x} ${z}`).toBeGreaterThan(2);
      expect(r.east <= west || r.west >= east, r.name).toBe(true);
      expect(overlaps(r, ISLA_SPORTS_BOUNDS)).toBe(false);
      for (const road of ISLA_ROADS) expect(overlaps(r, roadBand(road, 3)), r.name).toBe(false);
      for (const o of ISLA_RESTAURANTS) if (o !== r) expect(overlaps(r, o, ISLA_RESTAURANT.gap - 0.01)).toBe(false);
      for (const o of [...ISLA_RESORTS, ...ISLA_HOMES, ...ISLA_BUSINESSES]) expect(overlaps(r, o)).toBe(false);
      for (const s of [...ISLA_BEACH_SETS, ...LIFEGUARD_STANDS]) expect(inside(s, r), `${r.name} ${s.x} ${s.z}`).toBe(false);
      expect(inside({ x: r.west, z: r.north }, ISLA_RESTAURANTS_BOUNDS) && inside({ x: r.east, z: r.south }, ISLA_RESTAURANTS_BOUNDS)).toBe(true);
    }
  });

  it('sets the walk-in\'s tables inside the dining room, off the aisle from the door and clear of the bar and the kitchen pass', () => {
    const mid = (WALK_IN.west + WALK_IN.east) / 2;
    expect(DINING_TABLES.length).toBeGreaterThanOrEqual(6);
    for (const t of DINING_TABLES) {
      expect(t.x - DINING_TABLE.radius).toBeGreaterThan(DINING_ROOM.west);
      expect(t.x + DINING_TABLE.radius).toBeLessThan(BAR.west - 0.6);
      expect(t.z - DINING_TABLE.radius).toBeGreaterThan(DINING_ROOM.north + KITCHEN_DEPTH + 0.5);
      expect(t.z + DINING_TABLE.radius).toBeLessThan(DINING_ROOM.south);
      expect(Math.abs(t.x - mid)).toBeGreaterThanOrEqual(1.6);
    }
  });

  it('makes the closed ones solid and leaves the walk-in\'s door and terrace gap open as far as the kitchen pass', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaRestaurantStatics()));
    const physics = new PhysicsWorld(CITY);
    for (const r of ISLA_RESTAURANTS) {
      const mid = (r.west + r.east) / 2;
      // From the sand south of the rail, straight north through the gap in it at waist height.
      const hit = physics.raycast(mid, 1, r.south + 1, 0, 0, -1, 30);
      expect(hit, r.name).not.toBeNull();
      if (r.walkIn) expect(hit!.t, r.name).toBeCloseTo(r.south + 1 - (DINING_ROOM.north + KITCHEN_DEPTH + 0.25), 1);
      else expect(hit!.t, r.name).toBeCloseTo(r.south + 1 - r.front, 1);
    }
    // Beside the door, the walk-in's front wall stops you.
    const wall = physics.raycast(WALK_IN.west + 1, 1, WALK_IN.front + 0.5, 0, 0, -1, 5);
    expect(wall?.t).toBeCloseTo(0.5, 1);
  });
});
