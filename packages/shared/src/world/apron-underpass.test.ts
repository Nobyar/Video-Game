import { beforeAll, describe, expect, it } from 'vitest';
import { TICK_DT } from '../constants';
import { initPhysics, PhysicsWorld } from '../physics';
import { Simulation } from '../sim';
import { carSubmerged, createVehicle } from '../vehicle';
import { viaductPose, type Viaduct } from '../viaduct';
import { CITY } from './city';
import { CITY_WITH_BASE } from './military';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_RUNWAY, AIRPORT_UNDERPASS_EAST } from './isla-larga';
import { AIRLINE_HANGAR, AIRPORT_HANGARS } from './airport-hangars';
import { airportTerminalStatics, GATE_CROSSING } from './airport-terminal';
import { JET_CENTER_ROADS } from './airport-roads';
import { JET_CENTER, jetCenterPavement } from './private-aviation';
import {
  APRON_CUT_LENGTH, APRON_PRIVATE_CUT_LENGTH, APRON_PRIVATE_END, APRON_PRIVATE_Z, APRON_TO_APRON, APRON_TO_PRIVATE, TUNNEL_BORE_OFFSET, TUNNEL_BORE_WIDTH, TUNNEL_COVER, TUNNEL_CUTS, TUNNEL_GRADE, TUNNEL_HALF,
  TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND, tunnelDryAt, tunnelRoadAt, tunnelSection, tunnelUnder,
} from './mudshark-tunnel';

beforeAll(() => initPhysics());

const BORES: readonly Viaduct[] = [APRON_TO_PRIVATE, APRON_TO_APRON];
const [CUT, PRIVATE_CUT] = TUNNEL_CUTS.slice(-2) as [(typeof TUNNEL_CUTS)[number], (typeof TUNNEL_CUTS)[number]];
const runwayNorth = AIRPORT_RUNWAY.z - AIRPORT_RUNWAY.width / 2;
const runwaySouth = AIRPORT_RUNWAY.z + AIRPORT_RUNWAY.width / 2;

describe('the apron road underpass', () => {
  it('leaves the apron road at its level and comes up on the private side at its level, one bore each way', () => {
    const [a, b] = [APRON_TO_PRIVATE.points[0]!, APRON_TO_PRIVATE.points.at(-1)!];
    const [c, d] = [APRON_TO_APRON.points[0]!, APRON_TO_APRON.points.at(-1)!];
    // Westbound on the north side off the apron road, eastbound on the south side up onto the private side, and back.
    expect(a.x).toBeCloseTo(AIRPORT_UNDERPASS_EAST, 6);
    expect(a.z).toBeCloseTo(AIRPORT_APRON_Z - TUNNEL_BORE_OFFSET, 6);
    expect(b.x).toBeCloseTo(APRON_PRIVATE_END, 6);
    expect(b.z).toBeCloseTo(APRON_PRIVATE_Z + TUNNEL_BORE_OFFSET, 6);
    expect(c.x).toBeCloseTo(APRON_PRIVATE_END, 6);
    expect(c.z).toBeCloseTo(APRON_PRIVATE_Z - TUNNEL_BORE_OFFSET, 6);
    expect(d.x).toBeCloseTo(AIRPORT_UNDERPASS_EAST, 6);
    expect(d.z).toBeCloseTo(AIRPORT_APRON_Z + TUNNEL_BORE_OFFSET, 6);
    for (const p of [a, b, c, d]) expect(Math.abs(p.h)).toBeLessThan(0.05);
    for (const v of BORES) {
      expect(v.tunnel).toBe(true);
      expect(v.closed).toBeFalsy();
    }
    // The at-grade apron road starts where it comes up, so nothing of it runs in front of the hangars; the jet centre's
    // road starts where it comes up on the private side.
    const apron = CITY.roads.filter((r) => r.axis === 'ew' && r.at === AIRPORT_APRON_Z);
    expect(apron.length).toBe(1);
    expect(apron[0]!.from).toBe(AIRPORT_UNDERPASS_EAST);
    const jet = CITY.roads.filter((r) => r.axis === 'ew' && r.at === APRON_PRIVATE_Z);
    expect(jet.length).toBe(1);
    expect(jet[0]!.from).toBe(APRON_PRIVATE_END);
    expect(jet[0]).toBe(JET_CENTER_ROADS[0]);
  });

  it('ramps at 7 % at most with no step, and is a portal\'s depth down where each cut ends', () => {
    for (const v of BORES) {
      for (let i = 1; i < v.points.length; i++) {
        const ds = v.s[i]! - v.s[i - 1]!;
        expect(Math.abs(v.points[i]!.h - v.points[i - 1]!.h) / ds).toBeLessThanOrEqual(TUNNEL_GRADE + 1e-6);
      }
    }
    // Measured along the centreline, between the bores: the cut's end is a portal's depth down.
    const at = (x: number, z: number): number => (tunnelUnder(x, z - TUNNEL_BORE_OFFSET)! + tunnelUnder(x, z + TUNNEL_BORE_OFFSET)!) / 2;
    expect(at(CUT.west, AIRPORT_APRON_Z)).toBeLessThanOrEqual(-TUNNEL_COVER + 0.05);
    expect(at(CUT.west + 1, AIRPORT_APRON_Z)).toBeGreaterThan(-TUNNEL_COVER);
    expect(at(PRIVATE_CUT.west, APRON_PRIVATE_Z)).toBeLessThanOrEqual(-TUNNEL_COVER + 0.05);
    expect(at(PRIVATE_CUT.west + 1, APRON_PRIVATE_Z)).toBeGreaterThan(-TUNNEL_COVER);
    expect(CUT.east - CUT.west).toBeCloseTo(APRON_CUT_LENGTH, 1);
    expect(PRIVATE_CUT.east - PRIVATE_CUT.west).toBeCloseTo(APRON_PRIVATE_CUT_LENGTH, 1);
    expect(PRIVATE_CUT.east).toBeCloseTo(APRON_PRIVATE_END, 6);
  });

  it('runs covered under every hangar\'s taxi lane and the whole runway, on the island and clear of the Mudshark Tunnel', () => {
    // Every taxi lane, from its hangar's door to the runway, crosses the underpass covered (the westmost over its curve).
    for (const h of AIRPORT_HANGARS) {
      for (const dx of [-AIRLINE_HANGAR.door / 2, 0, AIRLINE_HANGAR.door / 2]) {
        let over = 0;
        for (let z = AIRLINE_HANGAR.south; z < runwayNorth; z += 0.5) {
          const road = tunnelUnder(h.x + dx, z);
          if (road === undefined) continue;
          over++;
          expect(tunnelSection(h.x + dx, z, road), `under ${h.airline} at ${z}`).toBe('covered');
          // Roof and all below the apron.
          expect(road + TUNNEL_COVER).toBeLessThanOrEqual(1e-6);
        }
        expect(over, `under ${h.airline}`).toBeGreaterThan(10);
      }
    }
    // Under the runway, edge to edge, roof and all below it, on both bores.
    let crossed = 0;
    for (const v of BORES) {
      for (const p of v.points) {
        if (p.z < runwayNorth - 2 || p.z > runwaySouth + 2) continue;
        crossed++;
        expect(tunnelSection(p.x, p.z, p.h), `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`).toBe('covered');
        expect(p.h + TUNNEL_COVER).toBeLessThanOrEqual(1e-6);
        expect(p.x).toBeGreaterThan(AIRPORT_RUNWAY.west);
      }
    }
    expect(crossed).toBeGreaterThan(10);
    const edge = TUNNEL_BORE_WIDTH / 2 + 1;
    for (const v of BORES) {
      const xs = v.points.map((p) => p.x);
      const zs = v.points.map((p) => p.z);
      expect(Math.min(...xs) - edge).toBeGreaterThan(AIRPORT_ISLAND.west + 10);
      expect(Math.min(...zs) - edge).toBeGreaterThan(AIRPORT_ISLAND.north + 10);
      expect(Math.max(...zs) + edge).toBeLessThan(AIRPORT_ISLAND.south - 10);
      // Wall to wall, a metre of ground at least between it and the Mudshark Tunnel beside it.
      for (const p of v.points) {
        for (const m of [TUNNEL_TO_AIRPORT, TUNNEL_TO_MAINLAND]) {
          for (const q of m.points) expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(2 * TUNNEL_HALF + 1 - 2 * TUNNEL_BORE_OFFSET);
        }
      }
    }
  });

  it('opens its cuts clear of the hangars, the terminal, the gate crossing, the jet centre and the Mudshark Tunnel\'s cut', () => {
    expect(CUT.north).toBeCloseTo(AIRPORT_APRON_Z - TUNNEL_HALF, 6);
    expect(CUT.north).toBeGreaterThan(AIRLINE_HANGAR.south);
    const lastHangar = AIRPORT_HANGARS.at(-1)!;
    expect(CUT.west).toBeGreaterThan(lastHangar.x + AIRLINE_HANGAR.door / 2);
    expect(CUT.east).toBeLessThan(GATE_CROSSING.x - GATE_CROSSING.width / 2);
    for (const b of airportTerminalStatics()) {
      const apart = b.x + b.hx < CUT.west || b.x - b.hx > CUT.east || b.z + b.hz < CUT.north || b.z - b.hz > CUT.south;
      expect(apart).toBe(true);
    }
    expect(PRIVATE_CUT.north).toBeGreaterThan(runwaySouth);
    for (const [w, e, n, s] of jetCenterPavement()) {
      const apart = e <= PRIVATE_CUT.west || w >= PRIVATE_CUT.east || s <= PRIVATE_CUT.north || n >= PRIVATE_CUT.south;
      expect(apart).toBe(true);
    }
    expect(PRIVATE_CUT.north).toBeGreaterThan(JET_CENTER.south);
    const shore = TUNNEL_CUTS[1]!;
    expect(PRIVATE_CUT.south).toBeLessThan(shore.north);
  });

  it('keeps every lamp and parked vehicle out of it', () => {
    for (const layout of [CITY, CITY_WITH_BASE]) {
      for (const l of layout.lamps) {
        const s = BORES.some((v) => v.points.some((p) => Math.hypot(p.x - l.x, p.z - l.z) < TUNNEL_BORE_WIDTH / 2 + 0.5));
        expect(s, `lamp ${l.x},${l.z}`).toBe(false);
      }
      for (const c of layout.vehicles) {
        const s = BORES.some((v) => v.points.some((p) => p.h < -0.3 && Math.hypot(p.x - c.x, p.z - c.z) < TUNNEL_BORE_WIDTH / 2 + 2));
        expect(s, `vehicle ${c.x},${c.z}`).toBe(false);
      }
    }
  });

  it('is dry inside, and gives a car the ground over its roof and the road inside', () => {
    const physics = new PhysicsWorld(CITY_WITH_BASE);
    for (const v of BORES) {
      for (const along of [200, v.s.at(-1)! - 200]) {
        const mid = viaductPose(v, along);
        expect(mid.h).toBeLessThan(-TUNNEL_COVER);
        expect(tunnelDryAt(mid.x, mid.h + 1, mid.z)).toBe(true);
        expect(tunnelRoadAt(mid.x, mid.z, mid.h + 0.5)).toBeCloseTo(mid.h, 6);
        expect(tunnelRoadAt(mid.x, mid.z, 0.5)).toBeUndefined();
        expect(physics.carGround(mid.x, mid.z, mid.h + 0.5).y).toBeCloseTo(mid.h, 1);
        expect(physics.carGround(mid.x, mid.z, 0).y).toBeCloseTo(0, 6);
        expect(physics.carGround(mid.x, mid.z).y).toBeCloseTo(0, 6);
      }
    }
    physics.dispose();
  });
});

describe('driving the apron road underpass', () => {
  it.each([
    ['off the apron road, under the runway and up onto the private side', APRON_TO_PRIVATE],
    ['back from the private side, under the runway and up onto the apron road', APRON_TO_APRON],
  ] as const)('drives %s, dry and on its road', (_, V) => {
    const s = new Simulation(CITY_WITH_BASE);
    const start = viaductPose(V, 2);
    const yaw = Math.atan2(-start.dx, -start.dz);
    s.setVehicle({ ...createVehicle(1, start.x, start.z, yaw), y: start.h, driver: 1 });
    s.setPlayer(1, { x: start.x, y: start.h, z: start.z, vx: 0, vz: 0, yaw, vehicle: 1 });
    const end = V.s.at(-1)!;
    let along = 2;
    let lowest = 0;
    // Driven at a town's pace (about 40 km/h), slowing for the curves as a driver would.
    for (let i = 0; i < 30 * 150 && along < end - 6; i++) {
      const car = s.vehicles.get(1)!;
      // Where the car is along the bore: the nearest point a little ahead of the last.
      let best = Infinity;
      for (let k = 0; k < V.points.length; k++) {
        if (V.s[k]! < along - 10 || V.s[k]! > along + 30) continue;
        const d = Math.hypot(V.points[k]!.x - car.x, V.points[k]!.z - car.z);
        if (d < best) {
          best = d;
          along = V.s[k]!;
        }
      }
      const aim = viaductPose(V, Math.min(end, along + 10));
      const want = Math.atan2(-(aim.x - car.x), -(aim.z - car.z));
      let turn = want - car.yaw;
      while (turn > Math.PI) turn -= 2 * Math.PI;
      while (turn < -Math.PI) turn += 2 * Math.PI;
      s.applyInput(1, { seq: i + 1, moveX: Math.max(-1, Math.min(1, -turn * 3)), moveZ: car.speed > 11 ? 0.3 : -0.6, yaw: car.yaw, buttons: 0 }, TICK_DT);
      const c = s.vehicles.get(1)!;
      const road = viaductPose(V, along).h;
      expect(Math.abs(c.y - road), `at ${along.toFixed(0)} m`).toBeLessThan(0.6);
      expect(carSubmerged(c)).toBe(false);
      lowest = Math.min(lowest, c.y);
    }
    expect(along).toBeGreaterThan(end - 20);
    expect(lowest).toBeLessThan(-TUNNEL_COVER);
    expect(s.players.get(1)!.vehicle).toBe(1);
    s.dispose();
  });
});
