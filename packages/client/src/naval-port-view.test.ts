import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { NAVAL_PORT, PORT_BLOCKS, PORT_CRANES } from '@game/shared';
import { blockParts, craneParts, NavalPortView } from './naval-port-view';

const bounds = (parts: THREE.BufferGeometry[]): THREE.Box3 => {
  const box = new THREE.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    g.dispose();
  }
  return box;
};

describe('the naval port view', () => {
  it('draws the port in two meshes and a modest number of triangles', () => {
    const view = new NavalPortView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['naval-port-structures', 'naval-port-helipad']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(12000);
    view.dispose();
  });

  it('builds each building over its own footprint and each crane over the south quay and the berth', () => {
    for (const b of PORT_BLOCKS) {
      const box = bounds(blockParts(b));
      expect(box.min.x).toBeGreaterThan(b.west - 0.5);
      expect(box.max.x).toBeLessThan(b.east + 0.5);
      expect(box.min.y).toBeCloseTo(0, 6);
    }
    for (const x of PORT_CRANES.xs) {
      const box = bounds(craneParts(x));
      expect(box.min.z).toBeGreaterThan(NAVAL_PORT.north);
      // The boom reaches out past the quay, over the berth.
      expect(box.max.z).toBeGreaterThan(NAVAL_PORT.south + PORT_CRANES.outreach - 5);
      expect(box.max.y).toBeGreaterThan(PORT_CRANES.height + 10);
      expect(box.max.y).toBeLessThan(PORT_CRANES.height + 25);
    }
  });

  it('hides past its draw distance from the port and shows inside it', () => {
    const view = new NavalPortView(false, 300);
    view.update(new THREE.Vector3(NAVAL_PORT.west - 301, 2, -420));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(NAVAL_PORT.west - 299, 2, -420));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
