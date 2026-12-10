import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three/webgpu';
import { PILAR_POLICE_LOT, POLICE_STATION } from '@game/shared';
import { PilarPoliceView, policeParts } from './pilar-police-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
// The lettering and flags are drawn on canvases: a stand-in 2D context that takes every call.
const ctx2d: object = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 10 }) : () => ctx2d), set: () => true });

describe("Cayo Pilar's police station view", () => {
  beforeEach(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) }));
  afterEach(() => vi.unstubAllGlobals());

  it('draws the station in five meshes and a few thousand triangles, hidden from afar', () => {
    const view = new PilarPoliceView(true, 300);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['pilar-police-body', 'pilar-police-glass', 'pilar-police-signs', 'pilar-police-flags', 'pilar-police-lamp']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(15_000);
    view.update(new THREE.Vector3(0, 2, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3((POLICE_STATION.west + POLICE_STATION.east) / 2, 2, PILAR_POLICE_LOT.north - 20));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps everything on its block, the mast tallest', () => {
    const parts = policeParts();
    const box = new THREE.Box3();
    for (const list of Object.values(parts)) for (const g of list) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      g.dispose();
    }
    const L = PILAR_POLICE_LOT;
    expect(box.min.x).toBeGreaterThan(L.west - 0.3);
    expect(box.max.x).toBeLessThan(L.east + 0.3);
    expect(box.min.z).toBeGreaterThan(L.north - 0.3);
    expect(box.max.z).toBeLessThan(L.south + 0.3);
    expect(box.max.y).toBeGreaterThan(POLICE_STATION.height + 12);
  });
});
