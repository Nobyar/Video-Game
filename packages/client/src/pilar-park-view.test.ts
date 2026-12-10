import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { PILAR_PLAZA, PILAR_PARK_TREES, PILAR_PARK } from '@game/shared';
import { crownOf, parkParts, pilarParkPlanting, PilarParkView } from './pilar-park-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

// The crowns' leaf-clump texture is drawn on a canvas: a stand-in 2D context that takes every call.
const ctx2d: object = new Proxy({}, { get: () => () => ctx2d, set: () => true });

describe('Parque Pilar view', () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) });
    vi.stubGlobal('Path2D', class {});
  });
  afterEach(() => vi.unstubAllGlobals());

  for (const shadows of [false, true]) {
    it(`draws the park in a handful of draws and within its triangle budget (${shadows ? 'Medium' : 'Low'}), hidden from afar`, () => {
      const view = new PilarParkView(shadows, 400);
      const meshes: THREE.Mesh[] = [];
      view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
      expect(meshes.length).toBeLessThanOrEqual(7);
      let total = 0;
      for (const m of meshes) total += tris(m.geometry) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
      expect(total).toBeLessThan(shadows ? 260_000 : 130_000);
      view.update(new THREE.Vector3(0, 2, 0));
      expect(view.group.visible).toBe(false);
      view.update(new THREE.Vector3(PILAR_PLAZA.x, 2, PILAR_PLAZA.z + 30));
      expect(view.group.visible).toBe(true);
      view.dispose();
    });
  }

  it('keeps everything it builds inside the park', () => {
    const parts = parkParts();
    const box = new THREE.Box3();
    for (const list of Object.values(parts)) for (const g of list) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      g.dispose();
    }
    expect(box.min.x).toBeGreaterThan(PILAR_PARK.west);
    expect(box.max.x).toBeLessThan(PILAR_PARK.east);
    expect(box.min.z).toBeGreaterThan(PILAR_PARK.north);
    expect(box.max.z).toBeLessThan(PILAR_PARK.south + 2.5);
  });

  it('gives every shade tree a crown over its trunk, and plants the beds', () => {
    for (const t of PILAR_PARK_TREES.filter((q) => q.kind === 'shade')) {
      const balls = crownOf(t);
      expect(balls.length).toBeGreaterThan(3);
      for (const [x, y, z] of balls) {
        expect(Math.hypot(x - t.x, z - t.z)).toBeLessThan(4.5);
        expect(y).toBeGreaterThan(2.5);
      }
    }
    expect(pilarParkPlanting(false).reduce((n, [, p]) => n + p.length, 0)).toBeGreaterThan(30);
  });
});
