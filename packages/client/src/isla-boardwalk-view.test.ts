import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { BOARDWALK, BOARDWALK_BOUNDS, BOARDWALK_FIXTURES } from '@game/shared';
import { DECK_Y, fixtureParts, IslaBoardwalkView, railParts, strip } from './isla-boardwalk-view';

describe("Isla Larga's boardwalk view", () => {
  it('draws the deck, the promenade and the fixtures in three meshes, under 20k triangles', () => {
    const view = new IslaBoardwalkView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-boardwalk-deck', 'isla-promenade', 'isla-boardwalk-fixtures']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(20000);
    view.dispose();
  });

  it('lays the deck flat and facing up, its uvs in metres along and across', () => {
    const g = strip(0, BOARDWALK.deck, DECK_Y);
    const n = g.getAttribute('normal');
    for (let i = 0; i < n.count; i++) expect(n.getY(i)).toBeGreaterThan(0.99);
    const uv = g.getAttribute('uv');
    let across = 0;
    for (let i = 0; i < uv.count; i++) across = Math.max(across, uv.getX(i));
    expect(across).toBeCloseTo(BOARDWALK.deck, 6);
    g.dispose();
  });

  it('keeps the rail and fixtures inside the boardwalk', () => {
    const box = new THREE.Box3();
    for (const g of [...railParts(), ...BOARDWALK_FIXTURES.flatMap(fixtureParts)]) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      g.dispose();
    }
    expect(box.min.x).toBeGreaterThan(BOARDWALK_BOUNDS.west - 1);
    expect(box.max.x).toBeLessThan(BOARDWALK_BOUNDS.east + 1);
    expect(box.min.z).toBeGreaterThan(BOARDWALK_BOUNDS.north - 1);
    expect(box.max.z).toBeLessThan(BOARDWALK_BOUNDS.south + 1);
  });

  it('hides past its draw distance and shows inside it', () => {
    const view = new IslaBoardwalkView(false, 300);
    view.update(new THREE.Vector3(BOARDWALK_BOUNDS.east + 301, 2, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(BOARDWALK_BOUNDS.east + 299, 2, 0));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
