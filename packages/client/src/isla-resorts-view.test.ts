import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_RESORTS, resortHeight } from '@game/shared';
import { IslaResortsView, RESORT_PALETTE, RESORT_SIGN, resortParts, resortSigns } from './isla-resorts-view';

describe("Isla Larga's resorts view", () => {
  it('draws both in five meshes and under 25k triangles, hidden from afar', () => {
    const view = new IslaResortsView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-resort-walls', 'isla-resort-glass', 'isla-resort-pool', 'isla-resort-fabric', 'isla-resort-signs']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(25000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_RESORTS[0]!.east + 20, 2, ISLA_RESORTS[0]!.north));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps each resort on its own lot, the water over its pool', () => {
    expect(RESORT_PALETTE.length).toBeGreaterThanOrEqual(ISLA_RESORTS.length);
    for (const r of ISLA_RESORTS) {
      const parts = resortParts(r);
      const all = [...parts.body, ...parts.glass, ...parts.water, ...parts.fabric];
      const box = new THREE.Box3();
      for (const g of all) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
      }
      expect(box.min.x).toBeGreaterThan(r.west - 0.2);
      expect(box.max.x).toBeLessThan(r.east + 0.2);
      expect(box.min.z).toBeGreaterThan(r.north - 0.2);
      expect(box.max.z).toBeLessThan(r.south + 0.2);
      expect(box.max.y).toBeGreaterThan(resortHeight(r));
      const water = new THREE.Box3();
      for (const g of parts.water) {
        g.computeBoundingBox();
        water.union(g.boundingBox!);
      }
      expect(water.min.x).toBeCloseTo(r.pool.west, 3);
      expect(water.max.z).toBeCloseTo(r.pool.south, 3);
      for (const g of all) g.dispose();
    }
  });

  it('puts each name on its own roof, on its own row of the sheet', () => {
    const g = resortSigns();
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    expect(uv.count).toBe(ISLA_RESORTS.length * 4);
    ISLA_RESORTS.forEach((r, i) => {
      const vs = [0, 1, 2, 3].map((k) => uv.getY(i * 4 + k));
      expect(Math.min(...vs)).toBeCloseTo(1 - (i + 1) / ISLA_RESORTS.length, 6);
      expect(Math.max(...vs)).toBeCloseTo(1 - i / ISLA_RESORTS.length, 6);
      const ys = [0, 1, 2, 3].map((k) => pos.getY(i * 4 + k));
      expect(Math.min(...ys)).toBeCloseTo(resortHeight(r) + RESORT_SIGN.above - RESORT_SIGN.height / 2, 3);
    });
    g.dispose();
  });
});
