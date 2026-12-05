import { describe, expect, it } from 'vitest';
import { insideLand } from './block';
import { CITY } from './city';
import { AIRPORT_BRIDGE, AIRPORT_ISLAND, AIRPORT_SPUR_X, CROSSING_Z, ISLA_LARGA } from './isla-larga';
import { HIGHWAY_LANE_OFFSET } from './isla-highway';
import { buildLanes, routableLanes, type Lane } from './lanes';

describe('the way to the airport', () => {
  const lanes = buildLanes(CITY);
  const routable = routableLanes(lanes);
  /** Every lane reachable from a lane. */
  const reach = (from: Lane): Set<number> => {
    const seen = new Set([from.id]);
    const todo = [from];
    while (todo.length)
      for (const t of todo.pop()!.turns)
        if (!seen.has(t.to)) {
          seen.add(t.to);
          todo.push(lanes[t.to]!);
        }
    return seen;
  };
  const highwayLane = (eastbound: boolean) =>
    lanes.find((l) => l.highway && Math.sign(l.dx) === (eastbound ? 1 : -1) && Math.abs(l.az - (CROSSING_Z + (eastbound ? HIGHWAY_LANE_OFFSET : -HIGHWAY_LANE_OFFSET))) < 0.01 && l.length > 300)!;
  /** The spur's lane over the drawbridge, southbound (to the airport) or northbound. */
  const bridgeLane = (north: boolean) =>
    lanes.find((l) => Math.abs(l.ax - (AIRPORT_SPUR_X + (north ? 2.5 : -2.5))) < 0.01 && l.dz === (north ? -1 : 1) && Math.min(l.az, l.bz) < AIRPORT_BRIDGE.north + 10 && Math.max(l.az, l.bz) > AIRPORT_BRIDGE.south - 10)!;

  it('lands the drawbridge on Isla Larga\'s ground at its north end and the airport island at its south', () => {
    for (const x of [AIRPORT_BRIDGE.west + 1, AIRPORT_SPUR_X, AIRPORT_BRIDGE.east - 1]) expect(insideLand(ISLA_LARGA, x, AIRPORT_BRIDGE.north + 0.5), `x ${x}`).toBe(true);
    expect(AIRPORT_BRIDGE.south).toBe(AIRPORT_ISLAND.north);
  });

  it('drives from the highway over Isla Larga and the drawbridge to the airport, and back to the mainland', () => {
    const eb = highwayLane(true);
    const wb = highwayLane(false);
    const [south, north] = [bridgeLane(false), bridgeLane(true)];
    expect(eb && wb && south && north).toBeTruthy();
    for (const l of [eb, wb, south, north]) expect(routable[l.id], `lane ${l.id}`).toBe(true);
    expect(reach(eb).has(south.id), 'the mainland to the airport').toBe(true);
    expect(reach(north).has(wb.id), 'the airport to the mainland').toBe(true);
  });

  it('keeps the airport island\'s roads for the highway\'s traffic, not the city\'s', () => {
    for (const l of lanes.filter((q) => insideLand(AIRPORT_ISLAND, (q.ax + q.bx) / 2, (q.az + q.bz) / 2))) expect(l.highway).toBe(true);
  });
});

describe('driving to the airport', () => {
  it('drives from Isla Larga\'s south street over the drawbridge onto the apron road with no lip, wall or jump', async () => {
    const { initPhysics } = await import('../physics');
    const { Simulation } = await import('../sim');
    const { createVehicle } = await import('../vehicle');
    const { TICK_DT } = await import('../constants');
    const { ISLA_ST_SOUTH, AIRPORT_APRON_Z } = await import('./isla-larga');
    await initPhysics();
    const s = new Simulation(CITY);
    // Southbound (yaw pi faces +z), in the spur's southbound lane.
    const [x0, z0, yaw] = [AIRPORT_SPUR_X - 2.5, ISLA_ST_SOUTH + 10, Math.PI];
    s.setVehicle({ ...createVehicle(1, x0, z0, yaw), y: 0, driver: 1 });
    s.setPlayer(1, { x: x0, y: 0, z: z0, vx: 0, vz: 0, yaw, vehicle: 1 });
    let worstJerk = 0;
    let worstAir = 0;
    let last = 0;
    for (let i = 0; i < 30 * 20; i++) {
      // Throttle to about 20 m/s, a driver's pace to the terminal.
      const v0 = s.vehicles.get(1)!;
      s.applyInput(1, { seq: i + 1, moveX: 0, moveZ: v0.speed < 20 ? -1 : 0, yaw, buttons: 0 }, TICK_DT);
      const v = s.vehicles.get(1)!;
      if (i > 0) worstJerk = Math.max(worstJerk, last - v.speed);
      last = v.speed;
      worstAir = Math.max(worstAir, v.y - s.physics.roadAt(v.x, v.z, v.y));
      expect(Math.abs(v.x - x0), `tick ${i}: off its lane at z ${v.z.toFixed(1)}`).toBeLessThan(2.5);
      if (v.z > AIRPORT_APRON_Z - 15) break;
    }
    const end = s.vehicles.get(1)!;
    s.dispose();
    expect(end.z, 'reached the apron road').toBeGreaterThan(AIRPORT_APRON_Z - 15);
    // No hit: never more than 1 m/s lost in a tick (a wall or a lip stops a car far harder).
    expect(worstJerk).toBeLessThan(1);
    expect(worstAir).toBeLessThan(0.3);
  });
});
