import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from './physics';
import { Simulation } from './sim';
import { TICK_DT } from './constants';
import { Buttons } from './movement';
import type { InputCommand } from './input';
import { aircraftGun, aircraftLauncher, aircraftSpec, airborne, gearUp, hoverSet, isAircraft, isJet, nozzle } from './aircraft';
import { flareLoad } from './flares';
import { seatCount, seatName, seatPoint } from './seats';
import { CITY_WITH_BASE } from './world/military';
import { AIRPORT_RUNWAY } from './world/isla-larga';
import { AIRLINE_HANGAR, AIRLINER_ENVELOPE, AIRPORT_HANGARS, HANGAR_AIRLINERS } from './world/airport-hangars';
import { AIRLINER_SHAPE, AIRLINER_TYPES, airlinerHull, airlinerSeats, airlinerType, isAirliner, wingYAt, type AirlinerType } from './airliner';

beforeAll(() => initPhysics());

type Sample = Omit<InputCommand, 'seq'>;
const fly = (yaw: number, o: Partial<Sample> = {}): Sample => ({ moveX: 0, moveZ: 0, yaw, pitch: 0, buttons: 0, ...o });

/** The bounds of a hull's points: [min, max] of x, y and z. */
function extent(hulls: number[][]): { x: [number, number]; y: [number, number]; z: [number, number] } {
  const all = hulls.flat();
  const axis = (k: number) => all.filter((_, i) => i % 3 === k);
  const mm = (a: number[]): [number, number] => [Math.min(...a), Math.max(...a)];
  return { x: mm(axis(0)), y: mm(axis(1)), z: mm(axis(2)) };
}

/** A room's sim with player 1 aboard the airliner of type `t` in its hangar, and a helper to fly it. */
function aboard(t: AirlinerType) {
  const sim = new Simulation(CITY_WITH_BASE);
  sim.spawnVehicles();
  const v = [...sim.vehicles.values()].find((o) => o.model === t.model)!;
  // Standing beside the nose on the left, under the flight deck.
  sim.setPlayer(1, { x: v.x + t.shape.radius + 1, y: v.y, z: v.z + (-t.shape.noseZ - 4.5), vx: 0, vz: 0, yaw: 0, vehicle: 0 });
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
  it('are four different types, one for each airline hangar', () => {
    expect(AIRLINER_TYPES.length).toBe(AIRPORT_HANGARS.length);
    expect(new Set(AIRLINER_TYPES.map((t) => t.model)).size).toBe(AIRLINER_TYPES.length);
    expect(new Set(AIRLINER_TYPES.map((t) => t.hangar)).size).toBe(AIRPORT_HANGARS.length);
    expect(new Set(AIRLINER_TYPES.map((t) => t.name)).size).toBe(AIRLINER_TYPES.length);
    // Engines: two under the wings, two on the tail, two propellers, three.
    expect(AIRLINER_TYPES.map((t) => [t.shape.engines.length, t.shape.engines[0]!.mount, !!t.shape.engines[0]!.prop])).toEqual([
      [2, 'wing', false],
      [2, 'fuselage', false],
      [2, 'wing', true],
      [3, 'fuselage', false],
    ]);
    // A high wing across the roof on the turboprop; T-tails on all but the twinjet.
    expect(AIRLINER_TYPES[2]!.shape.wing.y).toBeGreaterThan(AIRLINER_TYPES[2]!.shape.axisY);
    for (const t of AIRLINER_TYPES.slice(1)) expect(t.shape.tailplane.y).toBeGreaterThan(t.shape.fin.top - 0.5);
    expect(AIRLINER_SHAPE.tailplane.y).toBeLessThan(AIRLINER_SHAPE.axisY + AIRLINER_SHAPE.radius + 1);
    for (const t of AIRLINER_TYPES) {
      expect(isAirliner({ model: t.model })).toBe(true);
      expect(airlinerType(t.model)).toBe(t);
      expect(isAircraft({ model: t.model }) && isJet({ model: t.model })).toBe(true);
      expect(aircraftSpec({ model: t.model }).name).toBe(t.name);
    }
  });

  it('the twinjet fills the envelope the hangars are built for, and every other fits inside it', () => {
    const S = AIRLINER_SHAPE;
    expect(S.tailZ - S.noseZ).toBeCloseTo(AIRLINER_ENVELOPE.length, 6);
    expect(S.wing.span * 2).toBeCloseTo(AIRLINER_ENVELOPE.span, 6);
    expect(S.fin.top).toBeCloseTo(AIRLINER_ENVELOPE.height, 6);
    for (const t of AIRLINER_TYPES) {
      const e = extent(airlinerHull(t.shape));
      const propTips = t.shape.engines.map((g) => Math.abs(g.x) + (g.prop ?? 0));
      expect(e.z[1] - e.z[0], t.name).toBeLessThanOrEqual(AIRLINER_ENVELOPE.length + 1e-6);
      expect(Math.max(e.x[1], ...propTips) * 2, t.name).toBeLessThanOrEqual(AIRLINER_ENVELOPE.span + 1e-6);
      expect(e.y[1], t.name).toBeLessThanOrEqual(AIRLINER_ENVELOPE.height + 1e-6);
    }
  });

  it('wait in their own airline hangars, nose to the open door, gear down and on their wheels', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    sim.spawnVehicles();
    expect(HANGAR_AIRLINERS.length).toBe(AIRPORT_HANGARS.length);
    for (const t of AIRLINER_TYPES) {
      const parked = [...sim.vehicles.values()].filter((o) => o.model === t.model);
      expect(parked.length, t.name).toBe(1);
      const v = parked[0]!;
      expect(v.x).toBe(AIRPORT_HANGARS[t.hangar]!.x);
      // Facing south: its nose just out of the door, its tail (or tail engine) clear of the back wall.
      const e = extent(airlinerHull(t.shape));
      const nose = v.z - e.z[0];
      const tail = v.z - e.z[1];
      expect(nose).toBeGreaterThan(AIRLINE_HANGAR.south);
      expect(nose).toBeLessThan(AIRLINE_HANGAR.south + 2);
      expect(tail).toBeGreaterThan(AIRLINE_HANGAR.north + AIRLINE_HANGAR.wall + 1);
      // Its fin under the door's head, so it rolls straight out.
      expect(e.y[1]).toBeLessThan(AIRLINE_HANGAR.doorHead);
      expect(v.yaw).toBeCloseTo(Math.PI, 6);
      expect(airborne(v)).toBe(false);
      expect(v.y).toBe(0);
      expect(isJet(v) && !hoverSet(v) && nozzle(v) === 0 && !gearUp(v)).toBe(true);
    }
  });

  it.each(AIRLINER_TYPES.map((t) => [t.name, t] as const))('%s: carries two pilots and seven in the cabin, and no guns, missiles or flares', (_, t) => {
    const v = { id: 1, model: t.model, police: false };
    expect(seatCount(v)).toBe(9);
    expect([0, 1, 2, 8].map((s) => seatName(v, s))).toEqual(['Captain', 'First officer', 'Cabin', 'Cabin']);
    expect(aircraftGun(v)).toBeNull();
    expect(aircraftLauncher(v)).toBeNull();
    expect(flareLoad(v)).toBe(0);
    const S = t.shape;
    // Every seat inside the fuselage, the pilots behind the nose and ahead of the cabin.
    airlinerSeats(S).forEach(([x, y, z], i) => {
      expect(seatPoint(v, i)).toEqual({ kind: 'seat', at: [x, y, z] });
      expect(Math.abs(x)).toBeLessThan(S.radius - 0.4);
      expect(Math.abs(y - S.axisY)).toBeLessThan(S.radius - 0.5);
      expect(z).toBeGreaterThan(S.noseZ + 2);
      expect(z).toBeLessThan(S.cabinBackZ);
    });
  });

  it.each(AIRLINER_TYPES.map((t) => [t.name, t] as const))('%s: has a hull within its shape, engines and propellers clear of the ground and the fuselage', (_, t) => {
    const S = t.shape;
    const e = extent(airlinerHull(S));
    expect(e.x[1]).toBeCloseTo(S.wing.span, 5);
    expect(e.z[0]).toBeCloseTo(S.noseZ, 5);
    expect(e.y[1]).toBeCloseTo(S.fin.top, 5);
    expect(e.y[0]).toBeGreaterThan(0.5);
    expect(aircraftSpec({ model: t.model }).centre).toBeCloseTo(S.axisY, 5);
    for (const g of S.engines) {
      expect(g.y - g.radius).toBeGreaterThan(0.5);
      if (g.prop) {
        // The propeller's tip passes over the ground and outside the fuselage, under a wing that carries the nacelle.
        expect(g.y - g.prop).toBeGreaterThan(0.8);
        expect(Math.abs(g.x) - g.prop).toBeGreaterThan(S.radius + 0.3);
        expect(g.y + g.radius).toBeGreaterThan(wingYAt(S, g.x) - 0.1);
      }
      // A jet's nacelle hangs ahead of and below the wing, its top about level with the wing's.
      if (g.mount === 'wing' && !g.prop) expect(g.y + g.radius).toBeLessThan(wingYAt(S, g.x) + S.wing.thickness + 0.5);
    }
    // The main wheels under the fuselage or the wing roots, the nose wheel under the nose.
    expect(S.gear.mainX).toBeLessThan(S.radius + 1.5);
    expect(S.gear.noseZ).toBeLessThan(S.cabinFrontZ);
  });

  it.each(AIRLINER_TYPES.map((t) => [t.name, t] as const))('%s: is boarded in its hangar and taxis out of the door under its own power', (_, t) => {
    const { v, run } = aboard(t);
    expect(v.driver).toBe(1);
    const z0 = v.z;
    // A little throttle, then back to idle and the brakes: a taxi, not a take-off run.
    run(fly(v.yaw, { moveZ: -1 }), 30);
    run(fly(v.yaw), 30 * 3);
    run(fly(v.yaw, { moveZ: 1 }), 30 * 8);
    // Its tail out of the door: the whole airliner on the apron, short of the runway.
    expect(v.z - z0).toBeGreaterThan(t.shape.tailZ - t.shape.noseZ);
    expect(v.z).toBeLessThan(AIRPORT_RUNWAY.z);
    expect(Math.abs(v.x - AIRPORT_HANGARS[t.hangar]!.x)).toBeLessThan(1);
    expect(airborne(v)).toBe(false);
    expect(v.health ?? 1).toBeGreaterThan(0);
  });

  it.each(AIRLINER_TYPES.map((t) => [t.name, t] as const))('%s: takes off down the runway near its rotate speed, inside its length, then climbs with the gear up', (_, t) => {
    const { sim, v, run } = aboard(t);
    lineUp(sim, v);
    const start = v.x;
    let n = 0;
    while (!airborne(v) && n++ < 30 * 30) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    expect(airborne(v)).toBe(true);
    expect(v.speed).toBeGreaterThan(t.wing.rotate * 0.95);
    const roll = v.x - start;
    expect(roll).toBeGreaterThan(t.wing.rotate ** 2 / (2 * t.wing.thrust) * 0.8);
    expect(roll).toBeLessThan(AIRPORT_RUNWAY.east - AIRPORT_RUNWAY.west - 60);
    expect(Math.abs(v.z - AIRPORT_RUNWAY.z)).toBeLessThan(1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.3, buttons: Buttons.Reload }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.15 }), 30 * 6);
    expect(gearUp(v)).toBe(true);
    expect(v.y).toBeGreaterThan(20);
    expect(v.health ?? 1).toBeGreaterThan(0);
  });

  it.each(AIRLINER_TYPES.map((t) => [t.name, t] as const))("%s: can't hover, and flat out stays under its top speed", (_, t) => {
    const { sim, v, run } = aboard(t);
    run(fly(v.yaw, { buttons: Buttons.Switch }), 1);
    run(fly(v.yaw, { buttons: Buttons.Rise }), 30 * 2);
    expect(hoverSet(v)).toBe(false);
    expect(airborne(v)).toBe(false);
    lineUp(sim, v);
    let n = 0;
    while (!airborne(v) && n++ < 30 * 30) run(fly(v.yaw, { moveZ: -1, stick: 0.5 }), 1);
    run(fly(v.yaw, { moveZ: -1, stick: 0.2 }), 30 * 8);
    run(fly(v.yaw, { moveZ: -1 }), 30 * 50);
    const speed = Math.hypot(v.speed, v.lateral, v.vy ?? 0);
    expect(speed).toBeGreaterThan(t.maxSpeed * 0.7);
    expect(speed).toBeLessThan(t.maxSpeed + 2);
  });
});
