import { describe, expect, it } from 'vitest';
import { LOUNGER } from '../leisure/beach';
import { ISLA_RESORT, ISLA_RESORT_NAMES, ISLA_RESORTS, ISLA_RESORTS_BOUNDS, islaResortStatics, resortHeight, resortTowerBox, resortWallBoxes } from './isla-resorts';
import { ISLA_CASINOS } from './isla-casinos';
import { BOARDWALK_FIXTURES, promenadeEdgeX } from './isla-boardwalk';
import { ISLA_BUSINESSES } from './isla-businesses';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_SPORTS_BOUNDS } from './isla-sports';
import { ISLA_EAST_SHORE, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { islaStatics } from './isla-city';
import { ISLA_BEACH_SETS } from './isla-beach';

const inside = (p: { x: number; z: number }, a: { west: number; east: number; north: number; south: number }) => p.x >= a.west && p.x <= a.east && p.z >= a.north && p.z <= a.south;

describe("Isla Larga's beach resorts", () => {
  it('builds two named hotels of different heights', () => {
    expect(ISLA_RESORTS.map((r) => r.name)).toEqual([...ISLA_RESORT_NAMES]);
    expect(new Set(ISLA_RESORTS.map(resortHeight)).size).toBe(ISLA_RESORTS.length);
    for (const r of ISLA_RESORTS) expect(resortHeight(r)).toBeGreaterThan(20);
  });

  it('puts them on the east shore south of the casinos, the boulevard\'s end left open, clear of roads, the promenade and the rest of the city', () => {
    const boulevard = ISLA_ROADS.find((r) => r.axis === 'ew' && r.width > 20)!;
    for (const r of ISLA_RESORTS) {
      expect(r.west >= ISLA_EAST_SHORE.west && r.north >= ISLA_EAST_SHORE.north && r.south <= ISLA_EAST_SHORE.south, r.name).toBe(true);
      expect(r.north, r.name).toBeGreaterThan(boulevard.at + boulevard.width / 2 + 3);
      for (const road of ISLA_ROADS) expect(overlaps(r, roadBand(road, 3)), `${r.name} on ${road.axis} ${road.at}`).toBe(false);
      for (let z = r.north; z <= r.south; z += 0.5) expect(promenadeEdgeX(z) - r.east, r.name).toBeGreaterThanOrEqual(ISLA_RESORT.front - 1e-6);
      for (const o of ISLA_RESORTS) if (o !== r) expect(overlaps(r, o, ISLA_RESORT.gap - 0.01)).toBe(false);
      for (const o of [...ISLA_CASINOS, ...ISLA_BUSINESSES, ...ISLA_HOMES]) expect(overlaps(r, o)).toBe(false);
      expect(overlaps(r, ISLA_SPORTS_BOUNDS)).toBe(false);
      for (const f of BOARDWALK_FIXTURES) expect(inside(f, r)).toBe(false);
      for (const s of ISLA_BEACH_SETS) expect(inside(s, r)).toBe(false);
    }
  });

  it('fits a pool in each deck, loungers between it and the front wall, none in the gate', () => {
    for (const r of ISLA_RESORTS) {
      const p = r.pool;
      expect(p.west).toBeGreaterThan(r.towerEast);
      expect(p.east - p.west, r.name).toBeGreaterThanOrEqual(3.5);
      expect(p.south - p.north, r.name).toBeGreaterThan(15);
      expect(r.loungers.length, r.name).toBeGreaterThanOrEqual(8);
      const mid = (r.north + r.south) / 2;
      for (const l of r.loungers) {
        expect(l.x - LOUNGER.length / 2).toBeGreaterThan(p.east);
        expect(l.x + LOUNGER.length / 2).toBeLessThan(r.east - ISLA_RESORT.thick);
        expect(Math.abs(l.z - mid) + LOUNGER.width / 2, r.name).toBeGreaterThan(ISLA_RESORT.gate / 2);
        expect(l.z > r.north && l.z < r.south).toBe(true);
      }
    }
  });

  it('makes the tower and the deck walls solid, with the gate open, in the island statics', () => {
    const statics = islaStatics();
    for (const r of ISLA_RESORTS) {
      const tower = resortTowerBox(r);
      expect(tower.y + tower.hy).toBeCloseTo(resortHeight(r), 6);
      expect(tower.x + tower.hx).toBeCloseTo(r.towerEast, 6);
      expect(statics).toContainEqual(tower);
      const walls = resortWallBoxes(r);
      for (const w of walls) expect(statics).toContainEqual(w);
      // Nothing solid across the gate's middle, on the deck's front line.
      const mid = (r.north + r.south) / 2;
      const front = r.east - ISLA_RESORT.thick / 2;
      for (const w of walls) expect(Math.abs(w.x - front) < w.hx + 0.01 && Math.abs(w.z - mid) < w.hz + ISLA_RESORT.gate / 2 - 0.01).toBe(false);
    }
    expect(islaResortStatics()).toHaveLength(ISLA_RESORTS.length * 5);
    expect(ISLA_RESORTS_BOUNDS.south).toBeLessThanOrEqual(ISLA_EAST_SHORE.south);
  });
});
