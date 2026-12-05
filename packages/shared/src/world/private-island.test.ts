import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { beachProfile, carGround, inBay, onLandOrWall, outsideShelf, seabedY, WATER_LEVEL } from '../water';
import { CAVE_NODES, CAVE_MOUTHS } from '../sea-caves';
import { insideLand, polygonDistance, signedArea, type BlockLayout } from '../index';
import { CITY } from './city';
import { CITY_WITH_BASE } from './military';
import { mapPois } from './map';
import { PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE, PRIVATE_ISLAND_OUTLINE } from './private-island';

beforeAll(() => initPhysics());

const world = (): BlockLayout => ({
  bounds: { west: PRIVATE_ISLAND.west, east: PRIVATE_ISLAND.east, north: PRIVATE_ISLAND.north, south: PRIVATE_ISLAND.south },
  lands: [PRIVATE_ISLAND],
  roads: [],
  sidewalk: 3,
  buildings: [],
  spawn: { x: PRIVATE_ISLAND_CENTRE.x, z: PRIVATE_ISLAND_CENTRE.z, yaw: 0 },
  vehicles: [],
  lamps: [],
});

describe('Cayo Sereno, the private island', () => {
  it('has an irregular coast in deep water off the plateau, inside the bay', () => {
    expect(signedArea(PRIVATE_ISLAND_OUTLINE)).toBeGreaterThan(0);
    expect(PRIVATE_ISLAND_OUTLINE.length).toBeGreaterThan(60);
    expect(PRIVATE_ISLAND.east - PRIVATE_ISLAND.west).toBeGreaterThan(130);
    expect(PRIVATE_ISLAND.south - PRIVATE_ISLAND.north).toBeGreaterThan(110);
    expect(insideLand(PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE.x, PRIVATE_ISLAND_CENTRE.z)).toBe(true);
    // Its beach (and the drop past it) stays off the plateau and well inside the bay's walls.
    for (const [x, z] of PRIVATE_ISLAND_OUTLINE) {
      expect(outsideShelf(x, z)).toBeGreaterThan(50);
      expect(inBay(x, z, 60)).toBe(true);
    }
    // Not a box: its bounds' corners are all at sea.
    for (const [x, z] of [[PRIVATE_ISLAND.west, PRIVATE_ISLAND.north], [PRIVATE_ISLAND.east, PRIVATE_ISLAND.north], [PRIVATE_ISLAND.west, PRIVATE_ISLAND.south], [PRIVATE_ISLAND.east, PRIVATE_ISLAND.south]] as const) {
      expect(onLandOrWall([PRIVATE_ISLAND], x, z, 0)).toBe(false);
    }
  });

  it('has no bridge: open water all round it, and no other land within a long swim', () => {
    for (const l of CITY_WITH_BASE.lands) {
      if (l === PRIVATE_ISLAND) continue;
      const gap = Math.max(l.west - PRIVATE_ISLAND.east, PRIVATE_ISLAND.west - l.east, l.north - PRIVATE_ISLAND.south, PRIVATE_ISLAND.north - l.south);
      expect(gap, l.name).toBeGreaterThan(150);
    }
  });

  it('leaves the Blackwater Caves mouths clear of its beach, west of it', () => {
    for (const m of CAVE_MOUTHS) {
      const n = CAVE_NODES[m];
      expect(n.x).toBeLessThan(PRIVATE_ISLAND.west);
      expect(polygonDistance(PRIVATE_ISLAND_OUTLINE, n.x, n.z)).toBeGreaterThan(100);
    }
  });

  it('stands at street level inside its coast and shelves out as a beach all round, in water.ts and in the collider alike', () => {
    const physics = new PhysicsWorld(world());
    const lands = [PRIVATE_ISLAND];
    expect(carGround(lands, PRIVATE_ISLAND_CENTRE.x, PRIVATE_ISLAND_CENTRE.z).y).toBe(0);
    let id = 1;
    for (let k = 0; k < PRIVATE_ISLAND_OUTLINE.length; k += 7) {
      const [ax, az] = PRIVATE_ISLAND_OUTLINE[k]!;
      const [bx, bz] = PRIVATE_ISLAND_OUTLINE[(k + 1) % PRIVATE_ISLAND_OUTLINE.length]!;
      const len = Math.hypot(bx - ax, bz - az);
      const [nx, nz] = [(bz - az) / len, -(bx - ax) / len];
      for (const o of [-15, 3, 8, 14]) {
        const [x, z] = [(ax + bx) / 2 + nx * o, (az + bz) / 2 + nz * o];
        const want = o < 0 ? 0 : beachProfile(Math.max(0, polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z)));
        expect(o < 0 ? carGround(lands, x, z).y : seabedY(lands, x, z)).toBeCloseTo(want, 6);
        physics.addCharacter(id, x, 4, z);
        const drop = physics.groundBelow(id, 30)!;
        expect(Math.abs(4 - drop - want), `${k} ${o}`).toBeLessThan(0.35);
        physics.removeCharacter(id++);
      }
    }
    // Off its beach, the deep sea.
    expect(WATER_LEVEL - seabedY(CITY.lands, PRIVATE_ISLAND.east + 60, PRIVATE_ISLAND_CENTRE.z)).toBeGreaterThan(30);
  });

  it('is in every room and marked on the map', () => {
    expect(CITY_WITH_BASE.lands).toContain(PRIVATE_ISLAND);
    const poi = mapPois(CITY_WITH_BASE).find((p) => p.id === 'private-island');
    expect(poi).toBeDefined();
    expect(insideLand(PRIVATE_ISLAND, poi!.x, poi!.z)).toBe(true);
  });
});
