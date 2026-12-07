import { describe, expect, it } from 'vitest';
import { AIRLINE_HANGAR_ROW } from './airport-hangars';
import { TERMINAL } from './airport-terminal';
import { AIRPORT_TOWER } from './airport-tower';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_ORIGIN, AIRPORT_RUNWAY, AIRPORT_SPUR_X } from './isla-larga';

const inside = (w: number, e: number, n: number, s: number) => {
  const L = AIRPORT_ISLAND;
  expect(w).toBeGreaterThanOrEqual(L.west);
  expect(e).toBeLessThanOrEqual(L.east);
  expect(n).toBeGreaterThanOrEqual(L.north);
  expect(s).toBeLessThanOrEqual(L.south);
};

describe('the airport origin', () => {
  it('is the island’s north-west corner, and the island keeps its size', () => {
    expect([AIRPORT_ISLAND.west, AIRPORT_ISLAND.north]).toEqual([AIRPORT_ORIGIN.x, AIRPORT_ORIGIN.z]);
    expect(AIRPORT_ISLAND.east - AIRPORT_ISLAND.west).toBe(590);
    expect(AIRPORT_ISLAND.south - AIRPORT_ISLAND.north).toBe(205);
  });

  it('places the runway, roads, hangars, tower and terminal on the island, at fixed offsets from it', () => {
    const R = AIRPORT_RUNWAY;
    inside(R.west, R.east, R.z - R.width / 2, R.z + R.width / 2);
    expect([R.west - AIRPORT_ORIGIN.x, R.east - AIRPORT_ORIGIN.x, R.z - AIRPORT_ORIGIN.z]).toEqual([25, 565, 102]);
    expect([AIRPORT_SPUR_X - AIRPORT_ORIGIN.x, AIRPORT_APRON_Z - AIRPORT_ORIGIN.z]).toEqual([520, 50]);
    const H = AIRLINE_HANGAR_ROW;
    inside(H.west, H.east, H.north, H.south);
    expect(H.west - AIRPORT_ORIGIN.x).toBe(40);
    const t = AIRPORT_TOWER;
    inside(t.x - t.baseX, t.x + t.baseX, t.z - t.baseZ, t.z + t.baseZ);
    expect([t.x - AIRPORT_ORIGIN.x, t.z - AIRPORT_ORIGIN.z]).toEqual([428, 24]);
    inside(TERMINAL.west, TERMINAL.east, TERMINAL.north, TERMINAL.south);
  });
});
