import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from './physics';
import { Simulation } from './sim';
import { TICK_DT } from './constants';
import { MoveMode } from './movement';
import type { InputCommand } from './input';
import { CITY_WITH_BASE } from './index';
import { CITY } from './world/city';
import { LedgeKind, ladderTicks } from './ledge';
import { buildingLadders } from './world/building-ladders';
import { AIRLINE_HANGAR, AIRPORT_HANGARS, hangarRoofStep } from './world/airport-hangars';
import { decode, encode, MessageType, type PlayerSnapshot } from './net/codec';
import { Predictor } from './prediction';

beforeAll(() => initPhysics());

const WEST = Math.PI / 2;
const EAST = -Math.PI / 2;

describe('building ladders', () => {
  const ladders = buildingLadders(CITY_WITH_BASE.lands);

  it('stand one on the east wall of each hangar, from the ground to the roof', () => {
    expect(buildingLadders(CITY.lands.filter((l) => l.name !== 'Airport island'))).toEqual([]);
    expect(ladders.length).toBe(AIRPORT_HANGARS.length);
    for (const [i, l] of ladders.entries()) {
      expect(l.x).toBe(AIRPORT_HANGARS[i]!.x + AIRLINE_HANGAR.width / 2);
      expect(l.z).toBeGreaterThan(AIRLINE_HANGAR.north);
      expect(l.z).toBeLessThan(AIRLINE_HANGAR.south);
      expect(l.top).toBe(hangarRoofStep(0));
      expect(l.top).toBeGreaterThan(AIRLINE_HANGAR.eave + AIRLINE_HANGAR.roof);
    }
  });

  it('climbs up when walked into, onto the roof, and back down when walked off at the top', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    const l = ladders[1]!;
    sim.setPlayer(1, { x: l.x + 1.2, y: 0, z: l.z, vx: 0, vz: 0, yaw: WEST, vehicle: 0 });
    let seq = 0;
    const run = (input: Omit<InputCommand, 'seq'>, ticks = 1) => {
      for (let i = 0; i < ticks; i++) sim.applyInput(1, { seq: ++seq, ...input }, TICK_DT);
      return sim.players.get(1)!;
    };
    // Walk west into the ladder: it grabs.
    let p = run({ moveX: 0, moveZ: -1, yaw: WEST, buttons: 0 }, 1);
    for (let i = 0; i < 30 && p.mode !== MoveMode.Ledge; i++) p = run({ moveX: 0, moveZ: -1, yaw: WEST, buttons: 0 });
    expect(p.mode).toBe(MoveMode.Ledge);
    expect(p.side).toBe(LedgeKind.Ladder);
    const ticks = ladderTicks(p.ledge!);
    // Halfway up it is on the ladder, out from the wall, part way up.
    p = run({ moveX: 0, moveZ: 0, yaw: WEST, buttons: 0 }, Math.round(ticks / 2));
    expect(p.x).toBeGreaterThan(l.x);
    expect(p.y).toBeGreaterThan(2);
    expect(p.y).toBeLessThan(l.top - 2);
    p = run({ moveX: 0, moveZ: 0, yaw: WEST, buttons: 0 }, ticks);
    expect(p.mode ?? 0).toBe(0);
    expect(p.y).toBeCloseTo(l.top, 1);
    expect(p.x).toBeLessThan(l.x);
    // It stands on the roof.
    p = run({ moveX: 0, moveZ: 0, yaw: WEST, buttons: 0 }, 10);
    expect(p.y).toBeCloseTo(l.top, 1);
    // Turn round and walk east, out over the edge: down the ladder to its foot.
    for (let i = 0; i < 30 && p.mode !== MoveMode.Ledge; i++) p = run({ moveX: 0, moveZ: -1, yaw: EAST, buttons: 0 });
    expect(p.mode).toBe(MoveMode.Ledge);
    expect(p.ledge!.reach).toBeLessThan(0);
    p = run({ moveX: 0, moveZ: 0, yaw: EAST, buttons: 0 }, ladderTicks(p.ledge!) + 2);
    expect(p.mode ?? 0).toBe(0);
    expect(p.y).toBeCloseTo(l.foot, 1);
    expect(p.x).toBeGreaterThan(l.x);
    expect(Math.abs(p.z - l.z)).toBeLessThan(0.5);
  });

  it('brushing past a ladder along the wall does not grab it', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    const l = ladders[0]!;
    sim.setPlayer(1, { x: l.x + 0.6, y: 0, z: l.z - 3, vx: 0, vz: 0, yaw: Math.PI, vehicle: 0 });
    let p = sim.players.get(1)!;
    for (let i = 0; i < 60; i++) {
      sim.applyInput(1, { seq: i + 1, moveX: 0, moveZ: -1, yaw: Math.PI, buttons: 0 }, TICK_DT);
      p = sim.players.get(1)!;
      expect(p.mode ?? 0).toBe(0);
    }
    expect(p.z).toBeGreaterThan(l.z + 1);
  });

  it('prediction replays a climb from a snapshot taken partway (over the wire), as the server runs it', () => {
    const l = ladders[2]!;
    const start = { x: l.x + 0.9, y: 0, z: l.z, vx: 0, vz: 0, yaw: WEST, vehicle: 0 };
    const server = new Simulation(CITY_WITH_BASE);
    server.setPlayer(1, { ...start });
    const predictor = new Predictor(new Simulation(CITY_WITH_BASE), 1);
    predictor.reconcile({ ...server.players.get(1)! }, [], 0);
    let mid: { state: PlayerSnapshot; seq: number } | null = null;
    for (let seq = 1; seq <= 200; seq++) {
      const cmd = { seq, moveX: 0, moveZ: seq < 6 ? -1 : 0, yaw: WEST, buttons: 0 };
      predictor.apply(cmd);
      server.applyInput(1, cmd, TICK_DT);
      if (seq === 90) {
        const s = server.players.get(1)!;
        const snap: PlayerSnapshot = { id: 1, x: s.x, y: s.y, z: s.z, vx: s.vx, vz: s.vz, yaw: s.yaw, vehicle: 0, health: 100, weapon: 0, ammo: 0, reloading: false, down: false, mode: s.mode!, move: s.move!, side: s.side!, ledge: s.ledge! };
        const out = decode(encode({ type: MessageType.Snapshot, tick: 5, ack: 0, players: [snap], vehicles: [], chunks: [], shots: [], blasts: [], peds: [] }));
        if (out.type !== MessageType.Snapshot) throw new Error('not a snapshot');
        mid = { state: out.players[0]!, seq };
      }
    }
    const m = mid!.state;
    expect(m).toMatchObject({ mode: MoveMode.Ledge, side: LedgeKind.Ladder });
    predictor.reconcile({ x: m.x, y: m.y, z: m.z, vx: m.vx, vz: m.vz, yaw: m.yaw, vehicle: 0, mode: m.mode!, move: m.move!, side: m.side!, ledge: m.ledge! }, [], mid!.seq);
    const s = server.players.get(1)!;
    const c = predictor.state!;
    expect(c.mode ?? 0).toBe(s.mode ?? 0);
    expect(c.x).toBeCloseTo(s.x, 3);
    expect(c.y).toBeCloseTo(s.y, 3);
    expect(c.z).toBeCloseTo(s.z, 3);
  });
});
