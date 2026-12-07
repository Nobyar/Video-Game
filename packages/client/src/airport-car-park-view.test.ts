import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRPORT_BUSES, CAR_PARK, SHUTTLE_BUS, TERMINAL } from '@game/shared';
import { AirportCarParkView, busParts, carParkParts } from './airport-car-park-view';

describe('the airport car park view', () => {
  it('is one mesh in a few thousand triangles', () => {
    const view = new AirportCarParkView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.length).toBe(1);
    expect(meshes[0]!.geometry.getAttribute('position').count / 3).toBeLessThan(9000);
    view.dispose();
  });

  it('draws each bus over its own box, on its wheels', () => {
    for (const b of AIRPORT_BUSES) {
      const box = new THREE.Box3();
      for (const g of busParts(b.x, b.z)) {
        expect(g.index).toBeNull();
        g.computeBoundingBox();
        box.union(g.boundingBox!);
        g.dispose();
      }
      expect(box.min.x).toBeGreaterThan(b.x - SHUTTLE_BUS.length / 2 - 0.2);
      expect(box.max.x).toBeLessThan(b.x + SHUTTLE_BUS.length / 2 + 0.2);
      expect(box.min.z).toBeGreaterThan(b.z - SHUTTLE_BUS.width / 2 - 0.1);
      expect(box.max.z).toBeLessThan(b.z + SHUTTLE_BUS.width / 2 + 0.1);
      expect(box.min.y).toBeCloseTo(0, 6);
      expect(box.max.y).toBeLessThan(SHUTTLE_BUS.height + 0.3);
    }
  });

  it('keeps everything in the block or by the terminal door, and hides past its range', () => {
    const box = new THREE.Box3();
    for (const g of carParkParts()) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
      g.dispose();
    }
    expect(box.min.x).toBeGreaterThan(TERMINAL.east);
    expect(box.max.x).toBeLessThanOrEqual(CAR_PARK.east + 0.01);
    expect(box.max.z).toBeLessThanOrEqual(CAR_PARK.south + 0.01);
    const view = new AirportCarParkView(false, 300);
    view.update(new THREE.Vector3(CAR_PARK.east + 301, 2, CAR_PARK.north + 5));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(CAR_PARK.east + 299, 2, CAR_PARK.north + 5));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
