import { describe, expect, it } from 'vitest';
import { insideLand, polygonDistance, signedArea } from '../index';
import { DEBRIS_SITE, debrisBoxes } from '../debris-field';
import { BEACH_REACH, distanceOut, onLandOrWall } from '../water';
import { CAYO_PILAR, CAYO_PILAR_OUTLINE, CAYO_PILAR_ROADS, UNDER_DECK } from './cayo-pilar';
import { CITY } from './city';
import { FORT_ISLAND } from './fort-island';
import { TUNNEL_PORTAL_LANDS } from './mudshark-tunnel';

/** Distance between two lands' footprints, counting an isle's beach as part of it (0 if they overlap). */
function gap(a: { west: number; east: number; north: number; south: number }, b: { west: number; east: number; north: number; south: number }): number {
  return Math.hypot(Math.max(a.west - b.east, 0, b.west - a.east), Math.max(a.north - b.south, 0, b.north - a.south));
}

describe('Cayo Pilar', () => {
  it('is an irregular island half way across, under the highway', () => {
    expect(signedArea(CAYO_PILAR_OUTLINE)).toBeGreaterThan(0);
    expect(CAYO_PILAR.west).toBeGreaterThan(315);
    expect(CAYO_PILAR.east).toBeLessThan(900);
    expect(CAYO_PILAR.north).toBeGreaterThan(-190);
    expect(CAYO_PILAR.south).toBeLessThan(172);
    // The highway's line runs over its ground from shore to shore.
    for (let x = CAYO_PILAR.west + 15; x < CAYO_PILAR.east - 15; x += 10) expect(insideLand(CAYO_PILAR, x, -9), `x ${x}`).toBe(true);
    for (const [x, z] of [[CAYO_PILAR.west, CAYO_PILAR.north], [CAYO_PILAR.east, CAYO_PILAR.north], [CAYO_PILAR.west, CAYO_PILAR.south], [CAYO_PILAR.east, CAYO_PILAR.south]] as const) {
      expect(insideLand(CAYO_PILAR, x, z)).toBe(false);
    }
  });

  it('keeps its beach clear of the other islands, the dive site and the naval port', () => {
    // Its beach runs BEACH_REACH out from the coast.
    const reach = { west: CAYO_PILAR.west - BEACH_REACH, east: CAYO_PILAR.east + BEACH_REACH, north: CAYO_PILAR.north - BEACH_REACH, south: CAYO_PILAR.south + BEACH_REACH };
    expect(gap(reach, FORT_ISLAND)).toBeGreaterThan(50);
    for (const l of TUNNEL_PORTAL_LANDS) expect(gap(reach, l)).toBeGreaterThan(50);
    // Cayo Sereno (x 330..562, z -534..-406) and Cayo Hierro (x 620..960, z -520..-300).
    expect(gap(reach, { west: 330, east: 562, north: -534, south: -406 })).toBeGreaterThan(50);
    expect(gap(reach, { west: 620, east: 960, north: -520, south: -300 })).toBeGreaterThan(50);
    // The debris field's whole site stays in the open: the beach's foot is outside it.
    for (const [x, z] of CAYO_PILAR_OUTLINE) expect(Math.hypot(x - DEBRIS_SITE.x, z - DEBRIS_SITE.z)).toBeGreaterThan(DEBRIS_SITE.radius + BEACH_REACH);
    // ...and from every container (some lie past its radius) far enough that the beach's slope doesn't reach under it.
    for (const b of debrisBoxes(CITY.lands)) expect(distanceOut(CAYO_PILAR, b.x, b.z), `${b.x}, ${b.z}`).toBeGreaterThan(48);
    // Isla Larga, further east, is another island across open water.
    const isla = CITY.lands.find((l) => l.name === 'Isla Larga')!;
    expect(isla.west - CAYO_PILAR.east).toBeGreaterThan(150);
  });

  it('has its streets and their sidewalks on its ground, every end a T or a corner', () => {
    for (const r of CAYO_PILAR_ROADS) {
      const [a, b] = [r.at - r.width / 2 - 3, r.at + r.width / 2 + 3];
      for (let t = r.from; t <= r.to; t += 5) {
        for (const o of [a, b]) {
          const [x, z] = r.axis === 'ew' ? [t, o] : [o, t];
          expect(polygonDistance(CAYO_PILAR_OUTLINE, x, z), `${r.axis} ${r.at} at ${t}`).toBeLessThan(-4);
        }
      }
      // Both ends meet another street across it.
      for (const end of [r.from, r.to]) {
        const meets = CAYO_PILAR_ROADS.some((o) => o !== r && o.axis !== r.axis && Math.abs(o.at - end) <= r.width && r.at >= o.from && r.at <= o.to);
        expect(meets, `${r.axis} ${r.at} end ${end}`).toBe(true);
      }
    }
  });

  it('is in the city, with the airport drawbridge landing on its south shore', () => {
    expect(CITY.lands).toContain(CAYO_PILAR);
    for (const r of CAYO_PILAR_ROADS) expect(CITY.roads).toContain(r);
    const bridge = CITY.lands.find((l) => l.name === 'Airport bridge')!;
    expect(insideLand(CAYO_PILAR, (bridge.west + bridge.east) / 2, bridge.north + 1)).toBe(true);
    expect(onLandOrWall(CITY.lands, (bridge.west + bridge.east) / 2, bridge.north + 1)).toBe(true);
    // The strip under the deck is open ground on the island.
    expect(UNDER_DECK.south - UNDER_DECK.north).toBeGreaterThan(30);
  });

  it('carries the highway 10 m up on piers that stand off its streets, with the streets passing under the girder', async () => {
    const { HIGHWAY_PROFILE, girderDepth, landPierColumns, PIER_COLUMN, PILAR_DECK } = await import('./isla-highway');
    const columns = landPierColumns();
    expect(columns.length).toBeGreaterThanOrEqual(14);
    for (const c of columns) {
      expect(insideLand(CAYO_PILAR, c.x, c.z)).toBe(true);
      // Clear of every street and its sidewalks.
      for (const r of CAYO_PILAR_ROADS) {
        const half = r.width / 2 + 3;
        const [u, v] = r.axis === 'ns' ? [c.x, c.z] : [c.z, c.x];
        const off = Math.abs(u - r.at) - (r.axis === 'ns' ? PIER_COLUMN.x : PIER_COLUMN.z) / 2;
        if (v >= r.from - 3 && v <= r.to + 3) expect(off, `column ${c.x}, ${c.z} on ${r.axis} ${r.at}`).toBeGreaterThan(half);
      }
    }
    // Every street that crosses under the deck has a lorry's headroom under the girder, and the camp's strip more.
    for (const r of CAYO_PILAR_ROADS.filter((q) => q.axis === 'ns')) expect(HIGHWAY_PROFILE(r.at) - girderDepth(r.at), `x ${r.at}`).toBeGreaterThan(5.5);
    expect(HIGHWAY_PROFILE((CAYO_PILAR.west + CAYO_PILAR.east) / 2)).toBeCloseTo(PILAR_DECK, 6);
    // A walker can't pass through a column.
    const { initPhysics, PhysicsWorld } = await import('../physics');
    await initPhysics();
    const physics = new PhysicsWorld(CITY);
    const c = columns[0]!;
    const hit = physics.raycast(c.x - 10, 1, c.z, 1, 0, 0, 20);
    expect(hit?.t, 'a ray at chest height meets the column').toBeCloseTo(10 - PIER_COLUMN.x / 2, 1);
    physics.dispose();
  });
});
