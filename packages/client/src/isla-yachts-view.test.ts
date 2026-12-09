import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_YACHTS, WATER_LEVEL, yachtBounds, yachtDeckY, yachtKeelY } from '@game/shared';
import { IslaYachtsView, yachtParts } from './isla-yachts-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Puerto Isla's yachts view", () => {
  it('draws them all in three meshes and under 20k triangles, hidden from afar', () => {
    const view = new IslaYachtsView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-yacht-hulls', 'isla-yacht-glass', 'isla-yacht-canvas']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(20000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_YACHTS[0]!.x, 2, ISLA_YACHTS[0]!.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('sets each hull on the water in its own footprint, from its keel to its deck', () => {
    for (const y of ISLA_YACHTS) {
      const parts = yachtParts(y);
      const hull = parts.body[0]!;
      hull.computeBoundingBox();
      const b = hull.boundingBox!;
      const area = yachtBounds(y);
      expect(b.min.x).toBeGreaterThan(area.west - 0.1);
      expect(b.max.x).toBeLessThan(area.east + 0.1);
      expect(b.min.z).toBeGreaterThan(area.north - 0.1);
      expect(b.max.z).toBeLessThan(area.south + 0.1);
      expect(b.min.y).toBeCloseTo(yachtKeelY(y), 3);
      expect(b.max.y).toBeCloseTo(yachtDeckY(y), 3);
      expect(b.min.y).toBeLessThan(WATER_LEVEL);
      for (const g of [...parts.body, ...parts.glass, ...parts.canvas]) g.dispose();
    }
  });
});
