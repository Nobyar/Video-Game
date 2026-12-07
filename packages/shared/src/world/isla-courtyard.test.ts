import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { COURTYARD_BENCHES, COURTYARD_CENTRE, COURTYARD_FOUNTAIN, COURTYARD_NAME, COURTYARD_PLANTER, COURTYARD_PLANTERS, COURTYARD_TABLES, ISLA_COURTYARD, islaCourtyardStatics } from './isla-courtyard';
import { inland, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { ISLA_BUSINESSES } from './isla-businesses';
import { ISLA_HOMES } from './isla-homes';
import { islaStatics } from './isla-city';
import { mapPois } from './map';

beforeAll(() => initPhysics());

const inside = (p: { x: number; z: number }, a: { west: number; east: number; north: number; south: number }, m = 0) => p.x >= a.west + m && p.x <= a.east - m && p.z >= a.north + m && p.z <= a.south - m;

describe("Isla Larga's courtyard", () => {
  it('fills the open middle of the downtown block, clear of its shops, homes and streets, on dry ground', () => {
    const c = ISLA_COURTYARD;
    expect(c.east - c.west).toBeGreaterThan(40);
    expect(c.south - c.north).toBeGreaterThan(12);
    for (const b of [...ISLA_BUSINESSES, ...ISLA_HOMES]) expect(overlaps(c, b), JSON.stringify(b)).toBe(false);
    for (const r of ISLA_ROADS) expect(overlaps(c, roadBand(r, 3))).toBe(false);
    for (const [x, z] of [[c.west, c.north], [c.east, c.south]] as const) expect(inland(x, z)).toBeGreaterThan(20);
    // Shops close it in on every side.
    expect(ISLA_BUSINESSES.some((b) => b.south <= c.north && b.south > c.north - 3 && b.east > c.west && b.west < c.east)).toBe(true);
    expect(ISLA_BUSINESSES.some((b) => b.north >= c.south && b.north < c.south + 3 && b.east > c.west && b.west < c.east)).toBe(true);
    expect(mapPois(CITY).some((p) => p.name === COURTYARD_NAME)).toBe(true);
  });

  it('keeps the planters, benches and tables inside it and apart, the fountain in the middle', () => {
    const c = ISLA_COURTYARD;
    const F = COURTYARD_FOUNTAIN;
    for (const p of COURTYARD_PLANTERS) expect(inside(p, c, COURTYARD_PLANTER.size / 2)).toBe(true);
    for (const b of COURTYARD_BENCHES) {
      expect(inside(b, c, 1)).toBe(true);
      expect(Math.hypot(b.x - COURTYARD_CENTRE.x, b.z - COURTYARD_CENTRE.z)).toBeGreaterThan(F.radius + 1.2);
    }
    expect(COURTYARD_TABLES.length).toBeGreaterThanOrEqual(12);
    for (const t of COURTYARD_TABLES) {
      expect(inside(t, c, 0.9)).toBe(true);
      for (const p of COURTYARD_PLANTERS) expect(Math.max(Math.abs(t.x - p.x), Math.abs(t.z - p.z))).toBeGreaterThan(COURTYARD_PLANTER.size / 2 + 1);
      for (const b of COURTYARD_BENCHES) expect(Math.hypot(t.x - b.x, t.z - b.z)).toBeGreaterThan(1.8);
    }
  });

  it('makes the fountain, planters and benches solid and leaves a way round the fountain', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaCourtyardStatics()));
    const physics = new PhysicsWorld(CITY);
    const m = COURTYARD_CENTRE;
    const F = COURTYARD_FOUNTAIN;
    // Knee-high, walking east at the fountain: the rim stops you about one radius out.
    const hit = physics.raycast(m.x - 4, 0.3, m.z, 1, 0, 0, 8);
    expect(hit?.t).toBeGreaterThan(4 - F.radius - 0.2);
    expect(hit?.t).toBeLessThan(4 - F.radius + 0.5);
    // Above the rim, the pedestal stops you instead.
    expect(physics.raycast(m.x - 4, 1.5, m.z, 1, 0, 0, 8)?.t).toBeCloseTo(4 - 0.3, 1);
    // Along the north table row's aisle, between the tables and the benches, the courtyard runs end to end.
    const aisle = ISLA_COURTYARD.north + 3.3;
    expect(physics.raycast(ISLA_COURTYARD.west + 6, 0.3, aisle, 1, 0, 0, ISLA_COURTYARD.east - ISLA_COURTYARD.west - 12)).toBeNull();
  });
});
