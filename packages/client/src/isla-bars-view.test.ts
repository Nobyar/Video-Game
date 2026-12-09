import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_BAR, ISLA_BARS, barBounds, barPoint } from '@game/shared';
import { BAR_PALETTE, IslaBarsView, barParts, barSigns } from './isla-bars-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Isla Larga's bars view", () => {
  it('draws all three in three meshes and under 40k triangles, hidden from afar', () => {
    const view = new IslaBarsView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-bar-body', 'isla-bar-bulbs', 'isla-bar-signs']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(40000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_BARS[0]!.x, 1.7, ISLA_BARS[0]!.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('turns each bar into place round its own footprint, the roof over it', () => {
    expect(BAR_PALETTE.length).toBeGreaterThanOrEqual(ISLA_BARS.length);
    for (const b of ISLA_BARS) {
      const parts = barParts(b);
      const box = new THREE.Box3();
      for (const g of [...parts.body, ...parts.bulbs]) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
      }
      const area = barBounds(b);
      // The roof overhangs the footprint by under a metre.
      expect(box.min.x).toBeGreaterThan(area.west - 1);
      expect(box.max.x).toBeLessThan(area.east + 1);
      expect(box.min.z).toBeGreaterThan(area.north - 1);
      expect(box.max.z).toBeLessThan(area.south + 1);
      expect(box.max.y).toBeCloseTo(ISLA_BAR.ridge, 1);
      for (const g of [...parts.body, ...parts.bulbs]) g.dispose();
    }
  });

  it('hangs each name over its own front, on its own row of the sheet', () => {
    const g = barSigns();
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    expect(uv.count).toBe(ISLA_BARS.length * 4);
    ISLA_BARS.forEach((b, i) => {
      const vs = [0, 1, 2, 3].map((k) => uv.getY(i * 4 + k));
      expect(Math.min(...vs)).toBeCloseTo(1 - (i + 1) / ISLA_BARS.length, 6);
      const mid = { x: [0, 1, 2, 3].reduce((a, k) => a + pos.getX(i * 4 + k), 0) / 4, z: [0, 1, 2, 3].reduce((a, k) => a + pos.getZ(i * 4 + k), 0) / 4 };
      const want = barPoint(b, 0, ISLA_BAR.depth + 1.05);
      expect(mid.x).toBeCloseTo(want.x, 2);
      expect(mid.z).toBeCloseTo(want.z, 2);
    });
    g.dispose();
  });
});
