import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { ISLA_BUSINESS_NAMES, ISLA_BUSINESSES, businessBox, islaBusinessStatics } from './isla-businesses';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_DOWNTOWN, ISLA_SIDEWALK, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

describe("Isla Larga's businesses", () => {
  it('fills downtown with shops and offices, each with its own name', () => {
    expect(ISLA_BUSINESSES.length).toBeGreaterThanOrEqual(20);
    expect(ISLA_BUSINESSES.length).toBeLessThanOrEqual(ISLA_BUSINESS_NAMES.length);
    expect(new Set(ISLA_BUSINESSES.map((b) => b.name)).size).toBe(ISLA_BUSINESSES.length);
    expect(new Set(ISLA_BUSINESSES.map((b) => b.floors)).size).toBeGreaterThan(2);
  });

  it('builds each one inside downtown, up to its sidewalk but off it, clear of its neighbours and of every home', () => {
    for (const b of ISLA_BUSINESSES) {
      expect(b.west >= ISLA_DOWNTOWN.west && b.east <= ISLA_DOWNTOWN.east && b.north >= ISLA_DOWNTOWN.north && b.south <= ISLA_DOWNTOWN.south, b.name).toBe(true);
      for (const r of ISLA_ROADS) expect(overlaps(b, roadBand(r)), `${b.name} on ${r.axis} ${r.at}`).toBe(false);
      // Its front is on its street's sidewalk edge.
      const front = { n: b.north, s: b.south, e: b.east, w: b.west }[b.facing];
      const edge = b.road.at + (b.facing === 'n' || b.facing === 'w' ? 1 : -1) * (b.road.width / 2 + ISLA_SIDEWALK);
      expect(front, b.name).toBeCloseTo(edge, 6);
      for (const o of ISLA_BUSINESSES) if (o !== b) expect(overlaps(b, o, 0.5), `${b.name} and ${o.name}`).toBe(false);
      for (const h of ISLA_HOMES) expect(overlaps(b, h)).toBe(false);
    }
  });

  it('makes each building solid: a ray down the sidewalk at its shopfront stops at the glass line', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaBusinessStatics()));
    const physics = new PhysicsWorld(CITY);
    const b = ISLA_BUSINESSES[0]!;
    const box = businessBox(b);
    expect(box.hy * 2).toBeCloseTo(b.height, 6);
    const n = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[b.facing] as [number, number];
    const [x, z] = [box.x + n[0] * (box.hx + 2), box.z + n[1] * (box.hz + 2)];
    const hit = physics.raycast(x, 1.5, z, -n[0], 0, -n[1], 10);
    expect(hit).not.toBeNull();
    expect(hit!.t).toBeCloseTo(2, 1);
  });
});
