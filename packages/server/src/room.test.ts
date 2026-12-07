import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { beforeAll, describe, expect, it } from 'vitest';
import { Buttons, controllerWorkload, initPhysics, Simulation, MAINLAND, TICK_DT, type InputCommand } from '@game/shared';
import { relativeCost } from './cpu-calibration';
import { Room } from './room';
import { warmUp } from './warmup';

beforeAll(() => initPhysics());

const input = (seq: number, buttons = 0): InputCommand => ({ seq, moveX: 0, moveZ: -1, yaw: 0, buttons });

describe('Room', () => {
  it('applies one input per tick and acknowledges it', () => {
    const room = new Room();
    const p = room.addPlayer();
    room.receiveInputs(p.id, [input(1), input(2)]);
    room.step();
    expect(p.ack).toBe(1);
    room.step();
    expect(p.ack).toBe(2);
  });

  it('ignores duplicate inputs from redundant sends', () => {
    const room = new Room();
    const p = room.addPlayer();
    room.receiveInputs(p.id, [input(1), input(2)]);
    room.receiveInputs(p.id, [input(1), input(2)]);
    expect(p.queue.map((i) => i.seq)).toEqual([1, 2]);
    room.step();
    room.receiveInputs(p.id, [input(1), input(2), input(3)]);
    expect(p.queue.map((i) => i.seq)).toEqual([2, 3]);
  });

  it('catches up on a backlog instead of dropping it (regression for old #470)', () => {
    const room = new Room();
    const p = room.addPlayer();
    const start = { ...room.state(p.id)! };
    const inputs = Array.from({ length: 20 }, (_, i) => input(i + 1));
    room.receiveInputs(p.id, inputs);
    let ticks = 0;
    while (p.queue.length) {
      room.step();
      ticks++;
    }
    expect(p.ack).toBe(20);
    expect(ticks).toBeLessThan(20);
    // Every input was applied once, in order: the result equals a fresh simulation of the same inputs.
    const check = new Simulation(MAINLAND);
    check.spawnVehicles();
    check.setPlayer(1, start);
    for (const i of inputs) check.applyInput(1, i, TICK_DT);
    expect(room.state(p.id)).toEqual(check.players.get(1));
  });

  it('does not move a player whose input is late', () => {
    const room = new Room();
    const p = room.addPlayer();
    const before = { ...room.state(p.id)! };
    room.step();
    room.step();
    expect(room.state(p.id)).toEqual(before);
  });

  it('spawns players apart and removes them', () => {
    const room = new Room();
    const a = room.addPlayer();
    const b = room.addPlayer();
    const sa = room.state(a.id)!;
    const sb = room.state(b.id)!;
    expect(Math.hypot(sa.x - sb.x, sa.z - sb.z)).toBeGreaterThan(1);
    room.removePlayer(a.id);
    expect(room.snapshotPlayers().map((s) => s.id)).toEqual([b.id]);
  });

  it('caps a runaway queue', () => {
    const room = new Room();
    const p = room.addPlayer();
    room.receiveInputs(p.id, Array.from({ length: 500 }, (_, i) => input(i + 1)));
    expect(p.queue.length).toBeLessThanOrEqual(90);
    expect(p.queue.at(-1)?.seq).toBe(500);
  });

  it('lets a player get into the parked car and frees it when they leave the room', () => {
    const room = new Room();
    const p = room.addPlayer();
    const car = room.sim.vehicles.get(1)!;
    const s = room.state(p.id)!;
    // Stand next to the car and press use.
    room.sim.setPlayer(p.id, { ...s, x: car.x - 2, z: car.z });
    room.receiveInputs(p.id, [input(1, Buttons.Use)]);
    room.step();
    expect(room.state(p.id)!.vehicle).toBe(car.id);
    expect(car.driver).toBe(p.id);
    room.removePlayer(p.id);
    expect(car.driver).toBe(0);
  });

  it('burns the driven car\'s fuel on the server and sends the tank in the snapshot', () => {
    const room = new Room();
    const p = room.addPlayer();
    const car = room.sim.vehicles.get(1)!;
    room.sim.setPlayer(p.id, { ...room.state(p.id)!, x: car.x - 2, z: car.z });
    room.receiveInputs(p.id, [input(1, Buttons.Use)]);
    room.step();
    expect(room.snapshotVehicles().find((v) => v.id === 1)!.fuel).toBeGreaterThan(99.99);
    room.receiveInputs(p.id, Array.from({ length: 150 }, (_, i) => input(i + 2)));
    // Until all 150 are applied (a backlog goes MAX_INPUTS_PER_TICK a tick); after that the driver has gone quiet.
    for (let i = 0; i < 150 && p.queue.length; i++) room.step();
    const fuel = room.snapshotVehicles().find((v) => v.id === 1)!.fuel;
    expect(fuel).toBeLessThan(100);
    expect(fuel).toBeGreaterThan(99);
    // Nobody else's car burns.
    expect(room.snapshotVehicles().filter((v) => v.id !== 1).every((v) => v.fuel === 100)).toBe(true);
  });

  it('keeps a mean tick under budget with 16 players walking (0.5 CPU target: < 4 ms)', () => {
    // The server plays a warm-up room before it takes players (main.ts), so players only ever meet a tick V8 has
    // compiled. Measure that tick: cold, the first room in a process cost about a third more (4.0 to 4.4 units against
    // 3.0 to 3.5 warm, 2026-12-05), which put this test on its limit for nothing the game does.
    warmUp((extra) => new Room(undefined, extra));
    const room = new Room();
    const players = Array.from({ length: 16 }, () => room.addPlayer());
    let seq = 0;
    const tick = (t: number) => {
      seq++;
      for (const p of players) room.receiveInputs(p.id, [{ seq, moveX: Math.sin(t / 20), moveZ: -1, yaw: p.id, buttons: 0 }]);
      room.step();
    };
    for (let t = 0; t < 60; t++) tick(t);
    // Timed against a fixed workload run beside it, not the wall clock, so a busy runner (other test files, typecheck
    // and lint on the same cores) slows both sides and doesn't fail the test. The workload is the server perf check's
    // (perf/runner-speed.ts): a Rapier character-controller sweep, the tick's biggest cost. A plain JS workload didn't
    // track the tick across CI runners (the perf check read 1.1 to 2.7 ms on the same code); this one does (0.50 to
    // 0.53 ms of tick per ms of workload on runners 1.65x apart). The budget is the perf check's: 2 ms of tick for
    // 3 ms of the 200-sweep batch, so 6.67 runs of 20 sweeps, which keeps a 2x margin on the 4 ms target at Render's
    // 0.5 CPU. The perf job's server check measures the real tick at production limits.
    const work = controllerWorkload();
    const cost = relativeCost(tick, 30, 10, () => work.run(20));
    work.dispose();
    expect(cost).toBeLessThan(2 / (3 / 10));
  }, 30_000);

  it('dispose frees the physics world, and rooms that come and go leak nothing', () => {
    setFlagsFromString('--expose_gc');
    const gc = runInNewContext('gc') as () => void;
    const options = { traffic: 40, peds: 60, police: true, marine: true };
    const cycle = (): void => {
      const room = new Room(undefined, options);
      const p = room.addPlayer();
      for (let i = 1; i <= 30; i++) {
        room.receiveInputs(p.id, [input(i, Buttons.Sprint)]);
        room.step();
      }
      room.dispose();
      expect(room.players.size).toBe(0);
      // The Rapier world is gone: using it now throws instead of touching freed memory.
      expect(() => room.sim.physics.world.step()).toThrow();
    };
    // Warm up the JIT and the WASM allocator first.
    for (let i = 0; i < 4; i++) cycle();
    gc();
    // Then a window of 12 rooms that isn't measured: on a loaded CI runner V8 was still finishing optimised code for the
    // simulation through the first 12 rooms after the warm-up (the heap grew 11 MB there and the test failed on many
    // branches, while it grew 0.1 MB locally). Compiled code levels off; a leak doesn't, so the next 12 still show one.
    for (let i = 0; i < 12; i++) cycle();
    gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 12; i++) cycle();
    gc();
    // A leaked room holds megabytes (its simulation, NPCs and maps); measured noise is about 0.1 MB.
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(2_000_000);
  }, 60_000);
});
