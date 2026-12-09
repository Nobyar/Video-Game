import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { PILAR_CANAL_DISTRICT, PILAR_VILLA, PILAR_VILLAS, pilarVillaHeight } from '@game/shared';
import { PilarVillasView, villaHedges, villaParts } from './pilar-villas-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

// The hedges' leaf texture is drawn on a canvas: a stand-in 2D context that takes every call.
const ctx2d: object = new Proxy({}, { get: () => () => ctx2d, set: () => true });

describe("Cayo Pilar's villas view", () => {
  beforeEach(() => {
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) });
    vi.stubGlobal('Path2D', class {});
  });
  afterEach(() => vi.unstubAllGlobals());

  it('draws every villa in a handful of draws and a modest triangle count, hidden from afar', () => {
    const view = new PilarVillasView(true, 300);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBeLessThanOrEqual(6);
    let total = 0;
    for (const m of meshes) total += tris(m.geometry) * ((m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1);
    expect(total).toBeLessThan(110_000);
    view.update(new THREE.Vector3(0, 2, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(900, 2, 236));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps each villa inside the quarter and under its roof line, with its pool water under the coping', () => {
    for (const v of PILAR_VILLAS) {
      const parts = villaParts(v);
      const all = new THREE.Box3();
      for (const g of [...parts.solid, ...parts.glass, ...parts.water]) {
        g.computeBoundingBox();
        all.union(g.boundingBox!);
      }
      expect(all.min.x).toBeGreaterThan(PILAR_CANAL_DISTRICT.west);
      expect(all.max.x).toBeLessThan(PILAR_CANAL_DISTRICT.east);
      // The north bank's drives run to the sidewalk, the quarter's north edge.
      expect(all.min.z).toBeGreaterThanOrEqual(PILAR_CANAL_DISTRICT.north);
      expect(all.max.z).toBeLessThan(PILAR_CANAL_DISTRICT.south);
      expect(all.min.y).toBeGreaterThanOrEqual(-1e-6);
      // The roof slab's top: the roof line.
      expect(all.max.y).toBeCloseTo(pilarVillaHeight(), 5);
      expect(parts.water.length).toBe(v.pool ? 1 : 0);
      for (const g of parts.water) expect(g.boundingBox!.max.y).toBeLessThan(PILAR_VILLA.poolWall);
      for (const g of [...parts.solid, ...parts.glass, ...parts.water]) g.dispose();
    }
  });

  it('runs a hedge down each lot but leaves the islet garden open to its footbridges', () => {
    const counts = PILAR_VILLAS.map((v) => villaHedges(v).length);
    expect(counts.filter((n) => n === 0).length).toBe(1);
    expect(counts.filter((n) => n === 1).length).toBe(PILAR_VILLAS.length - 1);
  });
});
