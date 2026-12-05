import { describe, expect, it } from 'vitest';
import { BEACH_WATERLINE, beachProfile, CITY_WITH_BASE, ISLA_LARGA, WATER_LEVEL, type Land } from '@game/shared';
import * as THREE from 'three/webgpu';
import { crestAt, restingHeight, RUN_UP, SURF_OUT, SURF_PIECE, SURF_PERIOD, surfColumns, surfGeometries, swashEdge } from './surf';

const bounds = (lands: readonly Land[], swell: boolean) => {
  const box = new THREE.Box3();
  for (const g of surfGeometries(lands, swell)) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  return box;
};

describe('surf', () => {
  it('rolls in, runs up the sand and slides back, every period', () => {
    const [x, z] = [60, -200];
    let up = 0;
    let down = 0;
    let prev = swashEdge(0, x, z);
    for (let t = 0.05; t < SURF_PERIOD * 12; t += 0.05) {
      const e = swashEdge(t, x, z);
      expect(e).toBeLessThanOrEqual(1e-9);
      expect(e).toBeGreaterThanOrEqual(-RUN_UP[1] - 1e-9);
      if (e < prev) up += 0.05;
      else if (e > prev) down += 0.05;
      prev = e;
    }
    // The uprush is quick, the backwash slow.
    expect(down).toBeGreaterThan(up * 3);
  });

  it('runs some waves further up than others', () => {
    const tops = Array.from({ length: 20 }, (_, n) => {
      let top = 0;
      for (let t = n * SURF_PERIOD; t < (n + 1) * SURF_PERIOD; t += 0.05) top = Math.min(top, swashEdge(t, 60, -200));
      return -top;
    });
    expect(Math.max(...tops) - Math.min(...tops)).toBeGreaterThan(1);
  });

  it('brings each crest in to the waterline just as its water starts up the sand', () => {
    const [x, z] = [150, -90];
    let last = Infinity;
    let arrived = 0;
    for (let t = 0; t < SURF_PERIOD * 4; t += 0.02) {
      const c = crestAt(t, x, z);
      if (c !== null) {
        expect(c).toBeLessThanOrEqual(SURF_OUT);
        expect(c).toBeGreaterThanOrEqual(0);
      }
      if (last !== Infinity && last < 0.3 && c === null) {
        // The crest just reached the shore: the water's edge is at the waterline, about to run up.
        expect(Math.abs(swashEdge(t, x, z))).toBeLessThan(0.3);
        arrived++;
      }
      last = c ?? Infinity;
    }
    expect(arrived).toBeGreaterThanOrEqual(3);
  });

  it('lies on the beach slope over the sand and on the water past it', () => {
    for (const c of surfColumns(true)) {
      const y = restingHeight(beachProfile(BEACH_WATERLINE + c), WATER_LEVEL);
      if (c < 0) expect(y).toBeCloseTo(beachProfile(BEACH_WATERLINE + c) + 0.04, 6);
      else expect(y).toBeCloseTo(WATER_LEVEL + 0.04, 6);
    }
    // From above the biggest run-up out to the crest's start.
    expect(surfColumns(false)[0]).toBeLessThan(-RUN_UP[1]);
    expect(surfColumns(false).at(-1)).toBe(SURF_OUT);
  });

  it('follows the coastline data: an island moved takes its surf with it', () => {
    const others = CITY_WITH_BASE.lands.filter((l) => l !== ISLA_LARGA);
    const moved: Land = { ...ISLA_LARGA, west: ISLA_LARGA.west - 1000, east: ISLA_LARGA.east - 1000, outline: ISLA_LARGA.outline!.map(([x, z]) => [x - 1000, z] as const) };
    const before = bounds([ISLA_LARGA], false);
    const after = bounds([moved], false);
    expect(after.min.x).toBeCloseTo(before.min.x - 1000, 3);
    expect(after.max.x).toBeCloseTo(before.max.x - 1000, 3);
    // And it reaches out from the coast to where the crests start.
    expect(before.max.x).toBeGreaterThan(ISLA_LARGA.east + BEACH_WATERLINE + SURF_OUT - 2);
    // No beaches, no surf.
    expect(surfGeometries(others.filter((l) => l.kind !== 'sand' && !l.outline), false)).toHaveLength(0);
  });

  it('costs Low about two thousand triangles for every beach in the world, and the swell tiers about four times that', () => {
    const tris = (swell: boolean) => surfGeometries(CITY_WITH_BASE.lands, swell).reduce((n, g) => n + g.getIndex()!.count / 3, 0);
    expect(tris(false)).toBeLessThan(2_500);
    expect(tris(true)).toBeLessThan(10_000);
  });

  it('comes in pieces small enough to cull one by one, so only the beach near the camera draws', () => {
    const pieces = surfGeometries(CITY_WITH_BASE.lands, false);
    expect(pieces.length).toBeGreaterThan(10);
    for (const g of pieces) {
      g.computeBoundingSphere();
      // A piece of shore plus the strip's width across it.
      expect(g.boundingSphere!.radius).toBeLessThan(SURF_PIECE / 2 + SURF_OUT + 15);
    }
  });
});
