import { beforeAll, describe, expect, it } from 'vitest';
import { BRIDGE_RISE, bridgeFootprints, bridgeSurface, bridgesOf, rampGrade } from '../bridge';
import { initPhysics, PhysicsWorld } from '../physics';
import { BEACH_REACH, beachProfile, carGround, LAND_REACH, onLandOrWall, seabedY, SHELF_BOUNDS, WATER_LEVEL } from '../water';
import { insideLand, polygonDistance, signedArea, type BlockLayout } from '../index';
import { HIGHWAY_WIDTH } from './isla-highway';
import { CROSSING_Z } from './isla-larga';
import { CITY } from './city';
import { MAINLAND_BOUNDS } from './mainland';
import { CITY_WITH_BASE } from './military';
import { mapPois } from './map';
import { buildLanes, routableLanes } from './lanes';
import { FORT_CENTRE } from './fort-boomer';
import { FORT_BRIDGE, FORT_ISLAND, FORT_ISLAND_OUTLINE, FORT_ROAD, FORT_ROAD_END, FORT_ROAD_Z } from './fort-island';
import { CUL_DE_SAC_RADIUS } from './block';

beforeAll(() => initPhysics());

const world = (): BlockLayout => ({
  bounds: { west: FORT_ISLAND.west, east: FORT_ISLAND.east, north: FORT_ISLAND.north, south: FORT_ISLAND.south },
  lands: [FORT_ISLAND],
  roads: [],
  sidewalk: 3,
  buildings: [],
  spawn: { x: FORT_CENTRE.x, z: FORT_CENTRE.z, yaw: 0 },
  vehicles: [],
  lamps: [],
});

const bridges = bridgesOf(CITY.lands);
const span = bridges.find((b) => b.name === FORT_BRIDGE.name)!;

describe('Boomer Key, the fort island', () => {
  it('has an irregular coast with room for the fort and its moat', () => {
    expect(signedArea(FORT_ISLAND_OUTLINE)).toBeGreaterThan(0);
    expect(FORT_ISLAND_OUTLINE.length).toBeGreaterThan(60);
    expect(FORT_ISLAND.east - FORT_ISLAND.west).toBeGreaterThan(85);
    expect(FORT_ISLAND.south - FORT_ISLAND.north).toBeGreaterThan(115);
    // The fort and its moat reach about 39 m from its middle at their points: a few metres of grass past them.
    expect(insideLand(FORT_ISLAND, FORT_CENTRE.x, FORT_CENTRE.z)).toBe(true);
    expect(-polygonDistance(FORT_ISLAND_OUTLINE, FORT_CENTRE.x, FORT_CENTRE.z)).toBeGreaterThan(41);
    for (const [x, z] of [[FORT_ISLAND.west, FORT_ISLAND.north], [FORT_ISLAND.east, FORT_ISLAND.north], [FORT_ISLAND.east, FORT_ISLAND.south]] as const) {
      expect(onLandOrWall([FORT_ISLAND], x, z, 0)).toBe(false);
    }
  });

  it('stands on the plateau with its beach short of the edge, the highway and the other shores', () => {
    expect(FORT_ISLAND.east + BEACH_REACH).toBeLessThan(SHELF_BOUNDS.east - 3);
    expect(FORT_ISLAND.north - BEACH_REACH).toBeGreaterThan(SHELF_BOUNDS.north + LAND_REACH);
    // Its shore stays north of the highway's deck.
    expect(FORT_ISLAND.south).toBeLessThan(CROSSING_Z - HIGHWAY_WIDTH / 2);
    // A boat's way through between it and Harbor Key's beach, and none of the other lands within its beach's reach.
    for (const l of CITY_WITH_BASE.lands) {
      if (l === FORT_ISLAND || l === FORT_BRIDGE) continue;
      // Nearest the island's coast comes to the land's box.
      const gap = Math.min(...FORT_ISLAND_OUTLINE.map(([x, z]) => Math.hypot(Math.max(l.west - x, 0, x - l.east), Math.max(l.north - z, 0, z - l.south))));
      expect(gap, l.name).toBeGreaterThan(l.name === 'Brickell mainland' ? 85 : 2 * BEACH_REACH);
    }
  });

  it('stands at street level inside its coast and shelves out as a beach all round, in water.ts and in the collider alike', () => {
    const physics = new PhysicsWorld(world());
    const lands = [FORT_ISLAND];
    expect(carGround(lands, FORT_CENTRE.x, FORT_CENTRE.z).y).toBe(0);
    let id = 1;
    for (let k = 0; k < FORT_ISLAND_OUTLINE.length; k += 7) {
      const [ax, az] = FORT_ISLAND_OUTLINE[k]!;
      const [bx, bz] = FORT_ISLAND_OUTLINE[(k + 1) % FORT_ISLAND_OUTLINE.length]!;
      const len = Math.hypot(bx - ax, bz - az);
      const [nx, nz] = [(bz - az) / len, -(bx - ax) / len];
      for (const o of [-6, 3, 8, 14]) {
        const [x, z] = [(ax + bx) / 2 + nx * o, (az + bz) / 2 + nz * o];
        // (Inland the coast can turn back within 6 m at a sharp corner: only check points well inside.)
        if (o < 0 && polygonDistance(FORT_ISLAND_OUTLINE, x, z) > -3) continue;
        const want = o < 0 ? 0 : beachProfile(Math.max(0, polygonDistance(FORT_ISLAND_OUTLINE, x, z)));
        expect(o < 0 ? carGround(lands, x, z).y : seabedY(lands, x, z)).toBeCloseTo(want, 6);
        physics.addCharacter(id, x, 4, z);
        const drop = physics.groundBelow(id, 30)!;
        expect(Math.abs(4 - drop - want), `${k} ${o}`).toBeLessThan(0.35);
        physics.removeCharacter(id++);
      }
    }
    // In the city, the bay floor between it and the plateau's edge.
    expect(WATER_LEVEL - seabedY(CITY.lands, (FORT_ISLAND.east + SHELF_BOUNDS.east) / 2 + 20, FORT_CENTRE.z)).toBeGreaterThan(5);
  });

  it('is joined to the mainland by one east-west drawbridge carrying the north street, no steeper than the others', () => {
    expect(bridges.filter((b) => b.name === FORT_BRIDGE.name)).toHaveLength(1);
    expect(span.axis).toBe('ew');
    expect(FORT_BRIDGE.west).toBe(MAINLAND_BOUNDS.east);
    expect(FORT_BRIDGE.east).toBe(FORT_ISLAND.west);
    expect(span.x).toBe(FORT_ROAD_Z);
    expect(span.width).toBe(20);
    expect(rampGrade(span)).toBeLessThan(0.086);
    // The island's shore runs straight across the bridge's end, so its deck lands on grass, not beach.
    for (let z = FORT_BRIDGE.north; z <= FORT_BRIDGE.south; z += 1) expect(insideLand(FORT_ISLAND, FORT_BRIDGE.east + 0.3, z), `${z}`).toBe(true);
    // Street level at both ends, the crest at mid-span.
    expect(bridgeSurface(bridges, FORT_BRIDGE.west + 0.01, FORT_ROAD_Z)!.h).toBeCloseTo(0, 3);
    expect(bridgeSurface(bridges, FORT_BRIDGE.east - 0.01, FORT_ROAD_Z)!.h).toBeCloseTo(0, 3);
    expect(bridgeSurface(bridges, (FORT_BRIDGE.west + FORT_BRIDGE.east) / 2, FORT_ROAD_Z)!.h).toBe(BRIDGE_RISE);
    for (const f of bridgeFootprints(span)) {
      expect(f.x0).toBeGreaterThan(FORT_BRIDGE.west);
      expect(f.x1).toBeLessThan(FORT_BRIDGE.east);
    }
  });

  it('carries the road over the bridge to a turning circle on the island, which city traffic leaves alone', () => {
    expect(CITY.roads).toContain(FORT_ROAD);
    const circle = FORT_ROAD_END - CUL_DE_SAC_RADIUS;
    expect(insideLand(FORT_ISLAND, circle, FORT_ROAD_Z)).toBe(true);
    // The circle and its pavement are on the grass.
    expect(-polygonDistance(FORT_ISLAND_OUTLINE, circle, FORT_ROAD_Z)).toBeGreaterThan(CUL_DE_SAC_RADIUS + CITY.sidewalk);
    expect(-polygonDistance(FORT_ISLAND_OUTLINE, FORT_ISLAND.west + 20, FORT_ROAD_Z)).toBeGreaterThan(FORT_ROAD.width / 2 + CITY.sidewalk);
    // A dead end: traffic keeps to the mainland's loop and never turns out over the bridge.
    const lanes = buildLanes(CITY);
    const ok = routableLanes(lanes);
    const out = lanes.filter((l) => l.dx > 0.9 && l.bx > FORT_BRIDGE.west && l.ax < FORT_ISLAND.east && Math.abs(l.az - FORT_ROAD_Z) < 6);
    expect(out.length).toBeGreaterThan(0);
    for (const l of out) expect(ok[l.id]).toBe(false);
  });

  it('is in every room and marked on the map', () => {
    expect(CITY_WITH_BASE.lands).toContain(FORT_ISLAND);
    const poi = mapPois(CITY_WITH_BASE).find((p) => p.id === 'fort-boomer');
    expect(poi).toBeDefined();
    expect(insideLand(FORT_ISLAND, poi!.x, poi!.z)).toBe(true);
  });
});
