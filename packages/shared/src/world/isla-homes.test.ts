import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { ISLA_HOME, ISLA_HOMES, homeBox, homeFront, hasIsla, islaHomeStatics } from './isla-homes';
import { ISLA_COAST_CLEAR, ISLA_DOWNTOWN, ISLA_EAST_SHORE, ISLA_LANDING, ISLA_SPORTS, inland, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

describe("Isla Larga's homes", () => {
  it('builds a neighbourhood of houses round downtown', () => {
    expect(hasIsla(CITY.lands)).toBe(true);
    expect(ISLA_HOMES.length).toBeGreaterThanOrEqual(30);
    expect(new Set(ISLA_HOMES.map((h) => h.id)).size).toBe(ISLA_HOMES.length);
    // Some of each kind, so the street doesn't repeat one house.
    expect(ISLA_HOMES.some((h) => h.storeys === 1) && ISLA_HOMES.some((h) => h.storeys === 2)).toBe(true);
    expect(ISLA_HOMES.some((h) => h.roof === 'hip') && ISLA_HOMES.some((h) => h.roof === 'flat')).toBe(true);
  });

  it('keeps every house on dry ground, off the streets, sidewalks and the other districts, and apart from its neighbours', () => {
    for (const h of ISLA_HOMES) {
      for (const [x, z] of [[h.west, h.north], [h.east, h.north], [h.west, h.south], [h.east, h.south]] as const) expect(inland(x, z), `home ${h.id}`).toBeGreaterThanOrEqual(ISLA_COAST_CLEAR);
      for (const r of ISLA_ROADS) expect(overlaps(h, roadBand(r)), `home ${h.id} on ${r.axis} ${r.at}`).toBe(false);
      for (const a of [ISLA_DOWNTOWN, ISLA_SPORTS, ISLA_EAST_SHORE, ISLA_LANDING]) expect(overlaps(h, a)).toBe(false);
      for (const o of ISLA_HOMES) if (o !== h) expect(overlaps(h, o, 1), `homes ${h.id} and ${o.id}`).toBe(false);
    }
  });

  it('faces each house onto its street across a front yard', () => {
    for (const h of ISLA_HOMES) {
      const f = homeFront(h);
      const band = roadBand(h.road);
      // A step out of the front door, past the yard, is on the street's sidewalk.
      const [x, z] = [f.x + f.nx * (ISLA_HOME.setback + 0.5), f.z + f.nz * (ISLA_HOME.setback + 0.5)];
      expect(x >= band.west && x <= band.east && z >= band.north && z <= band.south, `home ${h.id}`).toBe(true);
    }
  });

  it('makes each house solid in the world: a ray from the path hits its front wall', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaHomeStatics()));
    const physics = new PhysicsWorld(CITY);
    const h = ISLA_HOMES[0]!;
    const b = homeBox(h);
    const f = homeFront(h);
    // Out on the path, looking at the door: the front wall is just ahead.
    const [x, z] = [f.x + f.nx * 3, f.z + f.nz * 3];
    const hit = physics.raycast(x, 1.2, z, -f.nx, 0, -f.nz, 10);
    expect(hit, 'ray at the front wall').not.toBeNull();
    expect(hit!.t).toBeGreaterThan(2.8);
    expect(hit!.t).toBeLessThan(3.2);
    expect(b.hy * 2).toBeCloseTo(h.height, 6);
  });
});
