import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { GUNBOAT, GUNBOAT_GUN, GUNBOAT_GUNNER, VehicleModel, WATER_LEVEL } from '@game/shared';
import { aimGunboatGun, buildGunboatModel, gunboatBeam } from './gunboat-model';
import { boatSeat } from './vehicle-seat';
import { HULL_BREAKUP } from './boat-wreck';

describe('gunboat model', () => {
  const material = new THREE.MeshBasicMaterial();
  const model = buildGunboatModel(material);

  it('fits its hull spec: keel at 0, bow on -Z, within the collision box', () => {
    const box = new THREE.Box3().setFromObject(model);
    expect(box.min.y).toBeCloseTo(0, 1);
    expect(box.min.z).toBeGreaterThanOrEqual(-GUNBOAT.halfLength - 0.01);
    expect(box.max.z).toBeLessThanOrEqual(GUNBOAT.halfLength + 0.5);
    expect(Math.max(-box.min.x, box.max.x)).toBeLessThanOrEqual(GUNBOAT.halfWidth + 0.01);
    expect(box.max.y).toBeLessThanOrEqual(WATER_LEVEL - GUNBOAT.keel + GUNBOAT.airDraft + 0.1);
    expect(gunboatBeam(-GUNBOAT.halfLength)).toBeLessThan(0.2);
    expect(gunboatBeam(0)).toBe(GUNBOAT.halfWidth);
  });

  it("puts the gun's pintle where the server fires from, and turns it to the gunner's aim", () => {
    const yaw = model.getObjectByName('deck-gun-yaw')!;
    const pitch = model.getObjectByName('deck-gun-pitch')!;
    expect(yaw.position.y + GUNBOAT.keel - WATER_LEVEL).toBeCloseTo(GUNBOAT_GUN.pivot.up, 5);
    expect(yaw.position.z).toBeCloseTo(-GUNBOAT_GUN.pivot.forward, 5);
    aimGunboatGun(model, { yaw: 0.5, pitch: 0.2 });
    expect(yaw.rotation.y).toBe(0.5);
    expect(pitch.rotation.x).toBe(0.2);
    // The muzzle swings toward port (-X) for a positive (left) yaw and rises for a positive pitch.
    model.updateMatrixWorld(true);
    const muzzle = new THREE.Vector3(0, 0.08, -GUNBOAT_GUN.barrel).applyMatrix4(pitch.matrixWorld);
    expect(muzzle.x).toBeLessThan(-0.3);
    expect(muzzle.y).toBeGreaterThan(yaw.position.y);
    aimGunboatGun(model, null);
    expect(yaw.rotation.y).toBe(0);
  });

  it('has the helmsman at the console and the gunner on the grips behind the gun', () => {
    const helm = boatSeat(VehicleModel.Gunboat);
    expect(helm.hip.z).toBeGreaterThan(helm.grip.z);
    const gunner = boatSeat(VehicleModel.Gunboat, false, GUNBOAT_GUNNER);
    expect(gunner.hands).toBeDefined();
    expect(gunner.hip.z).toBeGreaterThan(gunner.hands!.left.z);
    expect(gunner.hands!.left.distanceTo(gunner.hip)).toBeLessThan(1.3);
  });

  it('breaks up into pieces when it goes up', () => {
    expect(HULL_BREAKUP[VehicleModel.Gunboat]?.length).toBeGreaterThan(0);
  });
});
