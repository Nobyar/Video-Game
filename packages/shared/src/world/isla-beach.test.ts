import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { knockableProps, PropKind } from '../props';
import { loungerAt } from '../leisure/beach';
import { CITY } from './city';
import { ISLA_BEACH_SETS, LIFEGUARD_STAND, LIFEGUARD_STANDS, islaBeachStatics, lifeguardBox } from './isla-beach';
import { inland } from './isla-districts';
import { ISLA_LARGA, ISLA_OUTLINE, ISLA_X } from './isla-larga';
import { ISLA_AIRPORT_ROAD_CLEAR } from './isla-sports';
import { polygonDistance } from './block';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

describe("Isla Larga's beach furniture", () => {
  it('leaves the airport road\'s landing on the south shore bare', () => {
    const { west, east } = ISLA_AIRPORT_ROAD_CLEAR;
    for (const s of ISLA_BEACH_SETS) for (const p of [s, loungerAt(s, 0), loungerAt(s, 1)]) expect(p.x < west - 1 || p.x > east + 1, `${p.x} ${p.z}`).toBe(true);
    for (const l of LIFEGUARD_STANDS) expect(l.x < west - 2 || l.x > east + 2).toBe(true);
  });


  it('lines the east and south beaches with umbrella sets on the dry sand, spaced apart', () => {
    expect(ISLA_BEACH_SETS.length).toBeGreaterThanOrEqual(18);
    expect(ISLA_BEACH_SETS.some((s) => s.x > ISLA_X + 212)).toBe(true);
    expect(ISLA_BEACH_SETS.some((s) => s.z > 115)).toBe(true);
    for (const s of ISLA_BEACH_SETS) {
      for (const p of [s, loungerAt(s, 0), loungerAt(s, 1)]) {
        const d = inland(p.x, p.z);
        expect(d, `${p.x} ${p.z}`).toBeGreaterThan(1.5);
        expect(d, `${p.x} ${p.z}`).toBeLessThan(9);
      }
      for (const o of ISLA_BEACH_SETS) if (o !== s) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(4.5);
    }
  });

  it("points every lounger's feet out to sea", () => {
    for (const s of ISLA_BEACH_SETS) {
      // A metre past the feet (local +x) is nearer the sea than a metre past the head.
      const [fx, fz] = [s.x + Math.cos(s.yaw) * 2, s.z - Math.sin(s.yaw) * 2];
      const [hx, hz] = [s.x - Math.cos(s.yaw) * 2, s.z + Math.sin(s.yaw) * 2];
      expect(polygonDistance(ISLA_OUTLINE, fx, fz)).toBeGreaterThan(polygonDistance(ISLA_OUTLINE, hx, hz) + 3);
    }
  });

  it('makes the sets knockable props, after Harbor Key\'s and in set order', () => {
    const props = knockableProps(CITY).filter((p) => (p.kind === PropKind.Lounger || p.kind === PropKind.Umbrella) && p.x > ISLA_LARGA.west - 10);
    expect(props).toHaveLength(ISLA_BEACH_SETS.length * 3);
    ISLA_BEACH_SETS.forEach((s, i) => {
      const u = props[i * 3 + 2]!;
      expect([u.kind, u.x, u.z]).toEqual([PropKind.Umbrella, s.x, s.z]);
      expect(props[i * 3]!.id + 2).toBe(u.id);
    });
  });

  it('puts three lifeguard stands on the sand looking out to sea, their huts solid, and clear under the deck', () => {
    expect(LIFEGUARD_STANDS).toHaveLength(3);
    expect(islaStatics()).toEqual(expect.arrayContaining(islaBeachStatics()));
    const physics = new PhysicsWorld(CITY);
    for (const g of LIFEGUARD_STANDS) {
      expect(inland(g.x, g.z)).toBeGreaterThan(3);
      const b = lifeguardBox(g);
      // A ray in from the sea at hut height hits its front; one at knee height passes under the deck.
      const [nx, nz] = [Math.cos(g.yaw), -Math.sin(g.yaw)];
      const hit = physics.raycast(g.x + nx * 8, LIFEGUARD_STAND.deck + 1, g.z + nz * 8, -nx, 0, -nz, 12);
      expect(hit?.t).toBeCloseTo(8 - b.hx, 1);
      const under = physics.raycast(g.x + nx * 8, 0.6, g.z + nz * 8, -nx, 0, -nz, 12);
      expect(under === null || under.t > 8 + b.hx - 0.5).toBe(true);
    }
  });
});
