import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY_WITH_BASE } from '../index';
import { AIRPORT_GROUND_VEHICLES, GROUND_VEHICLE_SIZE, airportGroundVehicleStatics } from './airport-ground-vehicles';
import { AIRLINE_HANGAR, AIRLINE_HANGAR_APRON_SOUTH, AIRPORT_HANGARS } from './airport-hangars';
import { GATE_CROSSING, GATE_SHELTER, GATE_STAND } from './airport-terminal';

beforeAll(() => initPhysics());

describe('airport ground vehicles', () => {
  const statics = airportGroundVehicleStatics();
  const overlaps = (a: { x: number; z: number; hx: number; hz: number }, b: { x: number; z: number; hx: number; hz: number }) =>
    Math.abs(a.x - b.x) < a.hx + b.hx && Math.abs(a.z - b.z) < a.hz + b.hz;

  it('park clear of each other, the boarding shelter, the crossing and the runway', () => {
    expect(statics.length).toBe(AIRPORT_GROUND_VEHICLES.length);
    for (let i = 0; i < statics.length; i++) for (let j = i + 1; j < statics.length; j++) expect(overlaps(statics[i]!, statics[j]!)).toBe(false);
    const shelter = { x: (GATE_SHELTER.west + GATE_SHELTER.east) / 2, z: (GATE_SHELTER.north + GATE_SHELTER.south) / 2, hx: (GATE_SHELTER.east - GATE_SHELTER.west) / 2 + 1, hz: (GATE_SHELTER.south - GATE_SHELTER.north) / 2 + 1 };
    for (const [i, v] of AIRPORT_GROUND_VEHICLES.entries()) {
      const s = statics[i]!;
      expect(overlaps(s, shelter)).toBe(false);
      expect(Math.abs(s.x - GATE_CROSSING.x)).toBeGreaterThan(s.hx + GATE_CROSSING.width / 2);
      if (v.kind === 'pushback') {
        // On the strip in front of a hangar's doors, short of the apron road.
        expect(s.z - s.hz).toBeGreaterThan(AIRLINE_HANGAR.south);
        expect(s.z + s.hz).toBeLessThan(AIRLINE_HANGAR_APRON_SOUTH);
        expect(AIRPORT_HANGARS.some((h) => Math.abs(s.x - h.x) + s.hx < AIRLINE_HANGAR.door / 2)).toBe(true);
      } else {
        // On the stand, 3 m short of the runway's edge (its edge lights stand just inside it).
        expect(s.x - s.hx).toBeGreaterThan(GATE_STAND.west);
        expect(s.x + s.hx).toBeLessThan(GATE_STAND.east);
        expect(s.z - s.hz).toBeGreaterThan(GATE_SHELTER.south);
        expect(s.z + s.hz).toBeLessThan(GATE_STAND.south - 3);
      }
      expect(s.hy * 2).toBe(GROUND_VEHICLE_SIZE[v.kind].height);
    }
  });

  it('are solid to a walker', () => {
    const physics = new PhysicsWorld(CITY_WITH_BASE);
    const fuel = statics[AIRPORT_GROUND_VEHICLES.findIndex((v) => v.kind === 'fuel')]!;
    physics.addCharacter(1, fuel.x, 1, fuel.z - fuel.hz - 3);
    let at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 80; i++) at = physics.moveCharacter(1, 0, 0.1);
    expect(at.z).toBeLessThan(fuel.z - fuel.hz);
  });
});
