import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from '../physics';
import { Simulation } from '../sim';
import { createVehicle } from '../vehicle';
import { TICK_DT } from '../constants';
import { hasBarrier } from '../viaduct';
import { CITY } from './city';
import { buildLanes, routableLanes } from './lanes';
import { CAYO_PILAR, PILAR_MIDDLE, PILAR_RAMP, PILAR_RAMP_JOINS } from './cayo-pilar';
import { HIGHWAY_DECK, HIGHWAY_PROFILE, HIGHWAY_WEST } from './isla-highway';
import { insideLand } from './block';
import { PILAR_RAMP_ROADS, PILAR_RAMPS, RAMP_NORTH_Z, RAMP_SOUTH_Z } from './pilar-ramps';

beforeAll(() => initPhysics());

describe('Cayo Pilar\'s ramps', () => {
  it('leave the deck at its height and come down to their street on the ground, never steeper than 7 %', () => {
    for (const r of PILAR_RAMPS) {
      const p = r.viaduct.points;
      const [a, b] = [p[0]!, p.at(-1)!];
      const deckEnd = Math.abs(a.h) > Math.abs(b.h) ? a : b;
      const groundEnd = deckEnd === a ? b : a;
      expect(deckEnd.h, r.viaduct.id).toBeCloseTo(HIGHWAY_PROFILE(deckEnd.x), 6);
      expect(groundEnd.h, r.viaduct.id).toBeLessThan(0.05);
      expect(insideLand(CAYO_PILAR, groundEnd.x, groundEnd.z)).toBe(true);
      // Its ground end is a ramp street's end.
      expect(PILAR_RAMP_ROADS.some((s) => Math.abs(s.from - groundEnd.x) < 0.01 || Math.abs(s.to - groundEnd.x) < 0.01)).toBe(true);
      for (let i = 1; i < p.length; i++) {
        const run = Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z);
        expect(Math.abs(p[i]!.h - p[i - 1]!.h) / run, `${r.viaduct.id} at x ${p[i]!.x.toFixed(0)}`).toBeLessThan(0.07);
      }
      // Alongside the deck, edge to edge.
      expect([RAMP_SOUTH_Z, RAMP_NORTH_Z]).toContain(a.z);
    }
  });

  it('opens the deck\'s barriers only where the ramps run alongside it', () => {
    const at = (x: number) => x - HIGHWAY_WEST;
    for (const side of [-1, 1] as const) {
      for (const j of [PILAR_RAMP_JOINS.west, PILAR_RAMP_JOINS.east]) {
        expect(hasBarrier(HIGHWAY_DECK, side, at((j.from + j.to) / 2))).toBe(false);
        expect(hasBarrier(HIGHWAY_DECK, side, at(j.from - 5))).toBe(true);
        expect(hasBarrier(HIGHWAY_DECK, side, at(j.to + 5))).toBe(true);
        // No sidewalk barrier across the opening either.
        const mid = at((j.from + j.to) / 2);
        expect(HIGHWAY_DECK.dividers!.some((d) => d.offset * side > 0 && d.s0 < mid && d.s1 > mid)).toBe(false);
      }
    }
  });

  it('gives traffic a way off and on both ways, joined to the highway and the island\'s streets', () => {
    const lanes = buildLanes(CITY);
    const ok = routableLanes(lanes);
    const rampLanes = (id: string) => {
      const r = PILAR_RAMPS.find((q) => q.viaduct.id === id)!;
      const xs = r.viaduct.points.map((p) => p.x);
      return lanes.filter((l) => l.highway && l.free && Math.abs(l.az - r.viaduct.points[0]!.z) < 0.5 && l.ax >= Math.min(...xs) - 1 && l.ax <= Math.max(...xs) + 1 && l.dz === 0);
    };
    for (const r of PILAR_RAMPS) {
      const own = rampLanes(r.viaduct.id);
      expect(own.length, r.viaduct.id).toBeGreaterThan(5);
      for (const l of own) expect(ok[l.id], `${r.viaduct.id} lane ${l.id}`).toBe(true);
      // Something turns into its first piece.
      const first = own.reduce((best, l) => ((l.ax - best.ax) * l.dx < 0 ? l : best));
      expect(lanes.some((o) => !own.includes(o) && o.turns.some((t) => t.to === first.id)), r.viaduct.id).toBe(true);
    }
    // The highway's own through lanes still run the whole way, split only at the ramps' nodes.
    const through = lanes.filter((l) => l.highway && !l.free && Math.abs(Math.abs(l.az + 9) - 7.275) < 0.01);
    expect(through.length).toBeGreaterThan(0);
  });

  it('drives off the highway down to the middle avenue, and back up on, with no lip, wall or jump', () => {
    for (const [id, x0, z0, yaw, endX] of [
      ['eb off', PILAR_RAMP_JOINS.west.from + 5, RAMP_SOUTH_Z, -Math.PI / 2, PILAR_MIDDLE - 12],
      ['eb on', PILAR_MIDDLE + PILAR_RAMP.street - 8, RAMP_SOUTH_Z, -Math.PI / 2, PILAR_RAMP_JOINS.east.to - 3],
      ['wb off', PILAR_RAMP_JOINS.east.to - 5, RAMP_NORTH_Z, Math.PI / 2, PILAR_MIDDLE + 12],
      ['wb on', PILAR_MIDDLE - PILAR_RAMP.street + 8, RAMP_NORTH_Z, Math.PI / 2, PILAR_RAMP_JOINS.west.from + 3],
    ] as const) {
      const s = new Simulation(CITY);
      const y0 = s.physics.roadAt(x0, z0, 20);
      s.setVehicle({ ...createVehicle(1, x0, z0, yaw), y: y0, driver: 1 });
      s.setPlayer(1, { x: x0, y: y0, z: z0, vx: 0, vz: 0, yaw, vehicle: 1 });
      const east = Math.sin(-yaw) > 0;
      let worstJerk = 0;
      let worstAir = 0;
      let last = 0;
      for (let i = 0; i < 30 * 30; i++) {
        const v0 = s.vehicles.get(1)!;
        s.applyInput(1, { seq: i + 1, moveX: 0, moveZ: v0.speed < 18 ? -1 : 0, yaw, buttons: 0 }, TICK_DT);
        const v = s.vehicles.get(1)!;
        if (i > 0) worstJerk = Math.max(worstJerk, last - v.speed);
        last = v.speed;
        worstAir = Math.max(worstAir, v.y - s.physics.roadAt(v.x, v.z, v.y));
        expect(Math.abs(v.z - z0), `${id} tick ${i}: off its line at x ${v.x.toFixed(1)}`).toBeLessThan(2.5);
        if (east ? v.x > endX : v.x < endX) break;
      }
      const end = s.vehicles.get(1)!;
      s.dispose();
      expect(east ? end.x > endX : end.x < endX, `${id} reached ${endX}`).toBe(true);
      expect(worstJerk, id).toBeLessThan(1);
      expect(worstAir, id).toBeLessThan(0.3);
      // An entrance ends level with the deck beside its open side, so the car crosses onto it with no step.
      if (id.endsWith('on')) expect(Math.abs(end.y - HIGHWAY_PROFILE(end.x)), `${id} level with the deck`).toBeLessThan(0.3);
    }
  });

  it('stands its columns on the ground clear of the streets, solid to walk into', async () => {
    const { PhysicsWorld } = await import('../physics');
    const { rampColumns, RAMP_COLUMN } = await import('./pilar-ramps');
    const physics = new PhysicsWorld(CITY);
    let n = 0;
    for (const r of PILAR_RAMPS) {
      for (const c of rampColumns(r.viaduct, () => 0)) {
        n++;
        expect(c.top, r.viaduct.id).toBeGreaterThan(1.5);
        // A ray at knee height from 6 m out across the ramp's line meets it.
        const hit = physics.raycast(c.x, 0.6, c.z - 6, 0, 0, 1, 12);
        expect(hit?.t, `${r.viaduct.id} column at ${c.x.toFixed(0)}`).toBeLessThan(6);
      }
    }
    expect(n).toBeGreaterThan(12);
    physics.dispose();
    expect(RAMP_COLUMN).toBeGreaterThan(1);
  });
});
