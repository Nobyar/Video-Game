import { beforeAll, describe, expect, it } from 'vitest';
import { TICK_DT } from '../constants';
import { initPhysics, PhysicsWorld } from '../physics';
import { Simulation } from '../sim';
import { carSubmerged, createVehicle } from '../vehicle';
import { viaductPose } from '../viaduct';
import { seabedY, WATER_LEVEL } from '../water';
import { onLand, shoreEdges, type BlockLayout } from './block';
import { CITY } from './city';
import { AIRPORT_ISLAND, AIRPORT_RUNWAY } from './isla-larga';
import {
  hasTunnel, TUNNEL_BORE_OFFSET, TUNNEL_BORES, TUNNEL_CURVE, TUNNEL_LENGTH, tunnelRoadHeight, TUNNEL_COVER, TUNNEL_CUTS, TUNNEL_GRADE, TUNNEL_HALF, TUNNEL_HEADROOM, TUNNEL_LOW, TUNNEL_PORTAL_LANDS, TUNNEL_RUN_X, TUNNEL_SHORE_END,
  TUNNEL_SHORE_Z, TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND, tunnelDryAt, tunnelRoadAt, tunnelSeawallGaps, tunnelStatics, tunnelUnder,
} from './mudshark-tunnel';

beforeAll(() => initPhysics());

const WITH_TUNNEL: BlockLayout = CITY;
const lands = WITH_TUNNEL.lands;

describe('the Mudshark Tunnel route', () => {
  it('leaves street 61 at street level and comes up on the airport\'s south shore at street level, each bore one way', () => {
    const out = TUNNEL_TO_AIRPORT.points;
    const back = TUNNEL_TO_MAINLAND.points;
    expect(out[0]!.h).toBeCloseTo(0.02, 6);
    expect(out.at(-1)!.h).toBeCloseTo(0.02, 6);
    // Out from the mainland heading east, in at the shore road heading east too (right-hand traffic: south side out).
    expect(out[0]!.x).toBeLessThan(out[1]!.x);
    expect(out[0]!.z).toBeGreaterThan(61);
    expect(back[0]!.x).toBeGreaterThan(back[1]!.x);
    expect(back.at(-1)!.z).toBeLessThan(61);
    expect(out.at(-1)!.z).toBeGreaterThan(TUNNEL_SHORE_Z);
    expect(out.at(-1)!.x).toBeCloseTo(TUNNEL_SHORE_END, 6);
    expect(onLand(WITH_TUNNEL, out.at(-1)!.x, out.at(-1)!.z)).toBe(true);
  });

  it('climbs and falls at 7 % at most with no step, and is 15 m under the water along the seabed', () => {
    // (The Mudshark Tunnel's own bores: TUNNEL_BORES also holds the apron road's underpass, apron-underpass.test.ts.)
    for (const v of [TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND]) {
      let low = Infinity;
      for (let i = 1; i < v.points.length; i++) {
        const [a, b] = [v.points[i - 1]!, v.points[i]!];
        const run = Math.hypot(b.x - a.x, b.z - a.z);
        // 7 % along the centreline; the inside bore of a curve is shorter, so a little steeper there.
        expect(Math.abs(b.h - a.h) / run, `${v.id} at ${i}`).toBeLessThanOrEqual((TUNNEL_GRADE * TUNNEL_CURVE) / (TUNNEL_CURVE - TUNNEL_BORE_OFFSET) + 1e-6);
        expect(run).toBeLessThan(4.5);
        low = Math.min(low, b.h);
      }
      expect(low).toBeCloseTo(TUNNEL_LOW, 6);
    }
    // The two bores stand level across the tunnel.
    for (let d = 0; d < TUNNEL_LENGTH - 1; d += 1) expect(Math.abs(tunnelRoadHeight(d + 1) - tunnelRoadHeight(d))).toBeLessThanOrEqual(TUNNEL_GRADE + 1e-6);
    const n = TUNNEL_TO_AIRPORT.points.length;
    for (let i = 0; i < n; i += 7) expect(TUNNEL_TO_AIRPORT.points[i]!.h).toBeCloseTo(TUNNEL_TO_MAINLAND.points[n - 1 - i]!.h, 9);
  });

  it('goes under its roof 6 m down at each portal, so the open cuts end where the roof starts', () => {
    for (const c of TUNNEL_CUTS) {
      for (const x of [c.west, c.east]) {
        const h = tunnelUnder(x, (c.north + c.south) / 2)!;
        expect(h).toBeDefined();
        // One end of each cut is street level, the other the portal.
        expect(Math.min(Math.abs(h - 0.02), Math.abs(h + TUNNEL_COVER))).toBeLessThan(0.1);
      }
    }
  });

  it('lies on the plateau, its roof under every keel and never far off the seabed, clear of the drop-off', () => {
    for (const v of TUNNEL_BORES) {
      for (const p of v.points) {
        if (onLand(WITH_TUNNEL, p.x, p.z, -TUNNEL_HALF)) continue;
        const roof = p.h + TUNNEL_COVER;
        const bed = seabedY(lands, p.x, p.z);
        expect(roof, `roof at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeLessThan(WATER_LEVEL - 2.9);
        expect(bed, `seabed at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBeGreaterThan(-12);
        expect(roof - bed).toBeLessThan(7);
      }
    }
  });

  it('stays under the airport island\'s grass, short of the runway, and clear of the mainland\'s moored cruisers', () => {
    expect(TUNNEL_RUN_X + TUNNEL_HALF).toBeLessThan(AIRPORT_RUNWAY.west + 10);
    expect(TUNNEL_RUN_X - TUNNEL_HALF).toBeGreaterThan(AIRPORT_ISLAND.west);
    expect(TUNNEL_SHORE_Z + TUNNEL_HALF).toBeLessThan(AIRPORT_ISLAND.south);
    expect(CITY.viaducts).toEqual(expect.arrayContaining([...TUNNEL_BORES]));
    for (const l of TUNNEL_PORTAL_LANDS) expect(CITY.lands).toContain(l);
    for (const b of CITY.boats ?? []) {
      for (const l of TUNNEL_PORTAL_LANDS) {
        const dx = Math.max(l.west - b.x, 0, b.x - l.east);
        const dz = Math.max(l.north - b.z, 0, b.z - l.south);
        expect(Math.hypot(dx, dz), `boat at ${b.x}, ${b.z}`).toBeGreaterThan(1);
      }
    }
    // The portal island joins the mainland, so street 61 runs straight onto it.
    expect(onLand(WITH_TUNNEL, 44, 61, 2)).toBe(true);
    expect(hasTunnel(WITH_TUNNEL.lands)).toBe(true);
  });

  it('keeps every lamp, road and building of the city out of its trough and off its mainland end', () => {
    const inside = (x: number, z: number, pad: number) => tunnelUnder(x, z) !== undefined || tunnelUnder(x + pad, z) !== undefined || tunnelUnder(x - pad, z) !== undefined || tunnelUnder(x, z + pad) !== undefined || tunnelUnder(x, z - pad) !== undefined;
    for (const l of CITY.lamps) expect(inside(l.x, l.z, 0.5), `lamp at ${l.x}, ${l.z}`).toBe(false);
    for (const b of CITY.buildings) expect(inside(b.x, b.z, Math.max(b.w, b.d) / 2), b.id).toBe(false);
  });
});

describe('the Mudshark Tunnel in the world', () => {
  it('is dry inside its bores and nowhere else: not over its roof, not in the sea beside it', () => {
    const mid = viaductPose(TUNNEL_TO_AIRPORT, 300);
    expect(tunnelDryAt(mid.x, mid.h + 1, mid.z)).toBe(true);
    expect(tunnelDryAt(mid.x, mid.h + TUNNEL_HEADROOM + 0.5, mid.z)).toBe(false);
    expect(tunnelDryAt(mid.x + 30, mid.h + 1, mid.z)).toBe(false);
    expect(tunnelRoadAt(mid.x, mid.z, mid.h + 0.5)).toBeCloseTo(mid.h, 6);
    expect(tunnelRoadAt(mid.x, mid.z, WATER_LEVEL)).toBeUndefined();
  });

  it('gives a car its road inside, and the ground over the roof to one outside', () => {
    const physics = new PhysicsWorld(WITH_TUNNEL);
    expect(physics.tunnel).toBe(true);
    // Under the airport island's west edge: the road 15 m down, the grass over it.
    const z = 320;
    const x = TUNNEL_RUN_X - 4.6;
    expect(physics.carGround(x, z, -14.9).y).toBeCloseTo(TUNNEL_LOW, 1);
    expect(physics.carGround(x, z, 0).y).toBeCloseTo(0, 6);
    expect(physics.carGround(x, z).y).toBeCloseTo(0, 6);
    // Out in the bay over the tube: the sea, not the road under it.
    expect(physics.carGround(x, 200).y).toBeCloseTo(seabedY(lands, x, 200), 6);
    // In an open cut the road is the ground, even from above.
    const cut = TUNNEL_CUTS[1]!;
    const cx = (cut.west + cut.east) / 2;
    expect(physics.carGround(cx, TUNNEL_SHORE_Z + 4.6, 5).y).toBeCloseTo(tunnelUnder(cx, TUNNEL_SHORE_Z + 4.6)!, 6);
    physics.dispose();
  });

  it('cuts the seawalls only where the tube passes, and keeps them standing over its roof', () => {
    const gaps = tunnelSeawallGaps();
    expect(gaps.length).toBe(2);
    for (const g of gaps) {
      expect(g.to - g.from).toBeGreaterThan(2 * TUNNEL_HALF - 0.5);
      expect(g.to - g.from).toBeLessThan(3 * TUNNEL_HALF);
      expect(g.top).toBeLessThan(WATER_LEVEL - 2.9);
      expect(shoreEdges(lands).some((e) => e.axis === 'x' && Math.abs(e.at - g.at) < 1e-6 && e.from <= g.from && e.to >= g.to)).toBe(true);
    }
    expect(tunnelStatics().length).toBeGreaterThan(40);
  });

  it('lets a walker stand on its road deep under the water, held in by its walls and roof', () => {
    const physics = new PhysicsWorld(WITH_TUNNEL);
    const p = viaductPose(TUNNEL_TO_AIRPORT, 300);
    physics.addCharacter(1, p.x, p.h + 0.05, p.z);
    expect(physics.floorAt(p.x, p.z, p.h + 0.05)).toBeCloseTo(p.h, 1);
    expect(physics.groundBelow(1, 2)).not.toBeNull();
    // Walk sideways (east, across the run): the wall stops them inside the tunnel.
    let at = { x: p.x, y: p.h, z: p.z };
    for (let i = 0; i < 80; i++) at = physics.moveCharacter(1, 0.1, 0);
    expect(at.x).toBeLessThan(TUNNEL_RUN_X + TUNNEL_HALF);
    expect(at.y).toBeLessThan(p.h + 1.5);
    physics.removeCharacter(1);
    // From above, a body falling onto the tube lands on its roof.
    physics.addCharacter(2, p.x, -2, p.z);
    expect(-2 - physics.groundBelow(2, 20)!).toBeCloseTo(p.h + TUNNEL_COVER, 0);
    physics.dispose();
  });
});

describe('driving the Mudshark Tunnel', () => {
  /** Drives a bore from end to end, steering for a point ahead on its line, and records the car each tick. */
  function drive(v: typeof TUNNEL_TO_AIRPORT, throttle: number) {
    const s = new Simulation(WITH_TUNNEL);
    const start = viaductPose(v, 4);
    const yaw = Math.atan2(-start.dx, -start.dz);
    s.setVehicle({ ...createVehicle(1, start.x, start.z, yaw), y: start.h, driver: 1 });
    s.setPlayer(1, { x: start.x, y: start.h, z: start.z, vx: 0, vz: 0, yaw, vehicle: 1 });
    const end = v.s.at(-1)!;
    const run: { x: number; y: number; z: number; along: number; road: number; dry: boolean }[] = [];
    let along = 4;
    for (let i = 0; i < 30 * 120 && along < end - 6; i++) {
      const car = s.vehicles.get(1)!;
      // Where the car is along the bore: the nearest point.
      let best = Infinity;
      for (let k = 0; k < v.points.length; k++) {
        const d = Math.hypot(v.points[k]!.x - car.x, v.points[k]!.z - car.z);
        if (d < best) {
          best = d;
          along = v.s[k]!;
        }
      }
      const aim = viaductPose(v, Math.min(end, along + 14));
      const want = Math.atan2(-(aim.x - car.x), -(aim.z - car.z));
      let turn = want - car.yaw;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      s.applyInput(1, { seq: i + 1, moveX: Math.max(-1, Math.min(1, -turn * 3)), moveZ: -throttle, yaw: car.yaw, buttons: 0 }, TICK_DT);
      const c = s.vehicles.get(1)!;
      run.push({ x: c.x, y: c.y, z: c.z, along, road: viaductPose(v, along).h, dry: !carSubmerged(c) });
    }
    const player = s.players.get(1)!;
    s.dispose();
    return { run, along, end, inCar: player.vehicle === 1 };
  }

  for (const v of [TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND]) {
    it(`drives the ${v.id} bore end to end on its road, dry the whole way, with the driver still at the wheel`, () => {
      const { run, along, end, inCar } = drive(v, 0.6);
      expect(along).toBeGreaterThan(end - 20);
      expect(inCar).toBe(true);
      for (const r of run) {
        expect(Math.abs(r.y - r.road), `at ${r.along.toFixed(0)} m`).toBeLessThan(0.6);
        expect(r.dry).toBe(true);
      }
    });
  }
});
