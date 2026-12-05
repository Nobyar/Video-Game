import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { Simulation, type SimPlayer as PlayerState } from '../sim';
import { TICK_DT } from '../constants';
import { MoveMode } from '../movement';
import { SWIM_DRAFT } from '../swim';
import { carGround, polygonDistance, poolAt, poolFloorAt, poolSurfaceAt, type BlockLayout } from '../index';
import { basinGround, basinReach, insideLand } from './block';
import { CITY } from './city';
import { CITY_WITH_BASE } from './military';
import { FORT_ISLAND, FORT_ISLAND_OUTLINE, FORT_ROAD_END, FORT_ROAD_Z } from './fort-island';
import { CAUSEWAY_WIDTH, FORT_APOTHEM, FORT_CENTRE, FORT_GATE, FORT_GATE_SIDE, FORT_HALF_SIDE, FORT_HEIGHT, FORT_MOAT, FORT_PARAPET, FORT_WALKWAY, FORT_SIDES, FORT_WALL, fortPoint, fortPolygon, fortSide, fortStatics, MOAT_SURFACE } from './fort-boomer';
import { CUL_DE_SAC_RADIUS } from './block';

beforeAll(() => initPhysics());

const C = FORT_CENTRE;
const island = (): BlockLayout => ({
  bounds: { west: FORT_ISLAND.west, east: FORT_ISLAND.east, north: FORT_ISLAND.north, south: FORT_ISLAND.south },
  lands: [FORT_ISLAND],
  roads: [],
  sidewalk: 3,
  buildings: [],
  spawn: { x: C.x, z: C.z, yaw: 0 },
  vehicles: [],
  lamps: [],
});

describe('Fort Boomer', () => {
  it('is a regular pentagon, a point to the north and a side (with the gate) facing south', () => {
    const corners = fortPolygon(FORT_APOTHEM);
    expect(corners).toHaveLength(5);
    const sides = corners.map(([x, z], i) => Math.hypot(corners[(i + 1) % 5]![0] - x, corners[(i + 1) % 5]![1] - z));
    for (const s of sides) expect(s).toBeCloseTo(2 * FORT_HALF_SIDE, 6);
    expect(Math.min(...corners.map((p) => p[1]))).toBeCloseTo(C.z - FORT_APOTHEM / Math.cos(Math.PI / 5), 6);
    const gate = fortPoint(FORT_GATE_SIDE, 0, FORT_APOTHEM);
    expect(gate.x).toBeCloseTo(C.x, 6);
    expect(gate.z).toBeCloseTo(C.z + FORT_APOTHEM, 6);
  });

  it('stands with its moat inside the island, clear of the beach and the road', () => {
    for (const [x, z] of fortPolygon(FORT_MOAT.outer)) expect(-polygonDistance(FORT_ISLAND_OUTLINE, x, z), `${x},${z}`).toBeGreaterThan(3);
    // The turning circle's pavement stops short of the moat's edge.
    const circle = { x: FORT_ROAD_END - CUL_DE_SAC_RADIUS, z: FORT_ROAD_Z };
    expect(circle.z - CUL_DE_SAC_RADIUS - CITY.sidewalk - (C.z + FORT_MOAT.outer)).toBeGreaterThan(2);
    // The causeway runs from the circle to the gate, as wide as the arch and more.
    expect(CAUSEWAY_WIDTH).toBeGreaterThan(FORT_GATE.width);
    expect(Math.abs(circle.x - C.x)).toBeLessThan(CUL_DE_SAC_RADIUS - CAUSEWAY_WIDTH / 2);
  });

  it('closes every side with a wall, and opens only the gate', () => {
    const physics = new PhysicsWorld(island());
    const walls = fortStatics();
    // A body and a parapet a side, and the gate's side in three.
    expect(walls).toHaveLength(2 * FORT_SIDES + 2);
    expect(walls.filter((b) => Math.abs(b.y + b.hy - FORT_HEIGHT) < 1e-6 && Math.abs(b.hz - FORT_PARAPET / 2) < 1e-6)).toHaveLength(FORT_SIDES);
    expect(walls.filter((b) => Math.abs(b.y + b.hy - FORT_WALKWAY) < 1e-6 && Math.abs(b.hz - FORT_WALL / 2) < 1e-6)).toHaveLength(FORT_SIDES + 2);
    // Walking out from the parade ground, each way round: stopped at every wall but the gate's arch.
    let id = 1;
    for (let k = 0; k < FORT_SIDES; k++) {
      for (const along of [-FORT_HALF_SIDE * 0.6, 0, FORT_HALF_SIDE * 0.6]) {
        const from = fortPoint(k, along * 0.5, 6);
        const to = fortPoint(k, along, FORT_APOTHEM + 2);
        physics.addCharacter(id, from.x, 0, from.z);
        let end = { x: from.x, z: from.z };
        for (let i = 0; i < 160; i++) {
          const [dx, dz] = [to.x - end.x, to.z - end.z];
          const d = Math.hypot(dx, dz);
          if (d < 0.1) break;
          end = physics.moveCharacter(id, (dx / d) * Math.min(d, 0.25), (dz / d) * Math.min(d, 0.25));
        }
        const out = basinReach({ ...FORT_MOAT }, end.x, end.z);
        const through = k === FORT_GATE_SIDE && along === 0;
        expect(out > FORT_APOTHEM, `side ${k} at ${along.toFixed(1)}`).toBe(through);
        physics.removeCharacter(id++);
      }
    }
  });

  it('rings the walls with a moat cut into the ground, in carGround and the collider alike, with the causeway dry', () => {
    const physics = new PhysicsWorld(island());
    const mid = (FORT_MOAT.inner + FORT_MOAT.outer) / 2;
    let id = 100;
    for (let k = 0; k < FORT_SIDES; k++) {
      for (const out of [FORT_MOAT.inner - 1, FORT_MOAT.inner + 1, mid, FORT_MOAT.outer - 1.5, FORT_MOAT.outer + 1]) {
        const p = fortPoint(k, FORT_HALF_SIDE * 0.4, out);
        const want = basinGround(FORT_MOAT, p.x, p.z) ?? 0;
        expect(carGround(CITY.lands, p.x, p.z).y).toBeCloseTo(want, 6);
        expect(physics.floorAt(p.x, p.z)).toBeCloseTo(want, 6);
        physics.addCharacter(id, p.x, 4, p.z);
        const drop = physics.groundBelow(id, 30)!;
        expect(Math.abs(4 - drop - want), `${k} ${out}`).toBeLessThan(0.25);
        physics.removeCharacter(id++);
      }
      // The floor is under water, deep enough to swim.
      const p = fortPoint(k, FORT_HALF_SIDE * 0.4, mid);
      expect(basinGround(FORT_MOAT, p.x, p.z)).toBe(FORT_MOAT.floor);
      expect(poolSurfaceAt(p.x, p.z)).toBe(MOAT_SURFACE);
      expect(MOAT_SURFACE - poolFloorAt(p.x, p.z)).toBeGreaterThan(1.8);
    }
    // The causeway: street level the whole way over, and no water on it.
    for (let z = C.z + FORT_MOAT.inner; z <= C.z + FORT_MOAT.outer; z += 0.5) {
      for (const x of [C.x - CAUSEWAY_WIDTH / 2 + 0.2, C.x, C.x + CAUSEWAY_WIDTH / 2 - 0.2]) {
        expect(carGround(CITY.lands, x, z).y).toBe(0);
        expect(poolAt(x, z)).toBeUndefined();
      }
    }
    // The banks' tops are dry, the parade ground too.
    expect(poolAt(C.x, C.z)).toBeUndefined();
    const lip = fortPoint(0, 0, FORT_MOAT.inner + 0.5);
    expect(poolAt(lip.x, lip.z)).toBeUndefined();
  });

  it('wades in off the outer bank and swims, then swims back and walks out up it', () => {
    const sim = new Simulation(CITY);
    // On the grass outside the moat's east side (side 1), facing in toward the fort.
    const a = fortSide(1);
    const start = fortPoint(1, 0, FORT_MOAT.outer + 2);
    const inward = Math.atan2(Math.sin(a), -Math.cos(a)); // yaw facing -normal: atan2(-dx, -dz) of (-sin a, cos a)
    sim.setPlayer(1, { x: start.x, y: 0, z: start.z, vx: 0, vz: 0, yaw: inward, vehicle: 0 });
    let seq = 0;
    const run = (yaw: number, ticks: number, until: (p: PlayerState) => boolean): PlayerState => {
      let p = sim.players.get(1)!;
      for (let i = 0; i < ticks && !until(p); i++) {
        sim.applyInput(1, { seq: ++seq, moveX: 0, moveZ: -1, yaw, buttons: 0 }, TICK_DT);
        p = sim.players.get(1)!;
      }
      return p;
    };
    let me = run(inward, 30 * 10, (p) => p.mode === MoveMode.Swim);
    expect(me.mode).toBe(MoveMode.Swim);
    expect(basinGround(FORT_MOAT, me.x, me.z)).toBeDefined();
    expect(me.y).toBeCloseTo(MOAT_SURFACE - SWIM_DRAFT, 2);
    // On across to the inner bank: standing, and up onto the berm under the wall.
    me = run(inward, 30 * 15, (p) => p.mode !== MoveMode.Swim);
    expect(me.mode).not.toBe(MoveMode.Swim);
    me = run(inward, 30 * 3, () => false);
    expect(basinReach(FORT_MOAT, me.x, me.z)).toBeLessThan(FORT_MOAT.inner);
    expect(me.y).toBeGreaterThan(-0.05);
    sim.dispose();
  });

  it('is in every room, inside the island', () => {
    expect(CITY_WITH_BASE.lands.find((l) => l.basin === FORT_MOAT)).toBe(FORT_ISLAND);
    expect(insideLand(FORT_ISLAND, C.x, C.z)).toBe(true);
  });
});
