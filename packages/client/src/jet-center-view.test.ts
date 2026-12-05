import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { JET_CENTER, JET_HANGAR, JET_LOUNGE } from '@game/shared';
import { hangarParts, JET_SIGNS, JetCenterView, jetSigns, loungeParts } from './jet-center-view';

const bounds = (parts: THREE.BufferGeometry[]): THREE.Box3 => {
  const box = new THREE.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    g.dispose();
  }
  return box;
};

describe('the jet centre view', () => {
  it('draws both buildings and their boards in two meshes and a few thousand triangles', () => {
    const view = new JetCenterView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['jet-center-buildings', 'jet-center-signs']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(3000);
    view.dispose();
  });

  it('builds each building over its own plan', () => {
    const l = bounds(loungeParts());
    expect(l.min.x).toBeGreaterThan(JET_LOUNGE.west - 1);
    expect(l.max.x).toBeLessThan(JET_LOUNGE.east + 1);
    expect(l.min.z).toBeGreaterThan(JET_LOUNGE.north - 1);
    expect(l.max.z).toBeLessThan(JET_LOUNGE.south + 1);
    expect(l.min.y).toBeCloseTo(0, 6);
    const h = bounds(hangarParts());
    expect(h.min.x).toBeGreaterThan(JET_HANGAR.west - 1);
    expect(h.max.x).toBeLessThan(JET_HANGAR.east + 1);
    expect(h.max.y).toBeCloseTo(JET_HANGAR.ridge, 0);
  });

  it('hangs each board on its own row of the sheet, facing the stands', () => {
    const g = jetSigns();
    expect(g.getAttribute('position').count).toBe(JET_SIGNS.length * 4);
    g.computeVertexNormals();
    expect(g.getAttribute('normal').getZ(0)).toBeCloseTo(-1, 5);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < JET_SIGNS.length; i++) {
      for (let k = 0; k < 4; k++) {
        const v = uv.getY(i * 4 + k);
        expect(v).toBeGreaterThanOrEqual(1 - (i + 1) / JET_SIGNS.length - 1e-6);
        expect(v).toBeLessThanOrEqual(1 - i / JET_SIGNS.length + 1e-6);
      }
    }
    g.dispose();
  });

  it('hides past its draw distance from the apron', () => {
    const view = new JetCenterView(false, 500);
    view.update(new THREE.Vector3(JET_CENTER.west - 400, 2, JET_CENTER.north));
    expect(view.group.visible).toBe(true);
    view.update(new THREE.Vector3(JET_CENTER.west - 600, 2, JET_CENTER.north));
    expect(view.group.visible).toBe(false);
    view.dispose();
  });
});
