import { describe, expect, it } from 'vitest';
import { DEBRIS_SITE, nearDebris } from './debris-field';
import { createRng } from './rng';
import { ViaductIndex } from './viaduct';
import { bridgesOf, overBridge, toLocal, type Bridge } from './bridge';
import { polygonDistance } from './world/block';
import { CITY_WITH_BASE } from './world/military';
import { initPhysics } from './physics';
import { Simulation } from './sim';
import { createVehicle } from './vehicle';

// The server-tick speedups (2026-12) skip work without changing a single result: each is checked here against the
// code it replaced, bit for bit, because the client's prediction runs the same functions.

/** polygonDistance as it was: a hypot for every edge. */
function polygonDistanceBefore(poly: readonly (readonly [number, number])[], x: number, z: number): number {
  let best = Infinity;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]!;
    const [xj, zj] = poly[j]!;
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    const [ex, ez] = [xi - xj, zi - zj];
    const len2 = ex * ex + ez * ez;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - xj) * ex + (z - zj) * ez) / len2)) : 0;
    const d = Math.hypot(x - (xj + ex * t), z - (zj + ez * t));
    if (d < best) best = d;
  }
  return inside ? -best : best;
}

describe('tick speedups give exactly the old answers', () => {
  it('polygonDistance, on every far island outline and on random polygons', () => {
    const rng = createRng(11);
    const polys: (readonly (readonly [number, number])[])[] = CITY_WITH_BASE.lands.flatMap((l) => (l.outline ? [l.outline] : []));
    for (let k = 0; k < 40; k++) {
      const n = 3 + Math.floor(rng.next() * 40);
      const cx = rng.next() * 200 - 100;
      const cz = rng.next() * 200 - 100;
      // A ragged star, with repeated points (zero-length edges) now and then.
      const poly: [number, number][] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const r = 5 + rng.next() * 60;
        poly.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]);
        if (rng.next() < 0.1) poly.push(poly.at(-1)!);
      }
      polys.push(poly);
    }
    expect(polys.length).toBeGreaterThan(40);
    for (const poly of polys) {
      const xs = poly.map((p) => p[0]);
      const zs = poly.map((p) => p[1]);
      const [x0, x1, z0, z1] = [Math.min(...xs) - 50, Math.max(...xs) + 50, Math.min(...zs) - 50, Math.max(...zs) + 50];
      for (let i = 0; i < 300; i++) {
        const x = x0 + rng.next() * (x1 - x0);
        const z = z0 + rng.next() * (z1 - z0);
        expect(polygonDistance(poly, x, z)).toBe(polygonDistanceBefore(poly, x, z));
      }
      // On the vertices themselves (distance 0) as well.
      for (const [x, z] of poly) expect(polygonDistance(poly, x, z)).toBe(polygonDistanceBefore(poly, x, z));
    }
  });

  it('overBridge without its array', () => {
    const bridges = bridgesOf(CITY_WITH_BASE.lands);
    expect(bridges.length).toBeGreaterThan(0);
    const before = (b: Bridge, x: number, z: number): boolean => {
      const [lx, lz] = toLocal(b, x, z);
      return Math.abs(lx - b.x) <= b.width / 2 && lz <= b.south && lz >= b.north;
    };
    const rng = createRng(5);
    let over = 0;
    for (const b of bridges)
      for (let i = 0; i < 2000; i++) {
        // Round the bridge's own footprint, in world terms: an east-west bridge's local x is world z.
        const [x, z] = b.axis === 'ew' ? [-(b.north + rng.next() * (b.south - b.north + 40) - 20), b.x + (rng.next() - 0.5) * (b.width + 20)] : [b.x + (rng.next() - 0.5) * (b.width + 20), b.north + rng.next() * (b.south - b.north + 40) - 20];
        expect(overBridge(b, x, z)).toBe(before(b, x, z));
        if (before(b, x, z)) over++;
      }
    expect(over).toBeGreaterThan(500);
  });

  it('nearDebris without the hypot where a leg is past the reach', () => {
    const rng = createRng(3);
    let near = 0;
    for (let i = 0; i < 20000; i++) {
      const x = DEBRIS_SITE.x + (rng.next() - 0.5) * 4 * DEBRIS_SITE.radius;
      const z = DEBRIS_SITE.z + (rng.next() - 0.5) * 4 * DEBRIS_SITE.radius;
      const pad = rng.next() * 20;
      const want = Math.hypot(x - DEBRIS_SITE.x, z - DEBRIS_SITE.z) < DEBRIS_SITE.radius + pad;
      expect(nearDebris(x, z, pad)).toBe(want);
      if (want) near++;
    }
    expect(near).toBeGreaterThan(1000);
  });

  it('the viaduct cell grid finds the same segments as the map', () => {
    const index = new ViaductIndex(CITY_WITH_BASE.viaducts ?? []);
    expect(index.empty).toBe(false);
    const grid = index as unknown as { cellAt(x: number, z: number): number[] | undefined; grid: unknown; cells: Map<number, number[]> };
    expect(grid.grid).not.toBeNull();
    const key = (c: number, r: number): number => (c + 32768) * 65536 + (r + 32768);
    const rng = createRng(9);
    let found = 0;
    for (const k of grid.cells.keys()) {
      const c = Math.floor(k / 65536) - 32768;
      const r = (k % 65536) - 32768;
      // Points in that cell, and in its neighbours (some empty).
      for (let i = 0; i < 4; i++) {
        const x = (c + rng.next() * 3 - 1) * 16;
        const z = (r + rng.next() * 3 - 1) * 16;
        const want = grid.cells.get(key(Math.floor(x / 16), Math.floor(z / 16)));
        expect(grid.cellAt(x, z)).toBe(want);
        if (want) found++;
      }
    }
    expect(found).toBeGreaterThan(100);
    // Far outside, and not a number: nothing, as before.
    expect(grid.cellAt(1e7, -1e7)).toBeUndefined();
    expect(grid.cellAt(NaN, 0)).toBeUndefined();
  });

  it('vehiclesVersion counts vehicles coming and going, not moving', async () => {
    await initPhysics();
    const sim = new Simulation(CITY_WITH_BASE);
    const v0 = sim.vehiclesVersion;
    sim.setVehicle(createVehicle(900, 0, 20, 0));
    expect(sim.vehiclesVersion).toBe(v0 + 1);
    sim.setVehicle({ ...sim.vehicles.get(900)!, x: 3 });
    expect(sim.vehiclesVersion).toBe(v0 + 1);
    sim.removeVehicle(900);
    expect(sim.vehiclesVersion).toBe(v0 + 2);
    sim.dispose();
  });
});
