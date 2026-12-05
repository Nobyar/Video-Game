import { describe, expect, it } from 'vitest';
import { createRng } from '@game/shared';
import { StripIndex } from './traffic';

describe('StripIndex (traffic look-ahead: the people near a corridor)', () => {
  it('every point with x in a span is in its run, each point once', () => {
    const rng = createRng(4);
    const index = new StripIndex();
    for (let round = 0; round < 60; round++) {
      const n = Math.floor(rng.next() * 150);
      const spread = [5, 100, 2000, 1e6][round % 4]!;
      const points: number[] = [];
      for (let i = 0; i < n; i++) points.push(rng.next() * spread - spread / 2, rng.next() * 100);
      // Now and then a point that isn't a number, which goes somewhere and is never lost.
      if (round % 7 === 3) points.push(NaN, 1);
      index.fill(points);
      // The whole run is the same points, sorted into strips.
      index.span(-Infinity, Infinity);
      const all = Array.from(index.xz.subarray(index.from, index.to));
      expect(all.length).toBe(points.length);
      const pairs = (a: number[]) => a.reduce<string[]>((out, v, i) => (i % 2 ? out : [...out, `${a[i]},${a[i + 1]}`]), []).sort();
      expect(pairs(all)).toEqual(pairs(points));
      for (let q = 0; q < 30; q++) {
        const x0 = rng.next() * spread * 1.2 - spread * 0.6;
        const x1 = x0 + rng.next() * 60;
        index.span(x0, x1);
        const run = new Set<string>();
        for (let i = index.from; i < index.to; i += 2) run.add(`${index.xz[i]},${index.xz[i + 1]}`);
        for (let i = 0; i < points.length; i += 2) if (points[i]! >= x0 && points[i]! <= x1) expect(run.has(`${points[i]},${points[i + 1]}`)).toBe(true);
      }
    }
    index.fill([]);
    index.span(0, 10);
    expect(index.to - index.from).toBe(0);
  });
});
