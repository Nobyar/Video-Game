import { describe, expect, it } from 'vitest';
import { ANCHOR_PIERS, CHANNEL, HIGHWAY_EAST, HIGHWAY_PROFILE, HIGHWAY_WEST, PYLONS, WATER_LEVEL } from '@game/shared';
import { aviationLightParts, HighwayView, PIER_XS, proxyParts, pylonParts } from './highway-view';
import * as THREE from 'three/webgpu';

const flatSeabed = () => WATER_LEVEL - 6;

describe('highway view', () => {
  it('keeps every pier and pylon footing out of the cruise channel', () => {
    for (const x of [...PIER_XS, ...ANCHOR_PIERS]) expect(x < CHANNEL.west - 3 || x > CHANNEL.east + 3, `pier at ${x}`).toBe(true);
    for (const x of PYLONS) {
      // The pile cap is the widest part at the waterline.
      const cap = pylonParts(x, false)[0]!;
      cap.computeBoundingBox();
      const b = cap.boundingBox!;
      expect(b.max.x < CHANNEL.west || b.min.x > CHANNEL.east, `pylon at ${x}`).toBe(true);
    }
  });

  it('spans no more than a girder can between supports outside the cable-stayed span', () => {
    const supports = [...PIER_XS, ...ANCHOR_PIERS, ...PYLONS].sort((a, b) => a - b);
    for (let i = 1; i < supports.length; i++) {
      const [a, b] = [supports[i - 1]!, supports[i]!];
      if (a >= ANCHOR_PIERS[0] && b <= ANCHOR_PIERS[1]) continue;
      expect(b - a, `${a}..${b}`).toBeLessThanOrEqual(100);
    }
    expect(supports[0]! - HIGHWAY_WEST).toBeLessThanOrEqual(60);
  });

  it('draws the whole length far off in a few thousand triangles', () => {
    const parts = proxyParts();
    const tris = parts.reduce((n, g) => n + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(6000);
    const box = new THREE.Box3();
    for (const g of parts) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    expect(box.min.x).toBeLessThanOrEqual(HIGHWAY_WEST + 1);
    expect(box.max.x).toBeGreaterThanOrEqual(HIGHWAY_EAST - 1);
    expect(box.max.y).toBeGreaterThan(HIGHWAY_PROFILE(2500) + 50);
  });

  it('shows only the cells near the camera and frees everything it built', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    // The first few frames draw every cell, so each is on the GPU from the start.
    view.update(43, -9);
    expect(view.visibleCells()).toBeGreaterThan(5);
    for (let i = 0; i < 3; i++) view.update(43, -9);
    expect(view.visibleCells()).toBe(1);
    view.update(2500, -9);
    expect(view.visibleCells()).toBeGreaterThanOrEqual(1);
    view.update(2500, 2000);
    expect(view.visibleCells()).toBe(0);
    view.dispose();
  });

  it('lights up only after dusk: lamp lenses, deck pools and the pylons\' aviation lights, hidden (no draws) by day', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    const names = ['highway-lamp-lenses', 'highway-light-pools', 'highway-aviation-lights'];
    const shown = () => names.map((n) => view.group.getObjectByName(n)!.visible);
    view.setNight(0);
    expect(shown()).toEqual([false, false, false]);
    view.setNight(1);
    expect(shown()).toEqual([true, true, true]);
    // A light on each pylon's top, over the stays, and one each side where its legs join.
    const tops = aviationLightParts().map((g) => (g.computeBoundingBox(), g.boundingBox!.max.y));
    expect(tops.length).toBe(PYLONS.length * 3);
    expect(tops.filter((y) => y > 185).length).toBe(PYLONS.length);
    view.dispose();
  });
});

describe('the highway\'s faces', () => {
  it('all look outward, so no parapet is see-through from the road and the girder faces down and out', async () => {
    const { CARRIAGEWAY, EB_Z, WB_Z, VIADUCT_BARRIER, VIADUCT_BARRIER_WIDTH } = await import('@game/shared');
    const { deckParts } = await import('./highway-view');
    const half = CARRIAGEWAY / 2;
    const w = VIADUCT_BARRIER_WIDTH;
    const parapets = [EB_Z, WB_Z].flatMap((z) => [z - half + w / 2, z + half - w / 2]);
    const rails = [EB_Z + half - 0.1, WB_Z - half + 0.1];
    const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    let barrier = 0;
    let girder = 0;
    for (const g of deckParts(1000, 1300)) {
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
        const nearest = (zs: number[]) => zs.reduce((q, z) => (Math.abs(z - m.z) < Math.abs(q - m.z) ? z : q));
        if (m.y > road + VIADUCT_BARRIER + 0.05) {
          expect(n.dot(new THREE.Vector3(0, m.y - (road + VIADUCT_BARRIER + 0.18), m.z - nearest(rails))), `rail at z ${m.z.toFixed(2)}`).toBeGreaterThan(0);
          barrier++;
        } else if (m.y > road + 0.05) {
          expect(n.dot(new THREE.Vector3(0, m.y - (road + 0.5), m.z - nearest(parapets))), `parapet at z ${m.z.toFixed(2)}`).toBeGreaterThan(0);
          barrier++;
        } else if (m.y < road - 0.05) {
          const axis = Math.abs(m.z - EB_Z) < Math.abs(m.z - WB_Z) ? EB_Z : WB_Z;
          expect(n.dot(new THREE.Vector3(0, m.y - (road + 0.5), m.z - axis)), `girder at z ${m.z.toFixed(2)}`).toBeGreaterThan(0);
          girder++;
        }
      }
    }
    expect(barrier).toBeGreaterThan(100);
    expect(girder).toBeGreaterThan(50);
  });
});
