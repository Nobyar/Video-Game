import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { PILAR_CANAL_DISTRICT, PILAR_CANALS } from '@game/shared';
import { canalParts, PilarCanalsView } from './pilar-canals-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Cayo Pilar's canals view", () => {
  it('draws the canals in three meshes and a few thousand triangles, hidden from afar', () => {
    const view = new PilarCanalsView(true, 300);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['pilar-canals-stone', 'pilar-canals-floor', 'pilar-canals-water']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(20_000);
    view.update(new THREE.Vector3(0, 2, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(900, 2, 240));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps the water at its level inside the canals, everything inside the quarter', () => {
    const parts = canalParts();
    const all = new THREE.Box3();
    for (const list of Object.values(parts)) for (const g of list) {
      g.computeBoundingBox();
      all.union(g.boundingBox!);
    }
    const D = PILAR_CANAL_DISTRICT;
    expect(all.min.x).toBeGreaterThan(D.west);
    expect(all.max.x).toBeLessThan(D.east);
    expect(all.min.z).toBeGreaterThan(D.north);
    expect(all.max.z).toBeLessThan(D.south);
    for (const g of parts.water) {
      expect(g.boundingBox!.min.y).toBeCloseTo(PILAR_CANALS.surface, 5);
      expect(g.boundingBox!.max.y).toBeCloseTo(PILAR_CANALS.surface, 5);
    }
    for (const list of Object.values(parts)) for (const g of list) g.dispose();
  });
});
