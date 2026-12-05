import { beforeAll, describe, expect, it } from 'vitest';
import { TICK_DT } from '../constants';
import { initPhysics, PhysicsWorld } from '../physics';
import { Simulation } from '../sim';
import { isSwimming } from '../swim';
import { isleField, ISLE_FIELD_STEP } from '../viaduct-physics';
import { WATER_LEVEL } from '../water';
import { CITY } from './city';
import { islaStatics } from './isla-city';
import { inland, ISLA_COAST_CLEAR, overlaps, roadBand } from './isla-districts';
import { ISLA_LARGA, ISLA_ROADS } from './isla-larga';
import { ISLA_AIRPORT_ROAD_CLEAR } from './isla-sports';
import { dryAt } from './dry';
import {
  islaSewerDryAt, islaSewerFloor, ISLA_SEWER_BOUNDS, SEWER_BAND, SEWER_CEILING, SEWER_CUT, SEWER_FLOOR, SEWER_INSIDE, SEWER_RISE, SEWER_RUNS, SEWER_BOLLARDS, SEWER_STEPS, SEWER_TREAD, sewerParts, sewerSection, sinkSewer,
} from './isla-sewer';

beforeAll(() => initPhysics());

const MID_Z = (SEWER_CUT.north + SEWER_CUT.south) / 2;
const SOUTH = SEWER_RUNS[1]!;

describe("Isla Larga's storm drain", () => {
  it('lies inland, clear of every Isla building and of the airport road', () => {
    for (const a of SEWER_INSIDE) {
      const [w, e, n, so] = [a.west - SEWER_BAND, a.east + SEWER_BAND, a.north - SEWER_BAND, a.south + SEWER_BAND];
      for (const [x, z] of [[w, n], [e, n], [w, so], [e, so]] as const) expect(inland(x, z)).toBeGreaterThan(ISLA_COAST_CLEAR);
      const band = { west: w, east: e, north: n, south: so };
      for (const s of islaStatics()) expect(overlaps(band, { west: s.x - s.hx, east: s.x + s.hx, north: s.z - s.hz, south: s.z + s.hz })).toBe(false);
    }
    expect(overlaps(ISLA_SEWER_BOUNDS, { ...ISLA_AIRPORT_ROAD_CLEAR, north: -1e4, south: 1e4 })).toBe(false);
  });

  it('opens its mouth off the streets: only the covered runs go under a road', () => {
    const cut = { west: SEWER_CUT.west - SEWER_BAND, east: SEWER_CUT.east, north: SEWER_CUT.north - SEWER_BAND, south: SEWER_CUT.south + SEWER_BAND };
    for (const r of ISLA_ROADS) expect(overlaps(cut, roadBand(r))).toBe(false);
  });

  it('is open in its cut, covered along its runs, and dry inside but nowhere near it', () => {
    expect(sewerSection(SEWER_CUT.west + 1, MID_Z)).toBe('cut');
    expect(sewerSection(SEWER_RUNS[0]!.west + 2, MID_Z)).toBe('covered');
    expect(sewerSection((SOUTH.west + SOUTH.east) / 2, 40)).toBe('covered');
    expect(sewerSection(SEWER_CUT.west - 2, MID_Z)).toBeUndefined();
    expect(islaSewerDryAt((SOUTH.west + SOUTH.east) / 2, SEWER_FLOOR + 1, 40)).toBe(true);
    expect(dryAt((SOUTH.west + SOUTH.east) / 2, SEWER_FLOOR + 1, 40)).toBe(true);
    expect(islaSewerDryAt(SOUTH.east + 10, SEWER_FLOOR + 1, 40)).toBe(false);
    expect(islaSewerDryAt(ISLA_LARGA.west - 30, WATER_LEVEL - 2, MID_Z)).toBe(false);
    // Under the roof the floor is the drain's; on the roof it's the street's.
    expect(islaSewerFloor(SOUTH.west + 1, 40, SEWER_FLOOR)).toBe(SEWER_FLOOR);
    expect(islaSewerFloor(SOUTH.west + 1, 40, 0)).toBeUndefined();
  });

  it('steps down its stair evenly, each step within a walker\'s autostep', () => {
    const steps = sewerParts().filter((p) => p.kind === 'step');
    expect(steps).toHaveLength(SEWER_STEPS);
    expect(SEWER_RISE).toBeLessThan(0.3);
    steps.forEach((s, i) => expect(s.y + s.hy).toBeCloseTo(-(i + 1) * SEWER_RISE, 5));
    // The stair ends inside the cut, with room to land before the portal.
    expect(SEWER_CUT.west + SEWER_STEPS * SEWER_TREAD).toBeLessThan(SEWER_CUT.east - 3);
    // Head height under the roof.
    expect(SEWER_CEILING - SEWER_FLOOR).toBeGreaterThan(2.5);
  });

  it('sinks the ground under the drain and leaves it alone past its band', () => {
    const f = isleField(ISLA_LARGA);
    const [x0, z0] = [f.cx - f.sizeX / 2, f.cz - f.sizeZ / 2];
    const sunk = sinkSewer(f.heights, f.cols, x0, z0, ISLE_FIELD_STEP);
    expect(sunk).not.toBe(f.heights);
    const at = (h: Float32Array, x: number, z: number): number => h[Math.round((x - x0) / ISLE_FIELD_STEP) * f.cols + Math.round((z - z0) / ISLE_FIELD_STEP)]!;
    for (const a of SEWER_INSIDE) expect(at(sunk, (a.west + a.east) / 2, (a.north + a.south) / 2)).toBeLessThan(SEWER_FLOOR);
    let changed = 0;
    for (let i = 0; i < sunk.length; i++) {
      if (sunk[i] === f.heights[i]) continue;
      changed++;
      const [x, z] = [x0 + Math.floor(i / f.cols) * ISLE_FIELD_STEP, z0 + (i % f.cols) * ISLE_FIELD_STEP];
      expect(SEWER_INSIDE.some((a) => x >= a.west - SEWER_BAND && x <= a.east + SEWER_BAND && z >= a.north - SEWER_BAND && z <= a.south + SEWER_BAND)).toBe(true);
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('keeps the street over its roof at street level, for walkers and cars', () => {
    const physics = new PhysicsWorld(CITY);
    const x = (SOUTH.west + SOUTH.east) / 2;
    physics.addCharacter(1, x, 3, 40);
    expect(3 - physics.groundBelow(1, 10)!).toBeCloseTo(0, 1);
    expect(physics.carGround(x, 40, 1).y).toBe(0);
    expect(physics.dryAt(x, SEWER_FLOOR + 1, 40)).toBe(true);
    physics.dispose();
  });

  it('lets a walker go down the stair, along the sewer and round the corner to its dead end, dry all the way', () => {
    const s = new Simulation(CITY);
    // Walking east (yaw -π/2) from the grass at the top of the stair, between two bollards.
    s.setPlayer(1, { x: SEWER_CUT.west - 1.5, y: 0, z: (SEWER_BOLLARDS[0]! + SEWER_BOLLARDS[1]!) / 2, vx: 0, vz: 0, yaw: -Math.PI / 2, vehicle: 0 });
    let seq = 0;
    const walk = (yaw: number, ticks: number): void => {
      for (let i = 0; i < ticks; i++) s.applyInput(1, { seq: ++seq, moveX: 0, moveZ: -1, yaw, buttons: 0 }, TICK_DT);
    };
    walk(-Math.PI / 2, 30 * 6);
    let p = s.players.get(1)!;
    expect(p.y).toBeCloseTo(SEWER_FLOOR, 1);
    expect(isSwimming(p)).toBe(false);
    // The far wall of the east run stops them under the shore avenue.
    expect(p.x).toBeLessThan(SOUTH.east);
    expect(p.x).toBeGreaterThan(SOUTH.west);
    // South down the run under the avenue to the end wall.
    walk(Math.PI, 30 * 12);
    p = s.players.get(1)!;
    expect(p.z).toBeGreaterThan(SOUTH.south - 2);
    expect(p.z).toBeLessThan(SOUTH.south);
    expect(p.y).toBeCloseTo(SEWER_FLOOR, 1);
    expect(isSwimming(p)).toBe(false);
    s.dispose();
  });
});
