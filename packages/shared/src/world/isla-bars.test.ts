import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { carGround } from '../water';
import { CITY } from './city';
import { BEACH_BAR_AT, ISLA_BAR, ISLA_BAR_NAMES, ISLA_BARS, ISLA_BARS_BOUNDS, barBounds, barPoint, barStools, islaBarStatics } from './isla-bars';
import { inland, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { BOARDWALK_FIXTURES, BOARDWALK_STEPS, BOARDWALK_STEP_WIDTH } from './isla-boardwalk';
import { ISLA_BEACH_SETS, LIFEGUARD_STANDS } from './isla-beach';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_CASINOS } from './isla-casinos';
import { ISLA_RESORTS } from './isla-resorts';
import { ISLA_STAGE_SITE, STAGE_DECK, STAGE_LAWN, stageTowers } from './isla-stage';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

const corners = (b: (typeof ISLA_BARS)[number]) => [[-ISLA_BAR.length / 2, 0], [ISLA_BAR.length / 2, 0], [-ISLA_BAR.length / 2, ISLA_BAR.depth + 0.8], [ISLA_BAR.length / 2, ISLA_BAR.depth + 0.8]].map(([u, v]) => barPoint(b, u!, v!));

describe("Isla Larga's bars", () => {
  it('builds three named bars: two on the beach below the boardwalk, one by the stage', () => {
    expect(ISLA_BARS.map((b) => b.name)).toEqual([...ISLA_BAR_NAMES]);
    expect(BEACH_BAR_AT.length).toBe(2);
  });

  it('stands each on level dry ground, clear of the umbrella sets, the steps down from the deck, the city and each other', () => {
    for (const b of ISLA_BARS) {
      for (const c of corners(b)) {
        expect(inland(c.x, c.z), `${b.name} ${c.x} ${c.z}`).toBeGreaterThan(2);
        expect(Math.abs(carGround(CITY.lands, c.x, c.z).y), b.name).toBeLessThan(0.05);
      }
      const area = barBounds(b);
      for (const s of [...ISLA_BEACH_SETS, ...LIFEGUARD_STANDS, ...BOARDWALK_FIXTURES]) expect(Math.hypot(s.x - (area.west + area.east) / 2, s.z - (area.north + area.south) / 2), `${b.name} ${s.x} ${s.z}`).toBeGreaterThan(ISLA_BAR.length / 2 + 1.5);
      for (const r of ISLA_ROADS) expect(overlaps(area, roadBand(r))).toBe(false);
      for (const o of [...ISLA_HOMES, ...ISLA_CASINOS, ...ISLA_RESORTS]) expect(overlaps(area, o)).toBe(false);
      for (const o of ISLA_BARS) if (o !== b) expect(overlaps(area, barBounds(o), 5)).toBe(false);
      expect(area.west >= ISLA_BARS_BOUNDS.west && area.east <= ISLA_BARS_BOUNDS.east).toBe(true);
    }
    for (const s of BEACH_BAR_AT) for (const st of BOARDWALK_STEPS) expect(Math.abs(s - st)).toBeGreaterThan(ISLA_BAR.length / 2 + BOARDWALK_STEP_WIDTH / 2 + 1);
    // The stage bar stays off the stage, its stairs and towers, at the lawn's edge.
    const stage = ISLA_BARS[2]!;
    const area = barBounds(stage);
    expect(overlaps(area, STAGE_DECK, 2)).toBe(false);
    for (const t of stageTowers()) expect(overlaps(area, { west: t.x0, east: t.x1, north: t.z0, south: t.z1 }, 1)).toBe(false);
    expect(area.west).toBeGreaterThanOrEqual(STAGE_LAWN.east);
    expect(area.north).toBeGreaterThanOrEqual(ISLA_STAGE_SITE.north);
  });

  it('serves over a solid counter, with a way behind it at one end and the bartender\'s space open', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaBarStatics()));
    expect(barStools().length).toBeGreaterThanOrEqual(5);
    const physics = new PhysicsWorld(CITY);
    for (const b of ISLA_BARS) {
      const B = ISLA_BAR;
      const v = B.depth + 1.5;
      const dir = (u0: number, v0: number) => {
        const a = barPoint(b, u0, v0);
        const c = barPoint(b, u0, v0 - 1);
        return { a, d: { x: c.x - a.x, z: c.z - a.z } };
      };
      // Walking in from the front at waist height between stools: the counter stops you.
      const front = dir(-0.5 + B.stoolStep / 2, v);
      const hit = physics.raycast(front.a.x, 0.9, front.a.z, front.d.x, 0, front.d.z, 5);
      expect(hit?.t, b.name).toBeCloseTo(v - B.depth, 1);
      // At the open end the way runs on to the shelves at the back.
      const end = dir(B.length / 2 - B.gap / 2, v);
      const through = physics.raycast(end.a.x, 0.9, end.a.z, end.d.x, 0, end.d.z, 10);
      expect(through?.t, b.name).toBeCloseTo(v - (B.wall + 0.4), 1);
    }
  });
});
