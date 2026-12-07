import { describe, expect, it } from 'vitest';
import { CROSSING_Z, DIVIDER_HEIGHT, HIGHWAY_DECK_WIDTH, HIGHWAY_EAST, HIGHWAY_WEST, HIGHWAY_WIDTH, ISLA_WEST_SHORE, WATER_LEVEL } from '@game/shared';
import { deckParts, HighwayView, paintParts, PIER_XS, proxyParts } from './highway-view';
import * as THREE from 'three/webgpu';

const flatSeabed = () => WATER_LEVEL - 6;

const bounds = (parts: THREE.BufferGeometry[]): THREE.Box3 => {
  const box = new THREE.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  return box;
};

describe('highway view', () => {
  it('spans no more than a girder can between supports, and no pier stands on the reef wall\'s dive site', () => {
    const supports = [HIGHWAY_WEST, ...PIER_XS, ISLA_WEST_SHORE];
    for (let i = 1; i < supports.length; i++) expect(supports[i]! - supports[i - 1]!, `${supports[i - 1]}..${supports[i]}`).toBeLessThanOrEqual(90);
    for (const x of PIER_XS) expect(x < 240 || x > 300, `pier at ${x}`).toBe(true);
  });

  it('draws one deck the full width, parapet to parapet, with the low barriers on it', () => {
    const deck = bounds(deckParts(HIGHWAY_WEST, HIGHWAY_WEST + 200));
    expect(deck.min.z).toBeCloseTo(CROSSING_Z - HIGHWAY_DECK_WIDTH / 2, 2);
    expect(deck.max.z).toBeCloseTo(CROSSING_Z + HIGHWAY_DECK_WIDTH / 2, 2);
    // The paint stays on the roadway, between the sidewalk barriers.
    const paint = bounds(paintParts(HIGHWAY_WEST, HIGHWAY_WEST + 200));
    expect(paint.min.z).toBeGreaterThan(CROSSING_Z - HIGHWAY_WIDTH / 2);
    expect(paint.max.z).toBeLessThan(CROSSING_Z + HIGHWAY_WIDTH / 2);
    expect(DIVIDER_HEIGHT).toBeLessThan(1);
  });

  it('draws the whole length far off in a few hundred triangles', () => {
    const parts = proxyParts();
    const tris = parts.reduce((n, g) => n + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(1000);
    const box = bounds(parts);
    expect(box.min.x).toBeLessThanOrEqual(HIGHWAY_WEST + 1);
    expect(box.max.x).toBeGreaterThanOrEqual(HIGHWAY_EAST - 1);
  });

  it('shows only the cells near the camera and frees everything it built', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    // The first few frames draw every cell, so each is on the GPU from the start.
    view.update(43, -9);
    expect(view.visibleCells()).toBe(5);
    for (let i = 0; i < 3; i++) view.update(43, -9);
    expect(view.visibleCells()).toBe(1);
    view.update(300, -9);
    expect(view.visibleCells()).toBe(2);
    view.update(300, 2000);
    expect(view.visibleCells()).toBe(0);
    view.dispose();
  });

  it('lights up only after dusk: lamp lenses and deck pools, hidden (no draws) by day', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    const names = ['highway-lamp-lenses', 'highway-light-pools'];
    const shown = () => names.map((n) => view.group.getObjectByName(n)!.visible);
    view.setNight(0);
    expect(shown()).toEqual([false, false]);
    view.setNight(1);
    expect(shown()).toEqual([true, true]);
    view.dispose();
  });
});

describe('the bridge\'s faces', () => {
  it('all look outward, so nothing is see-through: barriers out of their own section, the girder down and out', async () => {
    const { HIGHWAY_PROFILE, VIADUCT_BARRIER, VIADUCT_BARRIER_WIDTH } = await import('@game/shared');
    const lines = [0, ...[-1, 1].flatMap((s) => [s * (HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2), s * (HIGHWAY_DECK_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2)])];
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let barrier = 0;
    let girder = 0;
    for (const g of deckParts(HIGHWAY_WEST, HIGHWAY_WEST + 200)) {
      const p = g.getAttribute('position');
      const ix = g.getIndex()!;
      for (let t = 0; t < ix.count; t += 3) {
        a.fromBufferAttribute(p, ix.getX(t));
        b.fromBufferAttribute(p, ix.getX(t + 1));
        c.fromBufferAttribute(p, ix.getX(t + 2));
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        if (n.lengthSq() < 1e-12) continue;
        const m = a.clone().add(b).add(c).divideScalar(3);
        const road = HIGHWAY_PROFILE(m.x);
        const u = m.z - CROSSING_Z;
        if (m.y > road + 0.05) {
          // On the rail over a parapet (its middle 1.18 m up, 0.1 m in from the deck's edge), or a barrier: away from its middle.
          const rail = m.y > road + VIADUCT_BARRIER + 0.05;
          const line = rail ? Math.sign(u) * (HIGHWAY_DECK_WIDTH / 2 - 0.1) : lines.reduce((best, l) => (Math.abs(l - u) < Math.abs(best - u) ? l : best));
          const away = new THREE.Vector3(0, m.y - (road + (rail ? VIADUCT_BARRIER + 0.18 : 0.4)), u - line);
          expect(n.dot(away), `barrier face at u ${u.toFixed(2)} y ${(m.y - road).toFixed(2)}`).toBeGreaterThan(0);
          barrier++;
        } else if (m.y < road - 0.05) {
          expect(n.dot(new THREE.Vector3(0, m.y - (road + 0.5), u)), `girder face at u ${u.toFixed(2)}`).toBeGreaterThan(0);
          girder++;
        }
      }
    }
    expect(barrier).toBeGreaterThan(100);
    expect(girder).toBeGreaterThan(50);
  });
});
