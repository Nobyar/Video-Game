import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_SPORTS_BOUNDS } from '@game/shared';
import { fencePanels, groundPaint, IslaSportsView, PAINT_Y, structures } from './isla-sports-view';

const boundsOf = (gs: THREE.BufferGeometry[]): THREE.Box3 => {
  const b = new THREE.Box3();
  for (const g of gs) {
    g.computeBoundingBox();
    b.union(g.boundingBox!);
  }
  return b;
};

describe("Isla Larga's sports park view", () => {
  it('draws the park in three meshes and under 25k triangles', () => {
    const view = new IslaSportsView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-sports-paint', 'isla-sports-structures', 'isla-sports-fence']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(25000);
    view.dispose();
  });

  it('keeps the paint flat on the ground, just over the sidewalks, and everything inside the park', () => {
    const paint = groundPaint();
    const b = boundsOf(paint);
    expect(b.min.y).toBeGreaterThan(0.018);
    expect(b.max.y).toBeLessThanOrEqual(PAINT_Y.line + 1e-6);
    const all = boundsOf([...paint, ...structures(), ...fencePanels()]);
    expect(all.min.x).toBeGreaterThan(ISLA_SPORTS_BOUNDS.west - 1);
    expect(all.max.x).toBeLessThan(ISLA_SPORTS_BOUNDS.east + 1);
    expect(all.min.z).toBeGreaterThan(ISLA_SPORTS_BOUNDS.north - 1);
    expect(all.max.z).toBeLessThan(ISLA_SPORTS_BOUNDS.south + 1);
    expect(all.max.y).toBeLessThan(26);
  });

  it('hides past its draw distance and shows inside it', () => {
    const view = new IslaSportsView(false, 300);
    const z = (ISLA_SPORTS_BOUNDS.north + ISLA_SPORTS_BOUNDS.south) / 2;
    view.update(new THREE.Vector3(ISLA_SPORTS_BOUNDS.west - 301, 2, z));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_SPORTS_BOUNDS.west - 299, 2, z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
