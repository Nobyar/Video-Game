import { describe, expect, it } from 'vitest';
import { ISLA_CASINO, ISLA_CASINO_NAMES, ISLA_CASINOS, ISLA_CASINOS_BOUNDS, casinoBox, islaCasinoStatics } from './isla-casinos';
import { BOARDWALK_FIXTURES, promenadeEdgeX } from './isla-boardwalk';
import { ISLA_BUSINESSES } from './isla-businesses';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_EAST_SHORE, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { islaStatics } from './isla-city';
import { ISLA_BEACH_SETS } from './isla-beach';

describe("Isla Larga's boardwalk casinos", () => {
  it('lines up three, each with its own name and height', () => {
    expect(ISLA_CASINOS.map((c) => c.name)).toEqual([...ISLA_CASINO_NAMES]);
    expect(new Set(ISLA_CASINOS.map((c) => c.height)).size).toBe(ISLA_CASINOS.length);
    for (const c of ISLA_CASINOS) {
      expect(c.south - c.north, c.name).toBeGreaterThan(14);
      expect(c.east - c.west, c.name).toBeGreaterThan(18);
    }
  });

  it('builds them on the east shore, off every road, back from the promenade and clear of each other and the rest of the city', () => {
    for (const c of ISLA_CASINOS) {
      expect(c.west >= ISLA_EAST_SHORE.west && c.north >= ISLA_EAST_SHORE.north && c.south <= ISLA_EAST_SHORE.south, c.name).toBe(true);
      for (const r of ISLA_ROADS) expect(overlaps(c, roadBand(r, 3)), `${c.name} on ${r.axis} ${r.at}`).toBe(false);
      for (let z = c.north; z <= c.south; z += 0.5) expect(promenadeEdgeX(z) - c.east, c.name).toBeGreaterThanOrEqual(ISLA_CASINO.front - 1e-6);
      for (const o of ISLA_CASINOS) if (o !== c) expect(overlaps(c, o, ISLA_CASINO.gap - 0.01), `${c.name} and ${o.name}`).toBe(false);
      for (const b of [...ISLA_BUSINESSES, ...ISLA_HOMES]) expect(overlaps(c, b)).toBe(false);
      for (const f of BOARDWALK_FIXTURES) expect(f.x < c.west || f.x > c.east || f.z < c.north || f.z > c.south).toBe(true);
      for (const s of ISLA_BEACH_SETS) expect(s.x < c.west || s.x > c.east || s.z < c.north || s.z > c.south).toBe(true);
    }
  });

  it('gives each a solid box the size of its building, in the island statics', () => {
    const statics = islaStatics();
    for (const c of ISLA_CASINOS) {
      const b = casinoBox(c);
      expect(b.y - b.hy).toBeCloseTo(0, 6);
      expect(b.y + b.hy).toBeCloseTo(c.height, 6);
      expect(statics).toContainEqual(b);
    }
    expect(islaCasinoStatics()).toHaveLength(ISLA_CASINOS.length);
    expect(ISLA_CASINOS_BOUNDS.east - ISLA_CASINOS_BOUNDS.west).toBeGreaterThan(18);
  });
});
