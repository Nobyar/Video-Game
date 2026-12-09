import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { Simulation } from '../sim';
import { TICK_DT } from '../constants';
import { MoveMode } from '../movement';
import type { InputCommand } from '../input';
import { poolSurfaceAt } from '../pools';
import { ISLE_FIELD_STEP, isleField } from '../viaduct-physics';
import { carGround } from '../water';
import { canalGround, insideLand, polygonDistance } from './block';
import { CANAL_GRID, CAYO_PILAR, PILAR_CANALS } from './cayo-pilar';
import { CITY } from './city';
import { SIDEWALK } from './mainland';
import { PILAR_BUILDINGS } from './pilar-buildings';
import { footbridgeBounds, PILAR_CANAL_DISTRICT, PILAR_FOOTBRIDGES, PILAR_SEAWALLS, pilarCanalStatics } from './pilar-canals';

beforeAll(() => initPhysics());

describe("Cayo Pilar's canals", () => {
  it("lie on the island's heightfield grid, so the bank never dips and the floor is all inside the water", () => {
    const f = isleField(CAYO_PILAR);
    expect(CANAL_GRID.step).toBe(ISLE_FIELD_STEP);
    expect(f.cx - f.sizeX / 2).toBeCloseTo(CANAL_GRID.x0, 6);
    expect(f.cz - f.sizeZ / 2).toBeCloseTo(CANAL_GRID.z0, 6);
    const at = (x: number, z: number): number => {
      const i = Math.round((x - CANAL_GRID.x0) / CANAL_GRID.step);
      const j = Math.round((z - CANAL_GRID.z0) / CANAL_GRID.step);
      expect(Math.abs(CANAL_GRID.x0 + i * CANAL_GRID.step - x)).toBeLessThan(1e-6);
      expect(Math.abs(CANAL_GRID.z0 + j * CANAL_GRID.step - z)).toBeLessThan(1e-6);
      return f.heights[i * f.cols + j]!;
    };
    for (const r of PILAR_CANALS.rects) {
      // The edges are bank, a step inside is the floor (the middle of each canal's run, clear of slipways).
      const [mx, mz] = [(r.west + r.east) / 2, (r.north + r.south) / 2];
      const gx = CANAL_GRID.x0 + CANAL_GRID.step * Math.round((mx - CANAL_GRID.x0) / CANAL_GRID.step);
      const gz = CANAL_GRID.z0 + CANAL_GRID.step * Math.round((mz - CANAL_GRID.z0) / CANAL_GRID.step);
      if (r.east - r.west > r.south - r.north) {
        expect(at(gx, r.north)).toBe(0);
        expect(at(gx, r.south)).toBe(0);
        expect(at(gx, r.north + CANAL_GRID.step)).toBeCloseTo(PILAR_CANALS.floor, 5);
      } else {
        expect(at(r.west, gz)).toBe(0);
        expect(at(r.east, gz)).toBe(0);
        expect(at(r.west + CANAL_GRID.step, gz)).toBeCloseTo(PILAR_CANALS.floor, 5);
      }
    }
  });

  it('are cut well inside the coast and clear of every street, and no town building stands in their quarter', () => {
    for (const r of PILAR_CANALS.rects) {
      for (const [x, z] of [[r.west, r.north], [r.east, r.north], [r.west, r.south], [r.east, r.south]] as const) {
        expect(insideLand(CAYO_PILAR, x, z)).toBe(true);
        expect(polygonDistance(CAYO_PILAR.outline!, x, z)).toBeLessThan(-8);
      }
      for (const road of CITY.roads) {
        const h = road.width / 2 + SIDEWALK;
        const c = road.axis === 'ew' ? { x0: road.from, x1: road.to, z0: road.at - h, z1: road.at + h } : { x0: road.at - h, x1: road.at + h, z0: road.from, z1: road.to };
        expect(r.west < c.x1 && r.east > c.x0 && r.north < c.z1 && r.south > c.z0).toBe(false);
      }
    }
    const D = PILAR_CANAL_DISTRICT;
    for (const b of PILAR_BUILDINGS) expect(b.x + b.w / 2 > D.west && b.x - b.w / 2 < D.east && b.z + b.d / 2 > D.north && b.z - b.d / 2 < D.south, b.id).toBe(false);
  });

  it('are water you fall into and swim in: the pool surface over them, the floor under, a car goes down to the floor', () => {
    const r = PILAR_CANALS.rects[0]!;
    const [x, z] = [(r.west + r.east) / 2, (r.north + r.south) / 2];
    expect(poolSurfaceAt(x, z)).toBe(PILAR_CANALS.surface);
    expect(carGround(CITY.lands, x, z).y).toBe(PILAR_CANALS.floor);
    expect(new PhysicsWorld(CITY).floorAt(x, z)).toBe(PILAR_CANALS.floor);
    // On the bank beside it: dry ground at street level.
    expect(poolSurfaceAt(x, r.north - 1)).toBeUndefined();
    expect(carGround(CITY.lands, x, r.north - 1).y).toBe(0);
  });

  it('rise at the slipways to the bank, so a swimmer can walk out at each end of the main and south canals', () => {
    for (const r of PILAR_CANALS.rects.filter((q) => q.ramps)) {
      const z = (r.north + r.south) / 2;
      expect(canalGround(PILAR_CANALS, r.west + 0.5, z)!).toBeGreaterThan(-0.3);
      expect(canalGround(PILAR_CANALS, r.east - 0.5, z)!).toBeGreaterThan(-0.3);
      expect(canalGround(PILAR_CANALS, (r.west + r.east) / 2, z)).toBe(PILAR_CANALS.floor);
    }
  });

  it('are walled along every edge but the junctions and slipways, and crossed by footbridges with dry landings', () => {
    const length = PILAR_SEAWALLS.reduce((n, w) => n + w.to - w.from, 0);
    expect(length).toBeGreaterThan(300);
    // No wall runs across open water: a point just off each wall's middle, on its land side, is dry.
    for (const w of PILAR_SEAWALLS) {
      const m = (w.from + w.to) / 2;
      const [x, z] = w.axis === 'ew' ? [m, w.at - w.water * 0.5] : [w.at - w.water * 0.5, m];
      expect(canalGround(PILAR_CANALS, x, z), `${w.axis} ${w.at} ${m}`).toBeUndefined();
    }
    expect(PILAR_FOOTBRIDGES.length).toBe(6);
    for (const b of PILAR_FOOTBRIDGES) {
      const r = footbridgeBounds(b);
      const ends = b.axis === 'ns' ? [[b.x, r.north + 0.3], [b.x, r.south - 0.3]] : [[r.west + 0.3, b.z], [r.east - 0.3, b.z]];
      for (const [x, z] of ends) expect(canalGround(PILAR_CANALS, x!, z!)).toBeUndefined();
      expect(canalGround(PILAR_CANALS, b.x, b.z)).toBe(PILAR_CANALS.floor);
    }
    expect(pilarCanalStatics().length).toBe(PILAR_SEAWALLS.length + PILAR_FOOTBRIDGES.length * 3);
  });

  it('takes a walker who steps off the bank into the water, and lets them swim to a slipway and walk out', () => {
    const sim = new Simulation(CITY);
    const r = PILAR_CANALS.rects[0]!;
    const x = (r.west + r.east) / 2 - 20;
    sim.setPlayer(1, { x, y: 0, z: r.north - 2, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
    let seq = 0;
    const run = (input: Omit<InputCommand, 'seq'>, ticks: number) => {
      for (let i = 0; i < ticks; i++) sim.applyInput(1, { seq: ++seq, ...input }, TICK_DT);
      return sim.players.get(1)!;
    };
    // South, off the bank and into the canal.
    let p = run({ moveX: 0, moveZ: 1, yaw: 0, buttons: 0 }, 60);
    expect(p.mode).toBe(MoveMode.Swim);
    expect(p.y).toBeLessThan(0);
    expect(p.z).toBeGreaterThan(r.north);
    expect(p.z).toBeLessThan(r.south);
    // West along the canal to its slipway, and up it onto the bank.
    // Swim west until they're up the slipway and a few metres onto the bank.
    for (let k = 0; k < 30 * 40 && p.x > r.west - 3; k++) p = run({ moveX: -1, moveZ: 0, yaw: 0, buttons: 0 }, 1);
    expect(p.mode ?? 0).not.toBe(MoveMode.Swim);
    expect(p.x).toBeLessThan(r.west + 1);
    expect(p.y).toBeGreaterThan(-0.3);
    sim.dispose();
  });
});
