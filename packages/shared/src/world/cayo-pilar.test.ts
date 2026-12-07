import { describe, expect, it } from 'vitest';
import { insideLand, polygonDistance, signedArea } from '../index';
import { DEBRIS_SITE, debrisBoxes } from '../debris-field';
import { BEACH_REACH, distanceOut, onLandOrWall } from '../water';
import { CAYO_PILAR, CAYO_PILAR_OUTLINE, CAYO_PILAR_ROADS, PILAR_END_EAST, PILAR_END_WEST, UNDER_DECK } from './cayo-pilar';
import { CITY } from './city';
import { FORT_ISLAND } from './fort-island';
import { TUNNEL_PORTAL_LANDS } from './mudshark-tunnel';

describe('Cayo Pilar', () => {
  it('is a large irregular island half way across, under the highway', () => {
    expect(signedArea(CAYO_PILAR_OUTLINE)).toBeGreaterThan(0);
    // About 700 m by up to 570 m: some 25 hectares, several times Isla Larga.
    expect(signedArea(CAYO_PILAR_OUTLINE) / 2).toBeGreaterThan(240_000);
    expect(CAYO_PILAR.west).toBeGreaterThan(280);
    expect(CAYO_PILAR.east).toBeLessThan(1000);
    // The highway's line runs over its ground from shore to shore.
    for (let x = CAYO_PILAR.west + 15; x < CAYO_PILAR.east - 15; x += 10) expect(insideLand(CAYO_PILAR, x, -9), `x ${x}`).toBe(true);
    for (const [x, z] of [[CAYO_PILAR.west, CAYO_PILAR.north], [CAYO_PILAR.east, CAYO_PILAR.north], [CAYO_PILAR.west, CAYO_PILAR.south], [CAYO_PILAR.east, CAYO_PILAR.south]] as const) {
      expect(insideLand(CAYO_PILAR, x, z)).toBe(false);
    }
  });

  it('keeps a beach and 40 m of water from its neighbours, and its beach off the dive site\'s containers', () => {
    /** Nearest the coast comes to a box. */
    const nearest = (b: { west: number; east: number; north: number; south: number }) =>
      Math.min(...CAYO_PILAR_OUTLINE.map(([x, z]) => Math.hypot(Math.max(b.west - x, 0, x - b.east), Math.max(b.north - z, 0, z - b.south))));
    const isla = CITY.lands.find((l) => l.name === 'Isla Larga')!;
    const airport = CITY.lands.find((l) => l.name === 'Airport island')!;
    const others: [string, { west: number; east: number; north: number; south: number }][] = [
      ['Boomer Key', FORT_ISLAND],
      ...TUNNEL_PORTAL_LANDS.map((l): [string, typeof l] => [l.name, l]),
      // Cayo Sereno (x 330..562, z -534..-406) and Cayo Hierro (x 620..960, z -520..-300), on their own branches.
      ['Cayo Sereno', { west: 330, east: 562, north: -534, south: -406 }],
      ['Cayo Hierro', { west: 620, east: 960, north: -520, south: -300 }],
      ['Airport island', airport],
    ];
    for (const [name, b] of others) expect(nearest(b), name).toBeGreaterThan(BEACH_REACH + 40);
    // Isla Larga is an isle too: both beaches and the water between.
    expect(Math.min(...CAYO_PILAR_OUTLINE.map(([x, z]) => polygonDistance(isla.outline!, x, z)))).toBeGreaterThan(2 * BEACH_REACH + 40);
    // The debris field's whole site stays in the open.
    for (const [x, z] of CAYO_PILAR_OUTLINE) expect(Math.hypot(x - DEBRIS_SITE.x, z - DEBRIS_SITE.z)).toBeGreaterThan(DEBRIS_SITE.radius + BEACH_REACH);
    // ...and every container (some lie past its radius) far enough that the beach's slope doesn't reach under it.
    for (const b of debrisBoxes(CITY.lands)) expect(distanceOut(CAYO_PILAR, b.x, b.z), `${b.x}, ${b.z}`).toBeGreaterThan(48);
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
    // The strip under the deck is open ground on the island, more than half a kilometre of it between the end streets.
    expect(UNDER_DECK.south - UNDER_DECK.north).toBeGreaterThan(30);
    expect(PILAR_END_EAST - PILAR_END_WEST).toBeGreaterThan(550);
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
