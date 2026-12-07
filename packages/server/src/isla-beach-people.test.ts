import { beforeAll, describe, expect, it } from 'vitest';
import { BEACH_PERSON_RETURN_SECONDS, CITY, initPhysics, ISLA_BEACH_PEOPLE, MAINLAND, PartyAct, TICK_HZ } from '@game/shared';
import { Room } from './room';

beforeAll(() => initPhysics());

describe("Isla Larga's beach people in a room", () => {
  it('posts every beachgoer and lifeguard at their mark, doing their thing', () => {
    const room = new Room(CITY, { peds: 0 });
    room.step();
    const ids = room.islaBeach.ids;
    expect(ids).toHaveLength(ISLA_BEACH_PEOPLE.length);
    const seen = room.snapshotPeds();
    ISLA_BEACH_PEOPLE.forEach((p, i) => {
      const s = seen.find((q) => q.id === ids[i]);
      expect(s, `person ${i}`).toBeDefined();
      expect(Math.hypot(s!.x - p.x, s!.z - p.z)).toBeLessThan(0.05);
      expect(s!.y).toBeCloseTo(p.y, 1);
      if (p.act !== PartyAct.None) expect(s!.act).toBe(p.act);
    });
  });

  it('has none where the layout has no Isla Larga', () => {
    const room = new Room(MAINLAND, { peds: 0 });
    expect(room.islaBeach.ids).toHaveLength(0);
  });

  it('crouches someone frightened, puts them back on their mark after, and replaces someone killed a minute later', () => {
    const room = new Room(CITY, { peds: 0 });
    room.step();
    const i = ISLA_BEACH_PEOPLE.findIndex((p) => p.act === PartyAct.Chat);
    const p = ISLA_BEACH_PEOPLE[i]!;
    const id = room.islaBeach.ids[i]!;
    room.peds.alarm(p.x + 3, p.z, 20, room.tick);
    for (let t = 0; t < TICK_HZ; t++) room.step();
    const scared = room.snapshotPeds().find((q) => q.id === id)!;
    expect(scared.act ?? 0).not.toBe(PartyAct.Chat);
    for (let t = 0; t < 30 * TICK_HZ; t++) room.step();
    const back = room.snapshotPeds().find((q) => q.id === id)!;
    expect(back.act).toBe(PartyAct.Chat);
    expect(Math.hypot(back.x - p.x, back.z - p.z)).toBeLessThan(0.05);
    // Killed: gone from the list, then a new one at the same mark a minute later.
    room.peds.damage(id, 1000, room.tick);
    for (let t = 0; t < TICK_HZ; t++) room.step();
    expect(room.islaBeach.ids[i]).toBe(0);
    for (let t = 0; t < (BEACH_PERSON_RETURN_SECONDS + 1) * TICK_HZ; t++) room.step();
    const fresh = room.islaBeach.ids[i]!;
    expect(fresh).not.toBe(0);
    expect(fresh).not.toBe(id);
    const s = room.snapshotPeds().find((q) => q.id === fresh)!;
    expect(Math.hypot(s.x - p.x, s.z - p.z)).toBeLessThan(0.05);
  }, 60_000);
});
