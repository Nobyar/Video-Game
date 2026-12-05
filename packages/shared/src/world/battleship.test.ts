import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../physics';
import { Simulation } from '../sim';
import { TICK_DT } from '../constants';
import { WATER_LEVEL, seabedY } from '../water';
import { CITY_WITH_BASE } from './military';
import { BATTLESHIP_BERTH, NAVAL_PORT, navalPortStatics } from './naval-port';
import {
  BATTLESHIP,
  BATTLESHIP_BOUNDS,
  battleshipStatics,
  GANGWAY,
  GANGWAY_FOOT,
  halfBeam,
  HATCH_HOUSE,
  SHIP_ROOMS,
  SHIP_STAIRS,
  shipX,
  shipZ,
  stairEnd,
  SUPERSTRUCTURE,
  TURRETS,
} from './battleship';

beforeAll(() => initPhysics());

type P = { x: number; z: number };
/** Walks player 1 through `points` in turn (re-aiming each tick); returns where they got to. */
function walk(sim: Simulation, from: P & { y?: number }, points: P[], seconds: number) {
  sim.setPlayer(1, { x: from.x, y: from.y ?? 0, z: from.z, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
  sim.physics.placeCharacter(1, from.x, from.y ?? 0, from.z);
  let seq = 0;
  let k = 0;
  for (let i = 0; i < seconds * 30 && k < points.length; i++) {
    const p = sim.players.get(1)!;
    const t = points[k]!;
    if (Math.hypot(t.x - p.x, t.z - p.z) < 0.35) {
      k++;
      continue;
    }
    sim.applyInput(1, { seq: ++seq, moveX: 0, moveZ: -1, yaw: Math.atan2(-(t.x - p.x), -(t.z - p.z)), buttons: 0 }, TICK_DT);
  }
  const p = sim.players.get(1)!;
  return { x: p.x, z: p.z, y: p.y, reached: k };
}
const at = (u: number, v: number): P => ({ x: shipX(u), z: shipZ(v) });

const S = BATTLESHIP;
const T = SUPERSTRUCTURE;

describe('the battleship', () => {
  it('lies in her dredged berth off the south quay, clear of the quay and afloat', () => {
    expect(BATTLESHIP_BOUNDS.north - NAVAL_PORT.south).toBeCloseTo(BATTLESHIP_BERTH.gap, 6);
    expect(BATTLESHIP_BOUNDS.west).toBeGreaterThan(NAVAL_PORT.west);
    expect(BATTLESHIP_BOUNDS.east).toBeLessThan(NAVAL_PORT.east);
    // The keel is below the water and clear of the seabed under her.
    expect(S.keel).toBeLessThan(WATER_LEVEL - 6);
    for (let u = -S.half; u <= S.half; u += 10) for (const v of [-halfBeam(u), 0, halfBeam(u)]) expect(seabedY(CITY_WITH_BASE.lands, shipX(u), shipZ(v)), `${u},${v}`).toBeLessThan(S.keel - 1);
    // Every solid off the island but the gangway's quay end stands over the water, and none meets the port's.
    const port = navalPortStatics();
    for (const b of battleshipStatics()) {
      for (const q of port) {
        const apart = Math.abs(b.x - q.x) >= b.hx + q.hx || Math.abs(b.y - q.y) >= b.hy + q.hy || Math.abs(b.z - q.z) >= b.hz + q.hz;
        expect(apart, `${b.x},${b.z} / ${q.x},${q.z}`).toBe(true);
      }
    }
  });

  it('has the turrets on her centre line, inside her deck, and the fine bow and stern', () => {
    expect(halfBeam(0)).toBe(S.beam);
    expect(halfBeam(S.half)).toBeLessThan(1);
    expect(halfBeam(-S.half)).toBeLessThan(S.beam);
    for (const t of TURRETS) {
      expect(halfBeam(t.u + t.hu)).toBeGreaterThan(t.hv + 0.5);
      expect(halfBeam(t.u - t.hu)).toBeGreaterThan(t.hv + 0.5);
      expect(t.u + t.hu < T.u0 || t.u - t.hu > T.u1).toBe(true);
      expect(t.u + t.hu < HATCH_HOUSE.u0 || t.u - t.hu > HATCH_HOUSE.u1).toBe(true);
    }
    // Each lower deck room has its doorway inside it, clear of the stair in the corridor.
    const hatch = SHIP_STAIRS[0]!;
    for (const r of SHIP_ROOMS) {
      expect(r.door - S.door / 2).toBeGreaterThan(r.u0);
      expect(r.door + S.door / 2).toBeLessThan(r.u1);
      expect(r.door + S.door / 2 < hatch.u0 || r.door - S.door / 2 > stairEnd(hatch) + hatch.run).toBe(true);
    }
  });

  it('can be boarded up the gangway and walked round, down the hatch and along the lower deck', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    const lane = (GANGWAY.z0 + GANGWAY.z1) / 2;
    const gx = shipX((GANGWAY.u0 + GANGWAY.u1) / 2);
    // Up the quay stair onto the landing, and over the bridge onto the main deck.
    let r = walk(sim, { x: GANGWAY_FOOT - 3, z: lane }, [{ x: GANGWAY_FOOT - 1, z: lane }, { x: gx, z: lane }, { x: gx, z: shipZ(-S.beam + 3) }], 30);
    expect(r.reached).toBe(3);
    expect(r.y).toBeCloseTo(S.main, 1);
    // Forward along the port side past the superstructure, then in at the hatch house's open end and down the stair.
    const hatch = SHIP_STAIRS[0]!;
    r = walk(sim, { ...at(-10, -S.beam + 3), y: S.main }, [at(45, -12), at(45, 0), at(HATCH_HOUSE.u1 + 1, 0), at(hatch.u0 - 1, 0), at(-60, 0)], 60);
    expect(r.reached).toBe(5);
    expect(r.y).toBeCloseTo(S.lower, 1);
    // Into a room off the corridor through its doorway.
    const room = SHIP_ROOMS.find((k) => k.kind === 'mess' && k.side === 1)!;
    r = walk(sim, { ...at(room.door - 3, 0), y: S.lower }, [at(room.door, 0), at(room.door, 3.5), at(room.door + 3, 3.5)], 20);
    expect(r.reached).toBe(3);
    sim.dispose();
  });

  it('lets a walker on the gangway cross over the quay wall without vaulting into the sea', () => {
    // Regression: walking off the quay toward the water at any height counted as pressing into the seawall, so the
    // walker on the gangway high over it vaulted down into the sea.
    const sim = new Simulation(CITY_WITH_BASE);
    const gx = shipX((GANGWAY.u0 + GANGWAY.u1) / 2);
    const r = walk(sim, { x: gx, y: S.main, z: GANGWAY.z1 - 1 }, [{ x: gx, z: shipZ(-S.beam + 2) }], 10);
    expect(r.reached).toBe(1);
    expect(r.y).toBeCloseTo(S.main, 1);
    // From the quay itself a walk into the wall still vaults it.
    const q = walk(sim, { x: gx - 20, z: NAVAL_PORT.south - 2 }, [{ x: gx - 20, z: NAVAL_PORT.south + 3 }], 4);
    expect(q.y).toBeLessThan(0);
    sim.dispose();
  });

  it('keeps walkers out of the walls: the corridor wall stops anyone walking into it', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    const room = SHIP_ROOMS.find((k) => k.side === 1)!;
    const r = walk(sim, { ...at(room.door + 6, 0), y: S.lower }, [at(room.door + 6, 6)], 4);
    expect(r.reached).toBe(0);
    expect(r.z).toBeLessThan(shipZ(S.corridor));
    sim.dispose();
  });

  it('can be climbed inside the superstructure to the bridge, and out onto the roof deck', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    const [l2, l3] = [SHIP_STAIRS[1]!, SHIP_STAIRS[2]!];
    const lane2 = (l2.v0 + l2.v1) / 2;
    const lane3 = (l3.v0 + l3.v1) / 2;
    // In through the port doorway, up to level 2.
    let r = walk(sim, { ...at(0, -T.v - 3), y: S.main }, [at(0, -T.v + 2), at(0, -3), at(l2.u0 - 1.5, -3), at(l2.u0 - 1.5, lane2), at(stairEnd(l2) + 1.5, lane2)], 30);
    expect(r.reached).toBe(5);
    expect(r.y).toBeCloseTo(T.floor2, 1);
    // Across level 2 to the bridge stair, up into the bridge house, and out of its forward door onto the roof deck.
    r = walk(sim, { ...at(stairEnd(l2) + 1.5, lane2), y: T.floor2 }, [at(l3.u0 - 1.5, lane2), at(l3.u0 - 1.5, lane3), at(stairEnd(l3) + 1.5, lane3), at(T.bridge.u1 - 2, 0), at(T.bridge.u1 + 3, 0)], 40);
    expect(r.reached).toBe(5);
    expect(r.y).toBeCloseTo(T.roof, 1);
    sim.dispose();
  });
});
