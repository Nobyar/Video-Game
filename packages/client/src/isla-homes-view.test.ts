import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_HOMES, ISLA_HOMES_BOUNDS } from '@game/shared';
import { hipRoof, homeParts, IslaHomesView } from './isla-homes-view';

const bounds = (gs: THREE.BufferGeometry[]): THREE.Box3 => {
  const box = new THREE.Box3();
  for (const g of gs) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  return box;
};

describe("Isla Larga's homes view", () => {
  it('draws every house in two meshes and under 25k triangles', () => {
    const view = new IslaHomesView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-houses', 'isla-house-glass']);
    const tris = meshes.reduce((n, m) => n + m.geometry.getAttribute('position').count / 3, 0);
    expect(tris).toBeLessThan(25000);
    view.dispose();
  });

  it('builds each house over its own lot, up to its roof, its door on the street side', () => {
    for (const h of ISLA_HOMES) {
      const { body, glass } = homeParts(h);
      const box = bounds([...body, ...glass]);
      // Inside the lot but for the eaves, the canopy and the path out over the yard.
      const pad = 4;
      expect(box.min.x).toBeGreaterThan(h.west - pad);
      expect(box.max.x).toBeLessThan(h.east + pad);
      expect(box.min.z).toBeGreaterThan(h.north - pad);
      expect(box.max.z).toBeLessThan(h.south + pad);
      expect(box.min.y).toBeCloseTo(0, 6);
      expect(box.max.y).toBeGreaterThan(h.height);
      expect(box.max.y).toBeLessThan(h.height + 4);
      // The path runs out of the lot toward the street: past the front, not the back.
      const out = { n: h.north - box.min.z, s: box.max.z - h.south, e: box.max.x - h.east, w: h.west - box.min.x }[h.facing];
      expect(out, `home ${h.id}`).toBeGreaterThan(2);
      for (const g of [...body, ...glass]) g.dispose();
    }
  });

  it('pitches the hip roof up and out on every face', () => {
    const g = hipRoof(10, 12, 6, 2.5, 0xb5562f);
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.3);
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(8.5, 6);
    expect(g.boundingBox!.min.y).toBeCloseTo(6, 6);
    g.dispose();
  });

  it('hides past its draw distance from the homes and shows inside it', () => {
    const view = new IslaHomesView(false, 300);
    const z = (ISLA_HOMES_BOUNDS.north + ISLA_HOMES_BOUNDS.south) / 2;
    view.update(new THREE.Vector3(ISLA_HOMES_BOUNDS.west - 301, 2, z));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_HOMES_BOUNDS.west - 299, 2, z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
