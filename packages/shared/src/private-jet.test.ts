import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from './physics';
import { AIRCRAFT_ID_BASE, Simulation } from './sim';
import { TICK_DT } from './constants';
import { Buttons } from './movement';
import type { InputCommand } from './input';
import { VehicleModel } from './boat';
import { aircraftGun, aircraftLauncher, aircraftSpec, airborne, gearUp, hoverSet, isJet, nozzle, PRIVATE_JET } from './aircraft';
import { flareLoad } from './flares';
import { seatCount, seatName } from './seats';
import { BASE_AIRCRAFT, CITY_WITH_BASE } from './world/military';
import { AIRPORT_RUNWAY } from './world/isla-larga';
import { JET_STANDS, PRIVATE_JETS } from './world/private-aviation';
import { HANGAR_AIRLINERS } from './world/airport-hangars';
import { PRIVATE_JET_SHAPE, privateJetHull } from './private-jet';

beforeAll(() => initPhysics());

// The jets come after the base's aircraft and the airliners in the hangars (CITY_WITH_BASE.aircraft).
const FIRST_JET = AIRCRAFT_ID_BASE + BASE_AIRCRAFT.length + HANGAR_AIRLINERS.length;
type Sample = Omit<InputCommand, 'seq'>;
const fly = (yaw: number, o: Partial<Sample> = {}): Sample => ({ moveX: 0, moveZ: 0, yaw, pitch: 0, buttons: 0, ...o });

/** A room's sim with player 1 aboard the first private jet (standing on its stand), and a helper to fly it. */
function aboard() {
  const sim = new Simulation(CITY_WITH_BASE);
  sim.spawnVehicles();
  const v = sim.vehicles.get(FIRST_JET)!;
  sim.setPlayer(1, { x: v.x - aircraftSpec(v).halfWidth - 1, y: v.y, z: v.z - 4, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
  let seq = 0;
  const run = (input: Sample, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      sim.applyInput(1, { seq: ++seq, ...input }, TICK_DT);
      sim.stepUnoccupied(TICK_DT);
    }
  };
  run(fly(v.yaw, { buttons: Buttons.Use }), 1);
  return { sim, v, run };
}

/** The jet put at the runway's west end, nose east down the centre line. */
function lineUp(sim: Simulation, v: ReturnType<typeof aboard>['v']): void {
  v.x = AIRPORT_RUNWAY.west + 30;
  v.z = AIRPORT_RUNWAY.z;
  v.yaw = -Math.PI / 2;
  sim.setVehicle(v);
}

describe('the private jets', () => {
  it('park on four of the jet centre stands, nose to the runway, gear down and on their wheels', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    sim.spawnVehicles();
    expect(PRIVATE_JETS.length).toBe(4);
    PRIVATE_JETS.forEach((pose, i) => {
      const v = sim.vehicles.get(FIRST_JET + i)!;
      expect(v.model).toBe(VehicleModel.PrivateJet);
      expect(JET_STANDS.some((s) => s.x === v.x && s.z === v.z)).toBe(true);
      expect(v.yaw).toBe(pose.yaw);
      expect(airborne(v)).toBe(false);
      expect(v.y).toBe(0);
      expect(isJet(v) && !hoverSet(v) && nozzle(v) === 0 && !gearUp(v)).toBe(true);
    });
  });

  it('carry a pilot, a co-pilot and four in the cabin, and no guns, missiles or flares', () => {
    const v = { id: FIRST_JET, model: VehicleModel.PrivateJet, police: false };
    expect(seatCount(v)).toBe(6);
    expect([0, 1, 2, 5].map((s) => seatName(v, s))).toEqual(['Pilot', 'Co-pilot', 'Cabin', 'Cabin']);
    expect(aircraftGun(v)).toBeNull();
    expect(aircraftLauncher(v)).toBeNull();
    expect(flareLoad(v)).toBe(0);
  });

  it('have a hull within the spec box, wings and tail beyond the fuselage, wheels on the ground', () => {
    const S = PRIVATE_JET_SHAPE;
    const all = privateJetHull().flat();
    const xs = all.filter((_, i) => i % 3 === 0);
    const ys = all.filter((_, i) => i % 3 === 1);
    const zs = all.filter((_, i) => i % 3 === 2);
    expect(Math.max(...xs)).toBeCloseTo(S.wing.span, 5);
    expect(Math.min(...zs)).toBeCloseTo(S.noseZ, 5);
    expect(Math.max(...zs)).toBeLessThanOrEqual(S.tailZ + 1e-6);
    expect(Math.max(...ys)).toBeCloseTo(S.fin.top + 0.05, 5);
    // The belly clears the ground on the gear.
    expect(Math.min(...ys)).toBeGreaterThan(0.5);
    expect(PRIVATE_JET.centre).toBeCloseTo(S.axisY, 5);
  });

  it('boards at its stand and takes off down the runway: rotating near 48 m/s, off in about 150 m, then climbing with the gear up', () => {
    const { sim, v, run } = aboard();
    expect(v.driver).toBe(1);
    lineUp(sim, v);
    const start = v.x;
    let t = 0;
    while (!airborne(v) && t++ < 30 * 20) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    expect(airborne(v)).toBe(true);
    expect(v.speed).toBeGreaterThan(PRIVATE_JET.wing!.rotate * 0.95);
    const roll = v.x - start;
    expect(roll).toBeGreaterThan(80);
    expect(roll).toBeLessThan(220);
    expect(Math.abs(v.z - AIRPORT_RUNWAY.z)).toBeLessThan(1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.3, buttons: Buttons.Reload }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.15 }), 30 * 6);
    expect(gearUp(v)).toBe(true);
    expect(v.y).toBeGreaterThan(25);
    expect(v.health ?? 1).toBeGreaterThan(0);
  });

  it("can't hover: the nozzle key does nothing, on the ground or in the air", () => {
    const { v, run } = aboard();
    run(fly(v.yaw, { buttons: Buttons.Switch }), 1);
    run(fly(v.yaw), 30);
    expect(hoverSet(v)).toBe(false);
    expect(nozzle(v)).toBe(0);
    // And Space on the stand doesn't lift it.
    run(fly(v.yaw, { buttons: Buttons.Rise }), 30 * 3);
    expect(airborne(v)).toBe(false);
  });

  it('cruises slower than the F-35B: flat out in level flight it settles under its 100 m/s top speed', () => {
    const { sim, v, run } = aboard();
    lineUp(sim, v);
    let t = 0;
    while (!airborne(v) && t++ < 30 * 20) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.2 }), 30 * 8);
    run(fly(v.yaw, { moveZ: -1 }), 30 * 50);
    const speed = Math.hypot(v.speed, v.lateral, v.vy ?? 0);
    expect(speed).toBeGreaterThan(80);
    expect(speed).toBeLessThan(PRIVATE_JET.maxSpeed + 2);
    expect(speed).toBeLessThan(aircraftSpec({ model: VehicleModel.F35B }).maxSpeed);
  });
});
