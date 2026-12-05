import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_BUSINESSES, ISLA_BUSINESSES_BOUNDS } from '@game/shared';
import { AWNINGS, businessParts, businessSigns, FACADE, IslaBusinessesView } from './isla-businesses-view';

describe("downtown Isla Larga's view", () => {
  it('draws every shop in three meshes and under 30k triangles', () => {
    const view = new IslaBusinessesView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-shops', 'isla-shop-glass', 'isla-shop-signs']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(30000);
    view.dispose();
  });

  it('builds each over its own lot, the awning out over the sidewalk in front only', () => {
    expect(FACADE.length).toBeGreaterThan(4);
    expect(AWNINGS.length).toBeGreaterThan(4);
    for (const b of ISLA_BUSINESSES) {
      const { body, glass } = businessParts(b);
      const box = new THREE.Box3();
      for (const g of [...body, ...glass]) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
      }
      expect(box.min.y).toBeCloseTo(0, 6);
      expect(box.max.y).toBeGreaterThan(b.height);
      expect(box.max.y).toBeLessThan(b.height + 1.5);
      const out = { n: b.north - box.min.z, s: box.max.z - b.south, e: box.max.x - b.east, w: b.west - box.min.x }[b.facing];
      const back = { n: box.max.z - b.south, s: b.north - box.min.z, e: b.west - box.min.x, w: box.max.x - b.east }[b.facing];
      expect(out, b.name).toBeGreaterThan(1.5);
      expect(out, b.name).toBeLessThan(2.5);
      expect(back, b.name).toBeLessThan(0.2);
      for (const g of [...body, ...glass]) g.dispose();
    }
  });

  it('puts a sign over each shopfront, on its own row of the sheet', () => {
    const g = businessSigns();
    const uv = g.getAttribute('uv');
    expect(uv.count).toBe(ISLA_BUSINESSES.length * 4);
    ISLA_BUSINESSES.forEach((_, i) => {
      const vs = [0, 1, 2, 3].map((k) => uv.getY(i * 4 + k));
      expect(Math.min(...vs)).toBeCloseTo(1 - (i + 1) / ISLA_BUSINESSES.length, 6);
      expect(Math.max(...vs)).toBeCloseTo(1 - i / ISLA_BUSINESSES.length, 6);
    });
    g.dispose();
  });

  it('hides past its draw distance and shows inside it', () => {
    const view = new IslaBusinessesView(false, 300);
    const z = (ISLA_BUSINESSES_BOUNDS.north + ISLA_BUSINESSES_BOUNDS.south) / 2;
    view.update(new THREE.Vector3(ISLA_BUSINESSES_BOUNDS.west - 301, 2, z));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_BUSINESSES_BOUNDS.west - 299, 2, z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
