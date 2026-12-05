import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { AIRPORT_RUNWAY, CITY_WITH_BASE } from '../index';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND } from './isla-larga';
import { AIRLINE_HANGAR, AIRLINE_HANGAR_ROW } from './airport-hangars';
import { AIRPORT_TOWER, airportTowerStatics } from './airport-tower';

beforeAll(() => initPhysics());

const layout = CITY_WITH_BASE;
const T = AIRPORT_TOWER;

describe('the airport control tower', () => {
  it('stands on the apron between the hangars and the spur, clear of roads, lamps and vehicles', () => {
    const [w, e, n, s] = [T.x - T.baseX, T.x + T.baseX, T.z - T.baseZ, T.z + T.baseZ];
    expect(w).toBeGreaterThan(AIRLINE_HANGAR_ROW.east + 10);
    expect(n).toBeGreaterThan(AIRPORT_ISLAND.north + 6);
    expect(s).toBeLessThan(AIRPORT_APRON_Z - 5);
    for (const r of layout.roads) {
      const [rw, re, rn, rs] = r.axis === 'ew' ? [r.from, r.to, r.at - r.width / 2, r.at + r.width / 2] : [r.at - r.width / 2, r.at + r.width / 2, r.from, r.to];
      expect(re < w - 2 || rw > e + 2 || rs < n - 2 || rn > s + 2, `road at ${r.at}`).toBe(true);
    }
    const near = (x: number, z: number, pad: number) => x > w - pad && x < e + pad && z > n - pad && z < s + pad;
    for (const l of layout.lamps) expect(near(l.x, l.z, 1)).toBe(false);
    for (const v of layout.vehicles) expect(near(v.x, v.z, 4)).toBe(false);
  });

  it('looks over the hangars to the whole runway from its cab', () => {
    expect(T.shaftTop).toBeGreaterThan(AIRLINE_HANGAR.ridge + 10);
    expect(T.x).toBeGreaterThan(AIRPORT_RUNWAY.west);
    expect(T.x).toBeLessThan(AIRPORT_RUNWAY.east);
    expect(T.cab).toBeGreaterThan(T.shaft);
    expect(T.mastTop).toBeGreaterThan(T.cabTop);
  });

  it('is solid: a walker is stopped by the base, and the cab roof and base roof hold one', () => {
    expect(airportTowerStatics().length).toBe(3);
    const physics = new PhysicsWorld(layout);
    physics.addCharacter(1, T.x, 1, T.z + T.baseZ + 3);
    let at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 80; i++) at = physics.moveCharacter(1, 0, -0.1);
    expect(at.z).toBeGreaterThan(T.z + T.baseZ);
    physics.removeCharacter(1);
    physics.addCharacter(2, T.x, 45, T.z);
    expect(45 - physics.groundBelow(2, 50)!).toBeCloseTo(T.cabTop, 0);
    physics.removeCharacter(2);
    physics.addCharacter(3, T.x + T.baseX - 1, 12, T.z);
    expect(12 - physics.groundBelow(3, 20)!).toBeCloseTo(T.baseTop, 0);
  });
});
