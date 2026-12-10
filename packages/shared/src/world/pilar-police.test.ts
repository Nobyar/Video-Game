import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../physics';
import { BOAT_ID_BASE, Simulation } from '../sim';
import { CITY_WITH_BASE } from './military';
import { SIDEWALK } from './mainland';
import { PILAR_BUILDINGS } from './pilar-buildings';
import { CHEETAH } from '../vehicle';
import { PILAR_POLICE_LOT, POLICE_LOBBY, POLICE_PARKED_CARS, POLICE_STATION, POLICE_YARD, pilarPoliceStatics } from './pilar-police';
import { AIRPORT_PARKED_CARS } from './airport-car-park';

beforeAll(() => initPhysics());

describe("Cayo Pilar's police station", () => {
  it('fills its block inside the sidewalks, and no house or shop stands on it', () => {
    const L = PILAR_POLICE_LOT;
    for (const r of CITY_WITH_BASE.roads) {
      const h = r.width / 2 + SIDEWALK;
      const c = r.axis === 'ew' ? { x0: r.from, x1: r.to, z0: r.at - h, z1: r.at + h } : { x0: r.at - h, x1: r.at + h, z0: r.from, z1: r.to };
      expect(L.west < c.x1 && L.east > c.x0 && L.north < c.z1 && L.south > c.z0, `road at ${r.at}`).toBe(false);
    }
    for (const b of pilarPoliceStatics()) {
      expect(b.x - b.hx).toBeGreaterThanOrEqual(L.west - 1e-9);
      expect(b.x + b.hx).toBeLessThanOrEqual(L.east + 1e-9);
      expect(b.z - b.hz).toBeGreaterThanOrEqual(L.north - 1e-9);
      expect(b.z + b.hz).toBeLessThanOrEqual(L.south + 1e-9);
    }
    for (const b of PILAR_BUILDINGS) expect(b.x + b.w / 2 > L.west && b.x - b.w / 2 < L.east && b.z + b.d / 2 > L.north && b.z - b.d / 2 < L.south, b.id).toBe(false);
    expect(POLICE_LOBBY.height).toBeGreaterThan(POLICE_STATION.height);
  });

  it('parks four cruisers in its yard, clear of its walls, with ids of their own that respawn as police cars', () => {
    const sim = new Simulation(CITY_WITH_BASE);
    sim.spawnVehicles();
    const taken = new Set([...AIRPORT_PARKED_CARS.map((c) => c.id), 40, 41]);
    for (const c of POLICE_PARKED_CARS) {
      expect(c.id).toBeGreaterThan(CITY_WITH_BASE.vehicles.length);
      expect(c.id).toBeLessThan(BOAT_ID_BASE);
      expect(taken.has(c.id)).toBe(false);
      const v = sim.vehicles.get(c.id)!;
      expect(v.police).toBe(true);
      expect(v.occupant ?? 0).toBe(0);
      expect(sim.respawnVehicle(c.id)!.police).toBe(true);
      expect(c.z - CHEETAH.halfLength).toBeGreaterThan(POLICE_YARD.north + 0.5);
      expect(c.z + CHEETAH.halfLength).toBeLessThan(POLICE_YARD.south - 1);
      expect(c.x).toBeGreaterThan(POLICE_YARD.west + 2);
      expect(c.x).toBeLessThan(POLICE_YARD.east - 2);
    }
  });
});
