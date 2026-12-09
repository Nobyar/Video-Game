import { describe, expect, it } from 'vitest';
import { PartyAct } from '../leisure/club-party';
import { loungerAt, LOUNGER } from '../leisure/beach';
import { ISLA_BEACH_PEOPLE } from './isla-beach-people';
import { ISLA_BEACH_SETS, LIFEGUARD_STAND, LIFEGUARD_STANDS } from './isla-beach';
import { inland } from './isla-districts';

describe("Isla Larga's beach people", () => {
  it('puts beachgoers on the sand by the sets and a lifeguard on every stand', () => {
    const goers = ISLA_BEACH_PEOPLE.filter((p) => p.role === 'beachgoer');
    const guards = ISLA_BEACH_PEOPLE.filter((p) => p.role === 'lifeguard');
    expect(goers.length).toBeGreaterThanOrEqual(8);
    expect(guards).toHaveLength(LIFEGUARD_STANDS.length);
    for (const p of goers) {
      expect(p.y).toBe(0);
      // On the beach: inland of the water's edge and within the sand (plus the slope's top).
      expect(inland(p.x, p.z), `${p.x} ${p.z}`).toBeGreaterThan(-1);
      expect(inland(p.x, p.z)).toBeLessThan(9);
      expect([PartyAct.Chat, PartyAct.Drink]).toContain(p.act);
      // Clear of every lounger's footprint and umbrella pole.
      for (const s of ISLA_BEACH_SETS) {
        expect(Math.hypot(p.x - s.x, p.z - s.z)).toBeGreaterThan(0.5);
        for (const i of [0, 1]) {
          const l = loungerAt(s, i);
          const [c, sn] = [Math.cos(l.yaw), Math.sin(l.yaw)];
          const [dx, dz] = [p.x - l.x, p.z - l.z];
          const along = dx * c - dz * sn;
          const across = dx * sn + dz * c;
          expect(Math.abs(along) > LOUNGER.length / 2 + 0.2 || Math.abs(across) > LOUNGER.width / 2 + 0.2, `${p.x} ${p.z}`).toBe(true);
        }
      }
    }
    // The chatting ones come in twos, facing each other.
    const chat = goers.filter((p) => p.act === PartyAct.Chat);
    expect(chat.length % 2).toBe(0);
    for (let i = 0; i < chat.length; i += 2) {
      const [a, b] = [chat[i]!, chat[i + 1]!];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(1.6);
      // Yaw 0 faces -Z: a's facing points at b.
      expect(-Math.sin(a.yaw) * (b.x - a.x) + -Math.cos(a.yaw) * (b.z - a.z)).toBeGreaterThan(0);
    }
    guards.forEach((g, i) => {
      const s = LIFEGUARD_STANDS[i]!;
      expect(g.y).toBeCloseTo(LIFEGUARD_STAND.deck, 0);
      // On the deck in front of the hut, looking out to sea (the stand's front).
      const [fx, fz] = [Math.cos(s.yaw), -Math.sin(s.yaw)];
      expect((g.x - s.x) * fx + (g.z - s.z) * fz).toBeGreaterThan(LIFEGUARD_STAND.depth / 2);
      expect(-Math.sin(g.yaw) * fx + -Math.cos(g.yaw) * fz).toBeGreaterThan(0.99);
    });
  });
});
