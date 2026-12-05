import { describe, expect, it } from 'vitest';
import { isleField, ISLE_FIELD_STEP } from './viaduct-physics';
import { beachProfile, BEACH_REACH, distanceOut, LAND_REACH } from './water';
import { CITY } from './world/city';

describe('an isle\'s ground heightfield', () => {
  it('holds exactly what carGround and seabedY answer across its grid (the fast coast distances match distanceOut)', () => {
    const isles = CITY.lands.filter((l) => l.outline);
    expect(isles.length).toBeGreaterThanOrEqual(3);
    for (const l of isles) {
      const f = isleField(l);
      const pad = BEACH_REACH + 2;
      let bad = 0;
      // Every third point each way (distanceOut walks the whole coast per point: all of them took seconds).
      for (let i = 0; i < f.rows; i += 3)
        for (let j = 0; j < f.cols; j += 3) {
          const want = Math.fround(beachProfile(distanceOut(l, l.west - pad + i * ISLE_FIELD_STEP, l.north - pad + j * ISLE_FIELD_STEP)));
          if (f.heights[i * f.cols + j] !== want) bad++;
        }
      expect(bad, l.name).toBe(0);
    }
  });

  it('is the flat sea floor past the shelf and the beach, so the coast search can stop there', () => {
    const far = Math.max(LAND_REACH, BEACH_REACH) + 1;
    for (const o of [far, far + 10, 150, 1e4]) expect(beachProfile(o)).toBe(beachProfile(far));
  });
});
