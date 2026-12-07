import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { seabedY, WATER_LEVEL } from '../water';
import { CITY } from './city';
import { insideLand } from './block';
import { ISLA_MARINA_BERTHS, ISLA_MARINA_LANDS } from './isla-marina';
import { ISLA_YACHT_NAMES, ISLA_YACHTS, YACHT_BERTH_GAP, islaYachtStatics, yachtBounds, yachtDeckY, yachtKeelY, yachtPoint } from './isla-yachts';
import { overlaps } from './isla-districts';
import { islaStatics } from './isla-city';

beforeAll(() => initPhysics());

describe("Puerto Isla's yachts", () => {
  it('moors a named yacht in every berth and a larger one alongside the spine', () => {
    expect(ISLA_YACHTS.map((y) => y.name)).toEqual([...ISLA_YACHT_NAMES].slice(0, ISLA_YACHTS.length));
    expect(ISLA_YACHTS.length).toBe(ISLA_MARINA_BERTHS.length + 1);
    const big = ISLA_YACHTS[ISLA_YACHTS.length - 1]!;
    for (const y of ISLA_YACHTS.slice(0, -1)) expect(big.length).toBeGreaterThan(y.length);
  });

  it('floats each clear of the docks, the land and each other, with water under its keel', () => {
    for (const y of ISLA_YACHTS) {
      const area = yachtBounds(y);
      // Clear of every deck by the berth's gap, give or take the bow's narrowing.
      for (const d of ISLA_MARINA_LANDS) expect(overlaps(area, d, YACHT_BERTH_GAP - 0.05), `${y.name} ${d.name}`).toBe(false);
      for (const o of ISLA_YACHTS) if (o !== y) expect(overlaps(area, yachtBounds(o), 1)).toBe(false);
      for (const a of [-0.5, 0, 0.5]) for (const b of [-0.5, 0, 0.5]) {
        const p = yachtPoint(y, a * y.length, b * y.beam);
        expect(CITY.lands.some((l) => insideLand(l, p.x, p.z)), `${y.name} ${p.x} ${p.z}`).toBe(false);
        expect(seabedY(CITY.lands, p.x, p.z), `${y.name} ${p.x} ${p.z}`).toBeLessThan(yachtKeelY(y) - 0.2);
      }
      expect(yachtDeckY(y)).toBeGreaterThan(WATER_LEVEL + 1);
    }
  });

  it('makes the hulls and cabins solid, and a deck you can stand on', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaYachtStatics()));
    const physics = new PhysicsWorld(CITY);
    for (const y of ISLA_YACHTS) {
      // Straight down onto the foredeck.
      const fore = yachtPoint(y, y.length * 0.38, 0);
      const hit = physics.raycast(fore.x, 10, fore.z, 0, -1, 0, 20);
      expect(10 - hit!.t, y.name).toBeCloseTo(yachtDeckY(y), 1);
    }
  });
});
