import { describe, expect, it } from 'vitest';
import { seabedY, WATER_LEVEL } from '../water';
import { CITY, DOCK_LANDS } from './city';
import { dockLadders } from './dock-ladders';
import { insideLand } from './block';
import { ISLA_MARINA_BERTHS, ISLA_MARINA_BOUNDS, ISLA_MARINA_FINGER, ISLA_MARINA_FINGER_Z, ISLA_MARINA_GANGWAY, ISLA_MARINA_LANDS, ISLA_MARINA_SPINE } from './isla-marina';
import { ISLA_LANDING, inland, overlaps, roadBand } from './isla-districts';
import { CROSSING_Z, ISLA_LARGA, ISLA_ROADS } from './isla-larga';
import { ISLA_HOMES } from './isla-homes';

describe("Isla Larga's marina", () => {
  it('is in the layout as piled timber, apart from the East Quay docks the club boats are built round', () => {
    for (const l of ISLA_MARINA_LANDS) {
      expect(CITY.lands).toContain(l);
      expect(l.piled).toBe(true);
      expect(DOCK_LANDS).not.toContain(l);
    }
  });

  it('runs a gangway up onto the beach and the spine and fingers out over water, inside the shelf, clear of the highway', () => {
    // The gangway's land end is on the island's dry ground; its sea end and the spine are over water.
    expect(insideLand(ISLA_LARGA, ISLA_MARINA_GANGWAY.east - 0.5, ISLA_MARINA_GANGWAY.z)).toBe(true);
    expect(inland(ISLA_MARINA_GANGWAY.east - 0.5, ISLA_MARINA_GANGWAY.z)).toBeGreaterThan(6);
    for (const z of [ISLA_MARINA_SPINE.north, ISLA_MARINA_GANGWAY.z, ISLA_MARINA_SPINE.south]) expect(inland(ISLA_MARINA_SPINE.west, z)).toBeLessThan(0);
    // Each berth has water a boat can lie in, and none is past the plateau's drop-off.
    for (const b of ISLA_MARINA_BERTHS) {
      for (const x of [b.west + 2, (b.west + b.east) / 2, b.east - 2]) {
        const floor = seabedY(CITY.lands, x, (b.north + b.south) / 2);
        expect(WATER_LEVEL - floor, `${x}`).toBeGreaterThan(1.5);
        expect(floor, `${x}`).toBeGreaterThan(-20);
      }
    }
    for (const z of ISLA_MARINA_FINGER_Z) expect(seabedY(CITY.lands, ISLA_MARINA_SPINE.west - ISLA_MARINA_FINGER.length, z)).toBeGreaterThan(-20);
    expect(ISLA_MARINA_BERTHS.length).toBeGreaterThanOrEqual(3);
    // North of the highway and its landing, off the homes and streets.
    expect(ISLA_MARINA_BOUNDS.south).toBeLessThan(ISLA_LANDING.north);
    expect(ISLA_MARINA_BOUNDS.south).toBeLessThan(CROSSING_Z - 30);
    for (const h of ISLA_HOMES) expect(overlaps(ISLA_MARINA_BOUNDS, h)).toBe(false);
    for (const r of ISLA_ROADS) expect(overlaps(ISLA_MARINA_BOUNDS, roadBand(r))).toBe(false);
  });

  it('hangs a ladder at every finger tip and none on the beach', () => {
    const ladders = dockLadders(CITY.lands).filter((l) => l.x >= ISLA_MARINA_BOUNDS.west - 1 && l.x <= ISLA_MARINA_BOUNDS.east + 1 && l.z >= ISLA_MARINA_BOUNDS.north - 1 && l.z <= ISLA_MARINA_BOUNDS.south + 1);
    for (const z of ISLA_MARINA_FINGER_Z) expect(ladders.some((l) => Math.abs(l.z - z) < 0.01 && Math.abs(l.x - (ISLA_MARINA_SPINE.west - ISLA_MARINA_FINGER.length)) < 0.01 && l.nx === -1), `${z}`).toBe(true);
    for (const l of ladders) expect(inland(l.x + l.nx * 0.5, l.z + l.nz * 0.5)).toBeLessThan(0);
  });
});
