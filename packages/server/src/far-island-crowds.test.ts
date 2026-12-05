import { beforeAll, describe, expect, it } from 'vitest';
import { CITY, CROSSING_ROADS, initPhysics, onFarIsland } from '@game/shared';
import { Room } from './room';
import { TRAFFIC_COUNT, trafficFor } from './traffic';

beforeAll(() => initPhysics());

describe('the far islands (Isla Larga, 4.5 km out)', () => {
  it("don't take the city's traffic or its people: everyone starts in the city", () => {
    // Isla Larga's streets added 11 cars to the count, all spread out there where nobody was.
    expect(TRAFFIC_COUNT).toBe(trafficFor({ ...CITY, roads: CITY.roads.filter((r) => !CROSSING_ROADS.includes(r)) }));
    const room = new Room(CITY, { traffic: TRAFFIC_COUNT, seed: 7 });
    let cars = 0;
    for (const id of room.traffic.drivers.keys()) {
      const v = room.sim.vehicles.get(id)!;
      expect(onFarIsland(CITY, v.x, v.z), `car ${id} at ${v.x}, ${v.z}`).toBe(false);
      cars++;
    }
    expect(cars).toBe(TRAFFIC_COUNT);
    let people = 0;
    // Cayo Sereno's party is posted at its marks on purpose (island-crowd.ts): the street's people are what's checked.
    const party = new Set(room.islandCrowd.present());
    expect(party.size).toBeGreaterThan(0);
    for (const p of room.peds.peds.values()) {
      if (party.has(p.id)) continue;
      expect(onFarIsland(CITY, p.x, p.z), `person at ${p.x}, ${p.z}`).toBe(false);
      people++;
    }
    expect(people).toBeGreaterThan(10);
    room.dispose();
  });
});
