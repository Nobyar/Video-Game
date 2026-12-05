import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { AIRPORT_GROUND_VEHICLES, airportGroundVehicleStatics } from '@game/shared';
import { AirportGroundVehiclesView, groundVehicleParts, groundVehicleSpots } from './airport-ground-vehicles-view';

describe('AirportGroundVehiclesView', () => {
  it('draws every vehicle as one small mesh, within its collider', () => {
    const view = new AirportGroundVehiclesView(false, 300);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    expect(meshes.length).toBe(1);
    const g = meshes[0]!.geometry;
    expect(g.getAttribute('color')).toBeDefined();
    expect(g.getAttribute('position').count / 3).toBeLessThan(4000);
    // Every part sits over one vehicle's plan (a drawbar or push bar may reach just past it).
    const statics = airportGroundVehicleStatics();
    for (const p of groundVehicleParts()) {
      p.computeBoundingBox();
      const c = p.boundingBox!.getCenter(new THREE.Vector3());
      expect(statics.some((s) => Math.abs(c.x - s.x) < s.hx + 0.7 && Math.abs(c.z - s.z) < s.hz + 0.2)).toBe(true);
      expect(p.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
      p.dispose();
    }
    view.dispose();
  });

  it('is drawn for its warm-up frames, then only near the stand or the hangar', () => {
    expect(groundVehicleSpots().length).toBe(2);
    const view = new AirportGroundVehiclesView(false, 300);
    const far = new THREE.Vector3(6.5, 2, 36);
    for (let i = 0; i < 3; i++) { view.update(far); expect(view.group.visible).toBe(true); }
    view.update(far);
    expect(view.group.visible).toBe(false);
    const v = AIRPORT_GROUND_VEHICLES[0]!;
    view.update(new THREE.Vector3(v.x0, 2, v.z + 50));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
