import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from './physics';
import { AIRCRAFT_ID_BASE, Simulation } from './sim';
import { TICK_DT } from './constants';
import { Buttons } from './movement';
import type { InputCommand } from './input';
import { VehicleModel } from './boat';
import { AIRLINER, aircraftGun, aircraftLauncher, aircraftSpec, airborne, gearUp, hoverSet, isJet, nozzle, PRIVATE_JET } from './aircraft';
import { flareLoad } from './flares';
import { seatCount, seatName } from './seats';
import { BASE_AIRCRAFT, CITY_WITH_BASE } from './world/military';
import { PRIVATE_JETS } from './world/private-aviation';
import { AIRPORT_RUNWAY } from './world/isla-larga';
import { AIRLINE_HANGAR, AIRLINER_ENVELOPE, AIRPORT_HANGARS, HANGAR_AIRLINERS } from './world/airport-hangars';
import { AIRLINER_SEATS, AIRLINER_SHAPE, airlinerHull } from './airliner';

beforeAll(() => initPhysics());

const FIRST_AIRLINER = AIRCRAFT_ID_BASE + BASE_AIRCRAFT.length + PRIVATE_JETS.length;
type Sample = Omit<InputCommand, 'seq'>;
const fly = (yaw: number, o: Partial<Sample> = {}): Sample => ({ moveX: 0, moveZ: 0, yaw, pitch: 0, buttons: 0, ...o });

/** A room's sim with player 1 aboard airliner `i` in its hangar, and a helper to fly it. */
function aboard(i = 0) {
  const sim = new Simulation(CITY_WITH_BASE);
  sim.spawnVehicles();
  const v = sim.vehicles.get(FIRST_AIRLINER + i)!;
  // Standing beside the nose on the left, under the flight deck.
  sim.setPlayer(1, { x: v.x + AIRLINER_SHAPE.radius + 1, y: v.y, z: v.z + 12, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
  let seq = 0;
  const run = (input: Sample, ticks: number) => {
    for (let k = 0; k < ticks; k++) {
      sim.applyInput(1, { seq: ++seq, ...input }, TICK_DT);
      sim.stepUnoccupied(TICK_DT);
    }
  };
  run(fly(v.yaw, { buttons: Buttons.Use }), 1);
  return { sim, v, run };
}

/** The airliner put at the runway's west end, nose east down the centre line. */
function lineUp(sim: Simulation, v: ReturnType<typeof aboard>['v']): void {
  v.x = AIRPORT_RUNWAY.west + 30;
  v.z = AIRPORT_RUNWAY.z;
  v.yaw = -Math.PI / 2;
  sim.setVehicle(v);
}

describe('the airliners', () => {
  it('match the envelope the hangars are built for', () => {
    const S = AIRLINER_SHAPE;
    expect(S.tailZ - S.noseZ).toBeCloseTo(AIRLINER_ENVELOPE.length, 6);
    expect(S.wing.span * 2).toBeCloseTo(AIRLINER_ENVELOPE.span, 6);
    expect(S.fin.top).toBeCloseTo(AIRLINER_ENVELOPE.height, 6);
  });

  it('wait one in each hangar, nose to the open door, gear down and on their wheels', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    sim.spawnVehicles();
    expect(HANGAR_AIRLINERS.length).toBe(AIRPORT_HANGARS.length);
    HANGAR_AIRLINERS.forEach((pose, i) => {
      const v = sim.vehicles.get(FIRST_AIRLINER + i)!;
      expect(v.model).toBe(VehicleModel.Airliner);
      expect(v.x).toBe(AIRPORT_HANGARS[i]!.x);
      // Facing south: its nose just out of the door, its tail clear of the back wall.
      const nose = v.z - AIRLINER_SHAPE.noseZ;
      const tail = v.z - AIRLINER_SHAPE.tailZ;
      expect(nose).toBeGreaterThan(AIRLINE_HANGAR.south);
      expect(nose).toBeLessThan(AIRLINE_HANGAR.south + 2);
      expect(tail).toBeGreaterThan(AIRLINE_HANGAR.north + AIRLINE_HANGAR.wall + 1);
      expect(v.yaw).toBeCloseTo(pose.yaw, 6);
      expect(airborne(v)).toBe(false);
      expect(v.y).toBe(0);
      expect(isJet(v) && !hoverSet(v) && nozzle(v) === 0 && !gearUp(v)).toBe(true);
    });
  });

  it('carry two pilots and seven in the cabin, and no guns, missiles or flares', () => {
    const v = { id: FIRST_AIRLINER, model: VehicleModel.Airliner, police: false };
    expect(seatCount(v)).toBe(AIRLINER_SEATS.length);
    expect(seatCount(v)).toBe(9);
    expect([0, 1, 2, 8].map((s) => seatName(v, s))).toEqual(['Captain', 'First officer', 'Cabin', 'Cabin']);
    expect(aircraftGun(v)).toBeNull();
    expect(aircraftLauncher(v)).toBeNull();
    expect(flareLoad(v)).toBe(0);
    // Every seat inside the fuselage.
    for (const [x, y, z] of AIRLINER_SEATS) {
      expect(Math.abs(x)).toBeLessThan(AIRLINER_SHAPE.radius - 0.5);
      expect(Math.abs(y - AIRLINER_SHAPE.axisY)).toBeLessThan(AIRLINER_SHAPE.radius - 0.5);
      expect(z).toBeGreaterThan(AIRLINER_SHAPE.noseZ + 2);
    }
  });

  it('have a hull within its shape, the engines clear of the ground, wheels on it', () => {
    const S = AIRLINER_SHAPE;
    const all = airlinerHull().flat();
    const xs = all.filter((_, i) => i % 3 === 0);
    const ys = all.filter((_, i) => i % 3 === 1);
    const zs = all.filter((_, i) => i % 3 === 2);
    expect(Math.max(...xs)).toBeCloseTo(S.wing.span, 5);
    expect(Math.min(...zs)).toBeCloseTo(S.noseZ, 5);
    expect(Math.max(...zs)).toBeLessThanOrEqual(S.tailZ + 1e-6);
    expect(Math.max(...ys)).toBeCloseTo(S.fin.top, 5);
    expect(Math.min(...ys)).toBeGreaterThan(0.5);
    expect(AIRLINER.centre).toBeCloseTo(S.axisY, 5);
  });

  it('is boarded in its hangar and taxis out of the door under its own power', () => {
    const { v, run } = aboard(1);
    expect(v.driver).toBe(1);
    const z0 = v.z;
    // A little throttle, then let it roll, nose straight out of the door.
    run(fly(v.yaw, { moveZ: -1 }), 30 * 4);
    run(fly(v.yaw), 30 * 8);
    // Its tail out of the door: the whole airliner on the apron.
    expect(v.z - z0).toBeGreaterThan(AIRLINER_ENVELOPE.length);
    expect(Math.abs(v.x - AIRPORT_HANGARS[1]!.x)).toBeLessThan(1);
    expect(airborne(v)).toBe(false);
    expect(v.health ?? 1).toBeGreaterThan(0);
  });

  it('takes off down the runway, rotating near 56 m/s inside its length, then climbs with the gear up', () => {
    const { sim, v, run } = aboard();
    lineUp(sim, v);
    const start = v.x;
    let t = 0;
    while (!airborne(v) && t++ < 30 * 30) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    expect(airborne(v)).toBe(true);
    expect(v.speed).toBeGreaterThan(AIRLINER.wing!.rotate * 0.95);
    const roll = v.x - start;
    expect(roll).toBeGreaterThan(PRIVATE_JET.wing!.rotate ** 2 / (2 * PRIVATE_JET.wing!.thrust));
    expect(roll).toBeLessThan(AIRPORT_RUNWAY.east - AIRPORT_RUNWAY.west - 60);
    expect(Math.abs(v.z - AIRPORT_RUNWAY.z)).toBeLessThan(1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.3, buttons: Buttons.Reload }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.15 }), 30 * 6);
    expect(gearUp(v)).toBe(true);
    expect(v.y).toBeGreaterThan(20);
    expect(v.health ?? 1).toBeGreaterThan(0);
  });

  it("can't hover, and flat out it stays under its top speed", () => {
    const { sim, v, run } = aboard();
    run(fly(v.yaw, { buttons: Buttons.Switch }), 1);
    run(fly(v.yaw, { buttons: Buttons.Rise }), 30 * 2);
    expect(hoverSet(v)).toBe(false);
    expect(airborne(v)).toBe(false);
    lineUp(sim, v);
    let t = 0;
    while (!airborne(v) && t++ < 30 * 30) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.2 }), 30 * 8);
    run(fly(v.yaw, { moveZ: -1 }), 30 * 50);
    const speed = Math.hypot(v.speed, v.lateral, v.vy ?? 0);
    expect(speed).toBeGreaterThan(80);
    expect(speed).toBeLessThan(AIRLINER.maxSpeed + 2);
    expect(aircraftSpec(v).name).toBe('Airliner');
  });
});
