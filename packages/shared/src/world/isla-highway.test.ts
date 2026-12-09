import { beforeAll, describe, expect, it } from 'vitest';
import { TICK_DT } from '../constants';
import { JUMP_HEIGHT } from '../jump';
import { Buttons, MoveMode } from '../movement';
import { initPhysics } from '../physics';
import { Simulation } from '../sim';
import { createVehicle } from '../vehicle';
import { ViaductIndex, VIADUCT_BARRIER_WIDTH } from '../viaduct';
import { viaductColliders } from '../viaduct-physics';
import { WATER_LEVEL } from '../water';
import { buildLanes, routableLanes } from './lanes';
import { SEAWALL_OPENINGS, shoreEdges } from './block';
import { CITY } from './city';
import { CROSSING_Z, ISLA_ROADS, ISLA_WEST_SHORE } from './isla-larga';
import {
  DIVIDER_HEIGHT, EB_Z, girderDepth, HIGHWAY_DECK, HIGHWAY_DECK_WIDTH, HIGHWAY_EAST, HIGHWAY_LANE_OFFSET, HIGHWAY_PROFILE, HIGHWAY_ROAD,
  HIGHWAY_SIDEWALK, HIGHWAY_WEST, HIGHWAY_WIDTH, PARAPET_END, RAMP_OPENINGS, WB_Z,
} from './isla-highway';

beforeAll(() => initPhysics());

const G = 9.81;
const TOP = 89.4;
const SOUTH = Math.PI;

describe('the Isla Larga highway profile', () => {
  it('crosses a quarter of the old 4,550 m: 1,140 m from the mainland seawall to Isla Larga', () => {
    expect(ISLA_WEST_SHORE - HIGHWAY_WEST).toBeCloseTo(1140, 0);
  });

  it('humps gently, with nothing a car at 200 mph would leave the road over', () => {
    let worstGrade = 0;
    let worstCrest = 0;
    for (let x = HIGHWAY_WEST; x < HIGHWAY_EAST; x += 1) {
      const [a, b, c] = [HIGHWAY_PROFILE(x - 1), HIGHWAY_PROFILE(x), HIGHWAY_PROFILE(x + 1)];
      worstGrade = Math.max(worstGrade, Math.abs(c - a) / 2);
      // A crest (the road falling away) is what lifts a car: well under 1 g at top speed.
      if (a - 2 * b + c < 0) worstCrest = Math.max(worstCrest, -(a - 2 * b + c) * TOP * TOP);
    }
    expect(worstGrade).toBeLessThanOrEqual(0.03);
    expect(worstCrest).toBeLessThan(0.25 * G);
  });

  it('leaves the mainland and lands on Isla Larga at street level, with room for the small boats under its middle', () => {
    expect(HIGHWAY_PROFILE(HIGHWAY_WEST)).toBeCloseTo(0.02, 3);
    expect(HIGHWAY_PROFILE(HIGHWAY_EAST)).toBeCloseTo(0.02, 3);
    const mid = (HIGHWAY_WEST + ISLA_WEST_SHORE) / 2;
    // The deck's collider is the full girder deep everywhere: under the middle 60 m, room for a 2.3 m air draft.
    for (let x = mid - 30; x <= mid + 30; x += 5) expect(HIGHWAY_PROFILE(x) - HIGHWAY_DECK.depth - WATER_LEVEL).toBeGreaterThan(2.5);
    for (let x = HIGHWAY_WEST; x < HIGHWAY_EAST; x += 5) expect(girderDepth(x)).toBeLessThanOrEqual(HIGHWAY_DECK.depth);
  });
});

describe('the highway deck', () => {
  it('is one deck: both carriageways, a sidewalk each side and the parapets, 30.1 m over all, in the world', () => {
    expect(HIGHWAY_WIDTH).toBeCloseTo(24.2, 6);
    expect(HIGHWAY_DECK.width).toBeCloseTo(HIGHWAY_DECK_WIDTH, 6);
    expect(HIGHWAY_DECK_WIDTH).toBeCloseTo(HIGHWAY_WIDTH + 2 * (HIGHWAY_SIDEWALK + VIADUCT_BARRIER_WIDTH), 6);
    expect(CITY.viaducts!.filter((v) => v.id.startsWith('highway'))).toEqual([HIGHWAY_DECK]);
    expect(EB_Z).toBeGreaterThan(WB_Z);
    const boulevard = ISLA_ROADS[0]!;
    expect(boulevard.width).toBeCloseTo(HIGHWAY_WIDTH, 6);
    expect(boulevard.laneOffset).toBeCloseTo(HIGHWAY_LANE_OFFSET, 6);
    expect(CITY.highways).toContain(HIGHWAY_ROAD);
  });

  it('has road under every point across it, median and sidewalks included: no gap to fall through to the water', () => {
    const index = new ViaductIndex(CITY.viaducts!);
    const half = HIGHWAY_DECK_WIDTH / 2 - 0.05;
    for (let x = HIGHWAY_WEST + 1; x < PARAPET_END; x += 7) {
      for (let z = CROSSING_Z - half; z <= CROSSING_Z + half; z += 0.25) {
        const s = index.surfaceAt(x, z, HIGHWAY_PROFILE(x) + 0.5);
        expect(s, `x ${x} z ${z}`).toBeDefined();
        expect(s!.h).toBeCloseTo(HIGHWAY_PROFILE(x), 1);
      }
    }
  });

  it('stands a low median and two sidewalk barriers on it, all solid and lower than a jump', () => {
    expect(DIVIDER_HEIGHT).toBeLessThan(JUMP_HEIGHT - 0.1);
    const low = viaductColliders([HIGHWAY_DECK]).filter((c) => c.kind === 'barrier' && Math.abs(c.hy - DIVIDER_HEIGHT / 2) < 1e-6);
    for (const want of [CROSSING_Z, CROSSING_Z - (HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2), CROSSING_Z + (HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH / 2)]) {
      const line = low.filter((c) => Math.abs(c.z - want) < 0.01);
      // End to end, from the seawall to where the parapets end (the sidewalks' barriers open where Cayo Pilar's ramps join).
      const covered = line.reduce((sum, c) => sum + 2 * (c.hx - 0.1), 0);
      const open = want === CROSSING_Z ? 0 : RAMP_OPENINGS.reduce((sum, o) => sum + o.s1 - o.s0, 0);
      expect(covered, `z ${want}`).toBeGreaterThan(PARAPET_END - HIGHWAY_WEST - open - 2);
    }
  });

  it('opens the mainland seawall for its mouth, the full width of the deck', () => {
    const mouth = SEAWALL_OPENINGS.find((o) => o.axis === 'z' && o.at === HIGHWAY_WEST)!;
    expect(mouth.from).toBeCloseTo(CROSSING_Z - HIGHWAY_DECK_WIDTH / 2, 6);
    expect(mouth.to).toBeCloseTo(CROSSING_Z + HIGHWAY_DECK_WIDTH / 2, 6);
    const wall = shoreEdges(CITY.lands).filter((e) => e.axis === 'z' && e.at === HIGHWAY_WEST);
    for (const e of wall) expect(e.to <= mouth.from + 1e-6 || e.from >= mouth.to - 1e-6).toBe(true);
  });

  it('gives traffic a lane each way from the mainland to Isla Larga, joined to the streets at both ends', () => {
    const lanes = buildLanes(CITY);
    const routable = routableLanes(lanes);
    const highway = lanes.filter((l) => l.highway && Math.abs(Math.abs(l.az - CROSSING_Z) - HIGHWAY_LANE_OFFSET) < 0.01 && l.dz === 0 && l.length > 400);
    expect(highway.length).toBe(2);
    for (const l of highway) {
      expect(routable[l.id], `lane ${l.id}`).toBe(true);
      expect(l.speed).toBe(29);
      expect(lanes.some((o) => routable[o.id] && o.turns.some((t) => t.to === l.id))).toBe(true);
    }
  });
});

describe('on foot on the bridge', () => {
  /** Someone standing on the deck at (x, z), and a way to drive their inputs. */
  function walker(x: number, z: number) {
    const sim = new Simulation(CITY);
    sim.setPlayer(1, { x, y: HIGHWAY_PROFILE(x), z, vx: 0, vz: 0, yaw: SOUTH, vehicle: 0 });
    let seq = 0;
    const run = (buttons: number, ticks: number) => {
      for (let i = 0; i < ticks; i++) sim.applyInput(1, { seq: ++seq, moveX: 0, moveZ: -1, yaw: SOUTH, buttons }, TICK_DT);
      return sim.players.get(1)!;
    };
    return { sim, run };
  }

  it('stands on the deck where it passes over Boomer Key\'s beach shelf (it used to drop them through into the water)', () => {
    // One world, the walker set down at each spot in turn (a world per spot cost most of the test's time).
    const { sim, run } = walker(100, CROSSING_Z - 3);
    for (let x = 100; x <= 230; x += 10) {
      sim.setPlayer(1, { x, y: HIGHWAY_PROFILE(x), z: CROSSING_Z - 3, vx: 0, vz: 0, yaw: SOUTH, vehicle: 0 });
      const me = run(0, 10);
      expect(me.mode, `x ${x}`).toBeUndefined();
      expect(me.y, `x ${x}`).toBeCloseTo(HIGHWAY_PROFILE(x), 1);
    }
    sim.dispose();
  });

  it('hops the median from one carriageway to the other, and never drops below the deck', () => {
    for (const x of [120, (HIGHWAY_WEST + ISLA_WEST_SHORE) / 2, 450]) {
      const { sim, run } = walker(x, CROSSING_Z - 2);
      // Walking into the median stops them; a jump takes them over.
      let me = run(0, 45);
      expect(me.z, `x ${x}: walked through the median`).toBeLessThan(CROSSING_Z);
      me = run(Buttons.Jump, 1);
      for (let i = 0; i < 40; i++) {
        me = run(0, 1);
        expect(me.y, `x ${x}`).toBeGreaterThan(HIGHWAY_PROFILE(me.x) - 0.2);
      }
      expect(me.z, `x ${x}: over the median`).toBeGreaterThan(CROSSING_Z + 0.5);
      expect(me.mode === MoveMode.Fall || me.mode === MoveMode.Jump).toBe(false);
      sim.dispose();
    }
  });

  it('hops from the traffic lanes onto the sidewalk over its barrier, and walking on, the parapet keeps them off the water', () => {
    const x = 300;
    const { sim, run } = walker(x, EB_Z + 3);
    // Walked into the sidewalk's barrier, they stop at it.
    let me = run(0, 45);
    expect(me.z).toBeLessThan(CROSSING_Z + HIGHWAY_WIDTH / 2 - VIADUCT_BARRIER_WIDTH);
    run(Buttons.Jump, 1);
    me = run(0, 120);
    // Over the barrier, then held by the parapet at the deck's edge, on the deck.
    expect(me.z).toBeGreaterThan(CROSSING_Z + HIGHWAY_WIDTH / 2);
    expect(me.z).toBeLessThan(CROSSING_Z + HIGHWAY_DECK_WIDTH / 2);
    expect(me.y).toBeCloseTo(HIGHWAY_PROFILE(me.x), 1);
    sim.dispose();
  });
});

/** A car floored along a carriageway from a standing start, each tick's place. */
function floorIt(x0: number, z: number, yaw: number, ticks: number) {
  const s = new Simulation(CITY);
  s.setVehicle({ ...createVehicle(1, x0, z, yaw), y: HIGHWAY_PROFILE(x0), driver: 1 });
  s.setPlayer(1, { x: x0, y: HIGHWAY_PROFILE(x0), z, vx: 0, vz: 0, yaw, vehicle: 1 });
  const run: { x: number; z: number; y: number }[] = [];
  for (let i = 0; i < ticks; i++) {
    s.applyInput(1, { seq: i + 1, moveX: 0, moveZ: -1, yaw, buttons: 0 }, TICK_DT);
    const v = s.vehicles.get(1)!;
    run.push({ x: v.x, z: v.z, y: v.y });
  }
  s.dispose();
  return run;
}

describe('the bridge run', () => {
  it('eastbound from the mainland: on its carriageway and on the road the whole way over', () => {
    const run = floorIt(HIGHWAY_WEST + 2, EB_Z + 2, -Math.PI / 2, 30 * 40);
    expect(run.some((r) => r.x > ISLA_WEST_SHORE)).toBe(true);
    for (const r of run.filter((p) => p.x > HIGHWAY_WEST + 10 && p.x < ISLA_WEST_SHORE)) {
      expect(Math.abs(r.z - EB_Z)).toBeLessThan(5);
      expect(Math.abs(r.y - HIGHWAY_PROFILE(r.x))).toBeLessThan(0.3);
    }
  });

  it('westbound from Isla Larga: the same, the other way', () => {
    const run = floorIt(HIGHWAY_EAST - 10, WB_Z - 2, Math.PI / 2, 30 * 40);
    expect(run.some((r) => r.x < HIGHWAY_WEST + 10)).toBe(true);
    for (const r of run.filter((p) => p.x > HIGHWAY_WEST + 10 && p.x < ISLA_WEST_SHORE - 10)) {
      expect(Math.abs(r.z - WB_Z)).toBeLessThan(5);
      expect(Math.abs(r.y - HIGHWAY_PROFILE(r.x))).toBeLessThan(0.3);
    }
  });
});
