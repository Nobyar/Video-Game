import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { VehicleModel } from '@game/shared';
import { AircraftView, type AircraftPose } from './aircraft-view';

const pose = (over: Partial<AircraftPose> = {}): AircraftPose => ({ id: 80, model: VehicleModel.F35B, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, steer: 0, shift: 0, siren: false, wrecked: false, health: 250, ...over });

describe('aircraft past the draw distance', () => {
  it('are hidden parked, like the buildings round them, and drawn again in range or once airborne', () => {
    const view = new AircraftView(null, new THREE.MeshStandardMaterial());
    let near = false;
    view.inRange = () => near;
    // Parked out of range (the base's jets seen from Lantern Point on Low): not drawn.
    view.update([pose()], 1 / 60);
    expect(view.root(80)!.visible).toBe(false);
    // In the air it always draws, however far.
    view.update([pose({ y: 120, vy: 0 })], 1 / 60);
    expect(view.root(80)!.visible).toBe(true);
    // Parked and in range.
    near = true;
    view.update([pose()], 1 / 60);
    expect(view.root(80)!.visible).toBe(true);
    view.dispose();
  });
});
