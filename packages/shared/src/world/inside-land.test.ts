import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { insideLand, polygonDistance } from './block';
import { CITY } from './city';

describe('insideLand on an outlined island', () => {
  it('answers exactly as the outline does, inside, outside and along the coast', () => {
    const rng = createRng(0x1a2d);
    const isles = CITY.lands.filter((l) => l.outline);
    expect(isles.length).toBeGreaterThanOrEqual(3);
    for (const l of isles) {
      let bad = 0;
      let inside = 0;
      const check = (x: number, z: number): void => {
        const want = x >= l.west && x <= l.east && z >= l.north && z <= l.south && polygonDistance(l.outline!, x, z) <= 0;
        if (insideLand(l, x, z) !== want) bad++;
        if (want) inside++;
      };
      for (let i = 0; i < 20_000; i++) check(l.west - 5 + rng.next() * (l.east - l.west + 10), l.north - 5 + rng.next() * (l.south - l.north + 10));
      // On and right beside the coast's own points.
      for (const [x, z] of l.outline!) for (const [dx, dz] of [[0, 0], [0.01, 0], [-0.01, 0], [0, 0.01], [0, -0.01]] as const) check(x + dx, z + dz);
      expect(bad, l.name).toBe(0);
      expect(inside, l.name).toBeGreaterThan(1000);
    }
  });
});
