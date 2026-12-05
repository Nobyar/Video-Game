import { describe, expect, it } from 'vitest';
import { CITY, CITY_WITH_BASE, seabedY, SHELF_BOUNDS } from '@game/shared';
import { bedColumns, bedGeometry } from './underwater';

/** The plateau's east edge before it was widened, and the grid the bed had then. */
const FIRST_EAST = 270;
const STEP = 6;

describe('the seabed mesh over the widened plateau', () => {
  const lands = CITY_WITH_BASE.lands;
  const xs = bedColumns(lands);

  it('keeps the first plateau on the grid it always had', () => {
    const n = Math.ceil((FIRST_EAST - SHELF_BOUNDS.west) / STEP);
    const west = xs.filter((x) => x <= FIRST_EAST + 1e-6);
    expect(west).toHaveLength(n + 1);
    for (let i = 0; i <= n; i++) expect(west[i]).toBeCloseTo(SHELF_BOUNDS.west + ((FIRST_EAST - SHELF_BOUNDS.west) * i) / n, 6);
    // And with only the city's lands the columns are the same there.
    expect(bedColumns(CITY.lands).slice(0, n + 1)).toEqual(west);
  });

  it('runs to the plateau\'s east edge in rising columns, far fewer than a fine grid would take', () => {
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!);
    expect(xs[xs.length - 1]).toBeCloseTo(SHELF_BOUNDS.east, 6);
    const east = xs.filter((x) => x > FIRST_EAST + 1e-6).length;
    expect(east).toBeLessThan((SHELF_BOUNDS.east - FIRST_EAST) / STEP / 2.5);
  });

  // Regression: the plateau's widening took the bed from 27k to 52k triangles, all drawn in every view of it, and put
  // Low's Palazzo Mare view over its 800k budget (809,883).
  it('costs at most a third more triangles than the first plateau\'s bed did', () => {
    const g = bedGeometry(lands);
    const first = Math.ceil((FIRST_EAST - SHELF_BOUNDS.west) / STEP) * Math.ceil((SHELF_BOUNDS.south - SHELF_BOUNDS.north) / STEP) * 2;
    expect(g.index!.count / 3).toBeLessThan(first * 1.34);
    expect(g.index!.count / 3).toBeGreaterThan(first);
    g.dispose();
  });

  it('still lies on the seabed a swimmer stands on: at every vertex exactly, and between the eastern columns within a hand', () => {
    const g = bedGeometry(lands);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i += 7) expect(p.getY(i)).toBeCloseTo(seabedY(lands, p.getX(i), p.getZ(i)), 4);
    g.dispose();
    let worst = 0;
    for (let i = 1; i < xs.length; i++) {
      if (xs[i]! <= FIRST_EAST) continue;
      const mid = (xs[i - 1]! + xs[i]!) / 2;
      for (let z = SHELF_BOUNDS.north + 3; z < SHELF_BOUNDS.south; z += 5.9) {
        const flat = (seabedY(lands, xs[i - 1]!, z) + seabedY(lands, xs[i]!, z)) / 2;
        worst = Math.max(worst, Math.abs(flat - seabedY(lands, mid, z)));
      }
    }
    expect(worst).toBeLessThan(0.35);
  });

  it('faces up', () => {
    const g = bedGeometry(lands);
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i += 11) expect(n.getY(i)).toBeGreaterThan(0.5);
    g.dispose();
  });
});
