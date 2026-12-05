import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, ISLAND_PARTY_CENTRE, ISLAND_PEOPLE, MAINLAND, PED_HEALTH, PRIVATE_ISLAND, TICK_DT } from '@game/shared';
import { Room } from './room';
import { IslandCrowd } from './island-crowd';

beforeAll(() => initPhysics());

const SECOND = Math.round(1 / TICK_DT);
const WITH_ISLAND = { ...MAINLAND, lands: [...MAINLAND.lands, PRIVATE_ISLAND] };

describe('Cayo Sereno\'s party', () => {
  it('posts the dancers, the DJ, the bartender and the patrons at their marks, as pedestrians who can be hurt', () => {
    const room = new Room(WITH_ISLAND, { peds: 0 });
    const ids = room.islandCrowd.ids();
    expect(ids).toHaveLength(ISLAND_PEOPLE.length);
    ISLAND_PEOPLE.forEach((person, i) => {
      const p = room.peds.peds.get(ids[i]!)!;
      expect(p, person.role).toBeDefined();
      expect(p).toMatchObject({ x: person.x, z: person.z, y: person.y, health: PED_HEALTH, look: person.look, act: person.act });
    });
  });

  it('brings a killed dancer back at their mark a minute later', () => {
    const room = new Room(WITH_ISLAND, { peds: 0 });
    const id = room.islandCrowd.ids()[0]!;
    room.peds.damage(id, PED_HEALTH, room.tick);
    for (let i = 0; i < 3; i++) room.step();
    expect(room.islandCrowd.ids()[0]).toBe(0);
    for (let i = 0; i < 62 * SECOND; i++) room.step();
    const back = room.islandCrowd.ids()[0]!;
    expect(back).not.toBe(0);
    expect(room.peds.peds.get(back)).toMatchObject({ x: ISLAND_PEOPLE[0]!.x, z: ISLAND_PEOPLE[0]!.z, health: PED_HEALTH });
  });

  it('is sent to players near the party only, and is not in a layout without the island', () => {
    expect(IslandCrowd.sees(ISLAND_PARTY_CENTRE.x + 50, ISLAND_PARTY_CENTRE.z)).toBe(true);
    expect(IslandCrowd.sees(0, 0)).toBe(false);
    const room = new Room(MAINLAND, { peds: 0 });
    expect(room.islandCrowd.ids()).toHaveLength(0);
  });
});
