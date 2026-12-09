import { describe, expect, it } from 'vitest';
import { insideLand } from './block';
import { CITY } from './city';
import { AIRPORT_BRIDGE, AIRPORT_ISLAND, AIRPORT_SPUR_X } from './isla-larga';
import { CAYO_PILAR, PILAR_ST_SHORE } from './cayo-pilar';
import { buildLanes } from './lanes';

describe('the airport\'s drawbridge road', () => {
  const lanes = buildLanes(CITY);
  /** The spur's lane over the drawbridge, southbound (to the airport) or northbound. */
  const bridgeLane = (north: boolean) =>
    lanes.find((l) => Math.abs(l.ax - (AIRPORT_SPUR_X + (north ? 2.5 : -2.5))) < 0.01 && l.dz === (north ? -1 : 1) && Math.min(l.az, l.bz) < AIRPORT_BRIDGE.north + 10 && Math.max(l.az, l.bz) > AIRPORT_BRIDGE.south - 10)!;

  it('lands the drawbridge on Cayo Pilar at the north end and the airport island at its south', () => {
    expect(insideLand(CAYO_PILAR, AIRPORT_SPUR_X, AIRPORT_BRIDGE.north + 2)).toBe(true);
    expect(AIRPORT_BRIDGE.south).toBe(AIRPORT_ISLAND.north);
    const [south, north] = [bridgeLane(false), bridgeLane(true)];
    expect(south && north).toBeTruthy();
  });

  it('keeps the airport island\'s roads for the highway\'s traffic, not the city\'s', () => {
    for (const l of lanes.filter((q) => insideLand(AIRPORT_ISLAND, (q.ax + q.bx) / 2, (q.az + q.bz) / 2))) expect(l.highway).toBe(true);
  });
});

describe('driving to the airport', () => {
  it('drives from Cayo Pilar\'s south street over the drawbridge onto the apron road with no lip, wall or jump', async () => {
    const { initPhysics } = await import('../physics');
    const { Simulation } = await import('../sim');
    const { createVehicle } = await import('../vehicle');
    const { TICK_DT } = await import('../constants');
    const { AIRPORT_APRON_Z } = await import('./isla-larga');
    await initPhysics();
    const s = new Simulation(CITY);
    // Southbound (yaw pi faces +z), in the spur's southbound lane.
    const [x0, z0, yaw] = [AIRPORT_SPUR_X - 2.5, PILAR_ST_SHORE + 8, Math.PI];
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
