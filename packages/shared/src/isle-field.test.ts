import { describe, expect, it } from 'vitest';
import { isleField, ISLE_FIELD_STEP } from './viaduct-physics';
import { beachProfile, BEACH_REACH, distanceOut } from './water';
import { CITY } from './world/city';

describe('an isle\'s ground heightfield', () => {
  it('holds exactly what carGround and seabedY answer at every grid point (the fast coast distances match distanceOut)', () => {
    const isles = CITY.lands.filter((l) => l.outline);
    expect(isles.length).toBeGreaterThanOrEqual(3);
    for (const l of isles) {
      const f = isleField(l);
      const pad = BEACH_REACH + 2;
      let bad = 0;
      for (let i = 0; i < f.rows; i++)
        for (let j = 0; j < f.cols; j++) {
          const want = Math.fround(beachProfile(distanceOut(l, l.west - pad + i * ISLE_FIELD_STEP, l.north - pad + j * ISLE_FIELD_STEP)));
          if (f.heights[i * f.cols + j] !== want) bad++;
        }
      expect(bad, l.name).toBe(0);
    }
  });
});
