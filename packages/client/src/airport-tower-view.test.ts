import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRPORT_TOWER } from '@game/shared';
import { AirportTowerView, towerParts } from './airport-tower-view';

describe('the airport tower view', () => {
  it('is one mesh in a couple of thousand triangles, from the ground to the mast top over its own plan', () => {
    const view = new AirportTowerView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBe(1);
    const g = meshes[0]!.geometry;
    expect(g.getAttribute('position').count / 3).toBeLessThan(2500);
    g.computeBoundingBox();
    const b = g.boundingBox!;
    const T = AIRPORT_TOWER;
    expect(b.min.y).toBeCloseTo(0, 6);
    expect(b.max.y).toBeGreaterThan(T.mastTop);
    expect(b.max.y).toBeLessThan(T.mastTop + 1);
    expect(b.min.x).toBeGreaterThan(T.x - T.baseX - 0.5);
    expect(b.max.x).toBeLessThan(T.x + T.baseX + 0.5);
    expect(b.min.z).toBeGreaterThan(T.z - T.cab - 2.5);
    expect(b.max.z).toBeLessThan(T.z + T.cab + 2.5);
    view.dispose();
  });

  it('gives every part a colour, a normal and a uv so they merge', () => {
    for (const p of towerParts()) {
      expect(p.index).toBeNull();
      for (const name of ['position', 'normal', 'uv', 'color']) expect(p.getAttribute(name), name).toBeDefined();
      p.dispose();
    }
  });

  it('hides past its draw distance and shows inside it', () => {
    const view = new AirportTowerView(false, 300);
    view.update(new THREE.Vector3(AIRPORT_TOWER.x + 300 + AIRPORT_TOWER.mastTop + 1, 2, AIRPORT_TOWER.z));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(AIRPORT_TOWER.x + 300, 2, AIRPORT_TOWER.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
