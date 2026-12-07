import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { BOARDWALK, BOARDWALK_FIXTURES, BOARDWALK_LENGTH, BOARDWALK_LINE, BOARDWALK_STEPS, inwardOf, islaBoardwalkStatics, promenadeEdgeX } from './isla-boardwalk';
import { ISLA_EAST_SHORE, inland, roadBand } from './isla-districts';
import { ISLA_AV_EAST, ISLA_ROADS, ISLA_X } from './isla-larga';
import { ISLA_BEACH_SETS, LIFEGUARD_STANDS } from './isla-beach';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

describe("Isla Larga's boardwalk", () => {
  it('runs the length of the east beach just inland of the dry sand, in a smooth line', () => {
    expect(BOARDWALK_LENGTH).toBeGreaterThan(130);
    for (const p of BOARDWALK_LINE) {
      // The deck's sea edge is at the sand's land edge; the promenade's land edge is on grass, east of the avenue's sidewalk.
      expect(inland(p.x, p.z)).toBeGreaterThan(8.5);
      expect(inland(p.x, p.z)).toBeLessThan(13);
      const back = inwardOf(p, BOARDWALK.deck + BOARDWALK.promenade);
      expect(back.x).toBeGreaterThan(ISLA_AV_EAST + 5 + 3 + 15);
      expect(back.x >= ISLA_EAST_SHORE.west && p.z >= ISLA_EAST_SHORE.north && p.z <= ISLA_EAST_SHORE.south).toBe(true);
      for (const r of ISLA_ROADS) {
        const b = roadBand(r);
        expect(back.x >= b.west && back.x <= b.east && back.z >= b.north && back.z <= b.south).toBe(false);
      }
    }
    // No kinks: the heading turns less than 25 degrees station to station.
    for (let i = 1; i < BOARDWALK_LINE.length; i++) {
      const [a, b] = [BOARDWALK_LINE[i - 1]!, BOARDWALK_LINE[i]!];
      expect(Math.acos(Math.min(1, a.nx * b.nx + a.nz * b.nz))).toBeLessThan(0.44);
    }
    expect(promenadeEdgeX(-9)).toBeGreaterThan(ISLA_AV_EAST + 20);
  });

  it('keeps the beach furniture and the stands off the deck, and has ways down to the sand', () => {
    expect(BOARDWALK_STEPS.length).toBeGreaterThanOrEqual(4);
    for (const s of [...ISLA_BEACH_SETS, ...LIFEGUARD_STANDS]) if (s.x > ISLA_X + 207 && s.z > -78 && s.z < 62) expect(inland(s.x, s.z)).toBeLessThan(BOARDWALK.inland - 1.5);
  });

  it('makes the benches and lamp posts solid', () => {
    expect(BOARDWALK_FIXTURES.filter((f) => f.kind === 'bench').length).toBeGreaterThan(4);
    expect(BOARDWALK_FIXTURES.filter((f) => f.kind === 'lamp').length).toBeGreaterThan(4);
    expect(islaStatics()).toEqual(expect.arrayContaining(islaBoardwalkStatics()));
    const physics = new PhysicsWorld(CITY);
    for (const f of BOARDWALK_FIXTURES.slice(0, 4)) {
      const hit = physics.raycast(f.x + 3, 0.3, f.z, -1, 0, 0, 6);
      expect(hit, `${f.kind} at ${f.x}, ${f.z}`).not.toBeNull();
    }
  });
});
