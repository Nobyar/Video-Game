import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { BEACH_REACH, beachGround, beachProfile, carGround, inBay, onLandOrWall, outsideShelf, seabedY, WATER_LEVEL } from '../water';
import { CAVE_NODES, CAVE_MOUTHS } from '../sea-caves';
import { insideLand, polygonDistance, signedArea, type BlockLayout } from '../index';
import { CITY } from './city';
import { CITY_WITH_BASE } from './military';
import { mapPois } from './map';
import { seabedOutcrops } from '../seabed-outcrops';
import { PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE, PRIVATE_ISLAND_OUTLINE, RESIDENTS_BERTHS, RESIDENTS_DOCK, RESIDENTS_DOCK_LANDS, CART_PATHS, CART_PATH_WIDTH, CART_RING_RADIUS, COURTYARD, BEACH_HOUSES, BEACH_HOUSE_EAVE, beachHouseDeck, CART_GARAGE, privateIslandStatics, HOUSE_POOLS, HOUSE_POOL_RIM, HOUSE_POOL_SURFACE, housePoolFloor, GARDEN, GARDEN_PALMS, GARDEN_BENCHES, gardenStatics, gardenHedges, MAIN_BUILDING, MAIN_ROOF, MAIN_STAIR, MAIN_LANDING, mainBuildingStatics, ISLAND_STAGE, ISLAND_DANCE_FLOOR, ISLAND_DJ, danceStageStatics, HOUSE_POOL_RIM as RIM, ISLAND_BAR, islandFloor, ISLAND_CASINO, ISLAND_CASINO_DOOR, islandCasinoStatics, inIslandCasino, ISLAND_CASINO_VENUE, islandCasinoTableStatics, YACHT_PIER, YACHT_PIER_LANDS, SUPERYACHT, SUPERYACHT_Z, YACHT_GANGWAY, YACHT_STAIR, superyachtStatics, PRIVATE_ISLAND_LANDS } from './private-island';
import { ISLAND_PEOPLE } from './private-island-people';
import { PartyAct } from '../leisure/club-party';
import { palmTrees } from './trees';
import { isleField, ISLE_FIELD_STEP } from '../viaduct-physics';
import { poolAt } from '../pools';
import { SEAWALL_OPENINGS, shoreEdges } from './block';
import { DOCK_LANDS } from './city';
import { dockLadders } from './dock-ladders';
import { boatSpec, VehicleModel } from '../boat';
import { BLACKJACK_DEALER, BLACKJACK_SEATS, ROULETTE_REACH, ROULETTE_TABLE } from '../casino/geometry';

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
      if (l === PRIVATE_ISLAND || RESIDENTS_DOCK_LANDS.includes(l) || YACHT_PIER_LANDS.includes(l)) continue;
      const gap = Math.max(l.west - PRIVATE_ISLAND.east, PRIVATE_ISLAND.west - l.east, l.north - PRIVATE_ISLAND.south, PRIVATE_ISLAND.north - l.south);
      expect(gap, l.name).toBeGreaterThan(150);
    }
  });

  it('leaves the Blackwater Caves mouths clear of its beach, west of it, the east one looking across at it', () => {
    for (const m of CAVE_MOUTHS) {
      const n = CAVE_NODES[m];
      expect(n.x).toBeLessThan(PRIVATE_ISLAND.west);
      // Past the beach and its collider's apron, in water deep enough to swim out of the mouth (no beach over it).
      expect(polygonDistance(PRIVATE_ISLAND_OUTLINE, n.x, n.z) - n.r, m).toBeGreaterThan(BEACH_REACH + 2);
      expect(seabedY(CITY.lands, n.x, n.z), m).toBeLessThan(n.y - n.r);
    }
    // The east mouth faces the island across the deep, within an easy swim.
    expect(polygonDistance(PRIVATE_ISLAND_OUTLINE, CAVE_NODES.mouthE.x, CAVE_NODES.mouthE.z)).toBeLessThan(60);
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
        // (Not under one of the island's buildings, whose roof would catch the walker.)
        if (privateIslandStatics().some((b) => Math.abs(x - b.x) < b.hx + 0.5 && Math.abs(z - b.z) < b.hz + 0.5)) continue;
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

  it('leaves the seabed\'s outcrops where they were, bar the ones its beach covers', () => {
    // (Laid out with the island, every rock after it moved: 50k more triangles in Lantern Point's Low views.)
    const without = CITY.lands.filter((l) => !PRIVATE_ISLAND_LANDS.includes(l));
    const before = seabedOutcrops(without);
    const after = seabedOutcrops(CITY.lands);
    const key = (r: { x: number; z: number }) => `${r.x.toFixed(4)},${r.z.toFixed(4)}`;
    const kept = new Set(after.rocks.map(key));
    for (const r of before.rocks) {
      // Near the island or anything built off it (a dock's shelf changes the seabed round it too).
      const near = PRIVATE_ISLAND_LANDS.some((l) => Math.max(l.west - r.x, r.x - l.east, l.north - r.z, r.z - l.south) < 60);
      if (!near) expect(kept.has(key(r)), key(r)).toBe(true);
    }
    expect(after.rocks.length).toBeLessThanOrEqual(before.rocks.length);
    for (const r of after.rocks) expect(onLandOrWall([PRIVATE_ISLAND], r.x, r.z, 14)).toBe(false);
  });

  it('has a residents\' dock walked onto straight from the grass, with no seawall where it meets the island', () => {
    const lands = CITY_WITH_BASE.lands;
    for (const d of RESIDENTS_DOCK_LANDS) {
      expect(lands).toContain(d);
      expect(DOCK_LANDS).toContain(d);
    }
    // The walk starts inside the coast and reaches past the beach's shallows.
    expect(insideLand(PRIVATE_ISLAND, (RESIDENTS_DOCK.walkWest + RESIDENTS_DOCK.walkEast) / 2, RESIDENTS_DOCK.landward + 0.5)).toBe(true);
    expect(insideLand(PRIVATE_ISLAND, (RESIDENTS_DOCK.walkWest + RESIDENTS_DOCK.walkEast) / 2, RESIDENTS_DOCK.headNorth)).toBe(false);
    // No shore edge (a seawall and its rail) runs inside the island's coast: the walk's landward end and sides there are open.
    for (const e of shoreEdges(lands)) {
      for (let t = e.from + 0.3; t < e.to - 0.3; t += 0.5) {
        const [x, z] = e.axis === 'x' ? [t, e.at + e.out * 0.02] : [e.at + e.out * 0.02, t];
        expect(insideLand(PRIVATE_ISLAND, x, z), `${e.axis} ${e.at} ${t}`).toBe(false);
      }
    }
    // A ladder up from the water at the head.
    expect(dockLadders(lands).some((l) => l.z >= RESIDENTS_DOCK.headNorth && l.z <= RESIDENTS_DOCK.headSouth)).toBe(true);
  });

  it('moors the residents\' boats and jet skis in water deep enough, clear of the timber and each other', () => {
    const lands = CITY_WITH_BASE.lands;
    const models = RESIDENTS_BERTHS.map((b) => b.model);
    expect(models.filter((m) => m === VehicleModel.JetSki)).toHaveLength(2);
    expect(models.filter((m) => m !== VehicleModel.JetSki).length).toBeGreaterThanOrEqual(3);
    for (const b of RESIDENTS_BERTHS) {
      expect(CITY_WITH_BASE.boats).toContain(b);
      const spec = boatSpec({ model: b.model! });
      // The hull's footprint (its corners and middle) is all on open water at least 1.5 m deep.
      const [fx, fz] = [-Math.sin(b.yaw), -Math.cos(b.yaw)];
      for (const [a, c] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
        const x = b.x + fx * spec.halfLength * a + fz * spec.halfWidth * c * 0.9;
        const z = b.z + fz * spec.halfLength * a - fx * spec.halfWidth * c * 0.9;
        expect(onLandOrWall(lands, x, z, 0), `${b.model} ${x} ${z}`).toBe(false);
        expect(WATER_LEVEL - seabedY(lands, x, z), `${b.model} ${x} ${z}`).toBeGreaterThan(1.5);
      }
      for (const o of RESIDENTS_BERTHS) if (o !== b) expect(Math.hypot(o.x - b.x, o.z - b.z)).toBeGreaterThan(boatSpec({ model: b.model! }).halfWidth + boatSpec({ model: o.model! }).halfWidth + 0.5);
    }
  });

  it('lays its cart paths on the grass, clear of the dry sand, and joins them up', () => {
    // The ring round the courtyard, and every other path starts on another path (no cart path off on its own).
    const ring = CART_PATHS[0]!;
    expect(ring.loop).toBe(true);
    for (const [x, z] of ring.points) expect(Math.hypot(x - COURTYARD.x, z - COURTYARD.z)).toBeCloseTo(CART_RING_RADIUS, 6);
    const onPath = (x: number, z: number, self: number) =>
      CART_PATHS.some((p, k) => {
        if (k === self) return false;
        const pts = p.loop ? [...p.points, p.points[0]!] : p.points;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, az] = pts[i]!;
          const [bx, bz] = pts[i + 1]!;
          const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
          if (Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)) < CART_PATH_WIDTH / 2) return true;
        }
        return false;
      });
    CART_PATHS.forEach((p, k) => {
      if (k > 0) expect(onPath(p.points[0]![0], p.points[0]![1], k), `path ${k}`).toBe(true);
      // Every point is on the grass: at least the dry sand's 9 m in from the coast (the dock spoke's end at the walk aside).
      p.points.forEach(([x, z], i) => {
        const dockEnd = k === 1 && i === p.points.length - 1;
        expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z), `path ${k} point ${i}`).toBeGreaterThan(dockEnd ? 0 : 10);
      });
    });
    // The dock path ends on the walk.
    const end = CART_PATHS[1]!.points.at(-1)!;
    expect(end[0]).toBeGreaterThan(RESIDENTS_DOCK.walkWest);
    expect(end[0]).toBeLessThan(RESIDENTS_DOCK.walkEast);
  });

  it('stands its beach houses on the grass, facing the sea, clear of the paths, the garage and each other', () => {
    const coast = (x: number, z: number) => -polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z);
    const corners = (x0: number, x1: number, z0: number, z1: number) => [[x0, z0], [x1, z0], [x0, z1], [x1, z1]] as const;
    const boxes = BEACH_HOUSES.map((h) => {
      const [dx0, dx1, dz0, dz1] = beachHouseDeck(h);
      const e = BEACH_HOUSE_EAVE;
      return { h, x0: Math.min(h.x - h.w / 2 - e, dx0), x1: Math.max(h.x + h.w / 2 + e, dx1), z0: Math.min(h.z - h.d / 2 - e, dz0), z1: Math.max(h.z + h.d / 2 + e, dz1) };
    });
    for (const { h, x0, x1, z0, z1 } of boxes) {
      // The house itself on the grass (the dry sand is 9 m wide); its deck may run onto the sand but stays ashore.
      for (const [x, z] of corners(h.x - h.w / 2, h.x + h.w / 2, h.z - h.d / 2, h.z + h.d / 2)) expect(coast(x, z), h.id).toBeGreaterThan(9.5);
      for (const [x, z] of corners(x0, x1, z0, z1)) expect(coast(x, z), h.id).toBeGreaterThan(5);
      // Its front is the side nearest the sea.
      const [dx0, dx1, dz0, dz1] = beachHouseDeck(h);
      const back = { x: 2 * h.x - (dx0 + dx1) / 2, z: 2 * h.z - (dz0 + dz1) / 2 };
      expect(coast((dx0 + dx1) / 2, (dz0 + dz1) / 2), h.id).toBeLessThan(coast(back.x, back.z));
      // No path runs through it or its deck.
      for (const p of CART_PATHS) {
        const pts = p.loop ? [...p.points, p.points[0]!] : p.points;
        for (let i = 0; i + 1 < pts.length; i++) {
          for (let t = 0; t <= 1; t += 0.05) {
            const x = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t;
            const z = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t;
            const inside = x > x0 - CART_PATH_WIDTH / 2 && x < x1 + CART_PATH_WIDTH / 2 && z > z0 - CART_PATH_WIDTH / 2 && z < z1 + CART_PATH_WIDTH / 2;
            expect(inside, `${h.id} path`).toBe(false);
          }
        }
      }
      const g = CART_GARAGE;
      expect(x1 < g.west - 2 || x0 > g.east + 2 || z1 < g.north - 2 || z0 > g.south + 2, `${h.id} garage`).toBe(true);
    }
    for (const a of boxes) for (const b of boxes) if (a !== b) expect(a.x1 < b.x0 || b.x1 < a.x0 || a.z1 < b.z0 || b.z1 < a.z0, `${a.h.id} ${b.h.id}`).toBe(true);
  });

  it('sinks four houses\' pools into the grass beside them, sheer-sided on the heightfield\'s grid, clear of houses and paths', () => {
    expect(HOUSE_POOLS).toHaveLength(4);
    const f = isleField(PRIVATE_ISLAND);
    const x0 = f.cx - f.sizeX / 2;
    const z0 = f.cz - f.sizeZ / 2;
    const height = (i: number, j: number) => f.heights[i * f.cols + j]!;
    for (const p of HOUSE_POOLS) {
      expect(BEACH_HOUSES.some((h) => h.id === p.house)).toBe(true);
      // Edges on grid lines.
      for (const v of [p.west - x0, p.east - x0]) expect(Math.abs(v / ISLE_FIELD_STEP - Math.round(v / ISLE_FIELD_STEP))).toBeLessThan(1e-6);
      for (const v of [p.north - z0, p.south - z0]) expect(Math.abs(v / ISLE_FIELD_STEP - Math.round(v / ISLE_FIELD_STEP))).toBeLessThan(1e-6);
      // The field is at the pit's floor on and inside its edges, and back at the grass one step out.
      const [i0, i1] = [Math.round((p.west - x0) / ISLE_FIELD_STEP), Math.round((p.east - x0) / ISLE_FIELD_STEP)];
      const [j0, j1] = [Math.round((p.north - z0) / ISLE_FIELD_STEP), Math.round((p.south - z0) / ISLE_FIELD_STEP)];
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) expect(height(i, j)).toBe(Math.fround(p.floor));
      for (let i = i0; i <= i1; i++) expect([height(i, j0 - 1), height(i, j1 + 1)]).toEqual([0, 0]);
      // The water inside the grass (the dry sand is 9 m wide), its rim ashore.
      const r = HOUSE_POOL_RIM;
      for (const [x, z] of [[p.west, p.north], [p.east, p.north], [p.west, p.south], [p.east, p.south]] as const) expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z), p.house).toBeGreaterThan(9.5);
      for (const [x, z] of [[p.west - r, p.north - r], [p.east + r, p.north - r], [p.west - r, p.south + r], [p.east + r, p.south + r]] as const) expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z), p.house).toBeGreaterThan(5);
      // Nothing stands in it or its rim.
      const [rx0, rx1, rz0, rz1] = [p.west - r, p.east + r, p.north - r, p.south + r];
      for (const h of BEACH_HOUSES) expect(h.x + h.w / 2 <= rx0 || h.x - h.w / 2 >= rx1 || h.z + h.d / 2 <= rz0 || h.z - h.d / 2 >= rz1, `${p.house} ${h.id}`).toBe(true);
      for (const path of CART_PATHS) {
        const pts = path.loop ? [...path.points, path.points[0]!] : path.points;
        for (let i = 0; i + 1 < pts.length; i++)
          for (let t = 0; t <= 1; t += 0.02) {
            const x = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t;
            const z = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t;
            expect(x > rx0 - CART_PATH_WIDTH / 2 && x < rx1 + CART_PATH_WIDTH / 2 && z > rz0 - CART_PATH_WIDTH / 2 && z < rz1 + CART_PATH_WIDTH / 2, p.house).toBe(false);
          }
      }
      // A swimming pool: water over a floor that steps down to the deep end.
      const [mx, mz] = [(p.west + p.east) / 2, (p.north + p.south) / 2];
      expect(poolAt(mx, mz)?.surface).toBe(HOUSE_POOL_SURFACE);
      expect(housePoolFloor(p, mx, mz)).toBe(p.floor);
    }
  });

  it('lets a walker stand on a pool\'s rim and sink to its floor in the middle, in the collider', () => {
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND] });
    const p = HOUSE_POOLS[0]!;
    physics.addCharacter(1, (p.west + p.east) / 2, 3, (p.north + p.south) / 2);
    expect(3 - physics.groundBelow(1, 10)!).toBeCloseTo(p.floor, 1);
    physics.removeCharacter(1);
    physics.addCharacter(2, p.west - HOUSE_POOL_RIM / 2, 3, (p.north + p.south) / 2);
    expect(3 - physics.groundBelow(2, 10)!).toBeCloseTo(0.06, 1);
  });
  it('lays a garden in the ring: a fountain, benches and a hedge with a gap for every spoke, palms on the grass round it', () => {
    const fromCentre = (x: number, z: number) => Math.hypot(x - COURTYARD.x, z - COURTYARD.z);
    // Everything solid stays inside the courtyard, well clear of the ring's paving.
    for (const b of gardenStatics()) expect(fromCentre(b.x, b.z) + Math.hypot(b.hx, b.hz)).toBeLessThan(COURTYARD.r);
    // Every spoke that leaves the ring inward lines up with a hedge gap: walk it to the fountain without touching a hedge.
    const hedges = gardenHedges();
    const inHedge = (x: number, z: number, pad: number) =>
      hedges.some((b) => {
        const c = Math.cos(b.ry ?? 0);
        const s = Math.sin(b.ry ?? 0);
        const lx = (x - b.x) * c - (z - b.z) * s;
        const lz = (x - b.x) * s + (z - b.z) * c;
        return Math.abs(lx) < b.hx + pad && Math.abs(lz) < b.hz + pad;
      });
    for (const p of CART_PATHS.slice(1)) {
      const [x0, z0] = p.points[0]!;
      if (Math.abs(fromCentre(x0, z0) - CART_RING_RADIUS) > 0.01) continue;
      for (let r = CART_RING_RADIUS; r > GARDEN.basin + 0.5; r -= 0.25) {
        const x = COURTYARD.x + ((x0 - COURTYARD.x) * r) / CART_RING_RADIUS;
        const z = COURTYARD.z + ((z0 - COURTYARD.z) * r) / CART_RING_RADIUS;
        expect(inHedge(x, z, 0.4), `spoke from ${x0.toFixed(1)}, ${z0.toFixed(1)} at r ${r}`).toBe(false);
      }
    }
    // But the hedge does close the garden in between the gaps.
    expect(inHedge(...([COURTYARD.x + Math.sin(Math.PI / 8) * GARDEN.hedge, COURTYARD.z + Math.cos(Math.PI / 8) * GARDEN.hedge] as const), 0)).toBe(true);
    // The benches face the fountain.
    for (const b of GARDEN_BENCHES) expect(fromCentre(b.x, b.z)).toBeCloseTo(GARDEN.benches, 6);
    // The palms stand on the grass between the hedge and the ring, off every path, and are in the city's palms.
    const onPath = (x: number, z: number, pad: number) =>
      CART_PATHS.some((p) => {
        const pts = p.loop ? [...p.points, p.points[0]!] : p.points;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [ax, az] = pts[i]!;
          const [bx, bz] = pts[i + 1]!;
          const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2)));
          if (Math.hypot(x - (ax + (bx - ax) * t), z - (az + (bz - az) * t)) < CART_PATH_WIDTH / 2 + pad) return true;
        }
        return false;
      });
    for (const [x, z] of GARDEN_PALMS) {
      expect(fromCentre(x, z)).toBeGreaterThan(GARDEN.hedge + 2);
      expect(onPath(x, z, 1.5), `palm ${x}, ${z}`).toBe(false);
      expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z)).toBeGreaterThan(10);
    }
    const palms = palmTrees(CITY);
    for (const [x, z] of GARDEN_PALMS) expect(palms.some((p) => p.x === x && p.z === z)).toBe(true);
  });

  it('stands a walker on the fountain\'s pedestal and a hedge top, and on the grass in a gap, in the collider', () => {
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND] });
    physics.addCharacter(1, COURTYARD.x, 4, COURTYARD.z);
    expect(4 - physics.groundBelow(1, 10)!).toBeCloseTo(GARDEN.pedestalTop, 1);
    physics.removeCharacter(1);
    const a = Math.PI / 8;
    physics.addCharacter(2, COURTYARD.x + Math.sin(a) * GARDEN.hedge, 4, COURTYARD.z + Math.cos(a) * GARDEN.hedge);
    expect(4 - physics.groundBelow(2, 10)!).toBeCloseTo(GARDEN.hedgeHeight, 1);
    physics.removeCharacter(2);
    physics.addCharacter(3, COURTYARD.x, 4, COURTYARD.z + GARDEN.hedge);
    expect(4 - physics.groundBelow(3, 10)!).toBeLessThan(0.1);
  });

  it('stands the main building north of the garden on the grass, clear of the paths, the houses and the garden', () => {
    const b = MAIN_BUILDING;
    const coast = (x: number, z: number) => -polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z);
    // Its footprint and stair, all on the grass.
    const east = b.east + MAIN_STAIR.width + 0.2;
    for (const [x, z] of [[b.west, b.north], [east, b.north], [b.west, b.south], [east, b.south]] as const) expect(coast(x, z)).toBeGreaterThan(9.5);
    // North of the ring, and no path through it or its stair.
    expect(b.south).toBeLessThan(COURTYARD.z - CART_RING_RADIUS - CART_PATH_WIDTH / 2);
    for (const p of CART_PATHS) {
      const pts = p.loop ? [...p.points, p.points[0]!] : p.points;
      for (let i = 0; i + 1 < pts.length; i++) {
        for (let t = 0; t <= 1; t += 0.05) {
          const x = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t;
          const z = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t;
          const pad = CART_PATH_WIDTH / 2;
          expect(x > b.west - pad && x < east + pad && z > b.north - pad && z < b.south + 1 + pad, `path at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
        }
      }
    }
    for (const h of BEACH_HOUSES) expect(h.x + h.w / 2 + 2 < b.west || h.x - h.w / 2 - 2 > east || h.z + h.d / 2 + 2 < b.north || h.z - h.d / 2 - 2 > b.south, h.id).toBe(true);
    // Every solid stays within the footprint and stair.
    for (const s of mainBuildingStatics()) {
      expect(s.x - s.hx).toBeGreaterThan(b.west - 0.01);
      expect(s.x + s.hx).toBeLessThan(east);
      expect(s.z - s.hz).toBeGreaterThan(b.north - 0.2);
      expect(s.z + s.hz).toBeLessThan(b.south + 1.01);
    }
  });

  it('lets a walker climb the stair to the roof patio and step onto it through the parapet\'s gap', () => {
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND] });
    const x = MAIN_BUILDING.east + MAIN_STAIR.width / 2;
    physics.addCharacter(1, x, 0, MAIN_STAIR.start + 1.5);
    let at = { x, y: 0, z: 0 };
    for (let i = 0; i < 400 && at.z > (MAIN_LANDING.north + MAIN_LANDING.south) / 2; i++) at = physics.moveCharacter(1, 0, -0.08);
    expect(at.z).toBeLessThan(MAIN_LANDING.south);
    const landed = at.y;
    for (let i = 0; i < 80; i++) at = physics.moveCharacter(1, -0.08, 0);
    // Across the landing and onto the roof, at the landing's height.
    expect(at.x).toBeLessThan(MAIN_BUILDING.east - 3);
    expect(at.y).toBeCloseTo(landed, 1);
    expect(at.y - MAIN_ROOF).toBeGreaterThan(-0.05);
    expect(at.y - MAIN_ROOF).toBeLessThan(1.2);
    physics.removeCharacter(1);
    // Anywhere else along the east side, the parapet stops a walker on the roof.
    physics.addCharacter(2, MAIN_BUILDING.east - 3, MAIN_ROOF, MAIN_BUILDING.south - 4);
    for (let i = 0; i < 80; i++) at = physics.moveCharacter(2, 0.08, 0);
    expect(at.x).toBeLessThan(MAIN_BUILDING.east);
  });

  it('puts the stage and dance floor at the west spoke\'s end, on the grass, clear of the houses and their pools', () => {
    const st = ISLAND_STAGE;
    const f = ISLAND_DANCE_FLOOR;
    const coast = (x: number, z: number) => -polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z);
    const west = Math.min(st.west, f.west);
    const east = Math.max(st.east, f.east);
    const north = Math.min(st.north, f.north);
    const south = Math.max(st.south + 1.5, f.south);
    for (const [x, z] of [[west, north], [east, north], [west, south], [east, south]] as const) expect(coast(x, z)).toBeGreaterThan(9.5);
    // The west spoke ends on the floor's east edge; the floor faces the stage.
    const spoke = CART_PATHS[2]!.points.at(-1)!;
    expect(spoke[0]).toBeGreaterThan(f.east - CART_PATH_WIDTH);
    expect(spoke[1]).toBeGreaterThan(f.north);
    expect(spoke[1]).toBeLessThan(f.south);
    expect(st.east).toBeLessThan(f.west);
    expect(ISLAND_DJ.x).toBeGreaterThan(st.west);
    expect(ISLAND_DJ.x).toBeLessThan(st.east);
    const clear = (x0: number, x1: number, z0: number, z1: number) => x1 < west || x0 > east || z1 < north || z0 > south;
    for (const h of BEACH_HOUSES) expect(clear(h.x - h.w / 2 - 2, h.x + h.w / 2 + 2, h.z - h.d / 2 - 2, h.z + h.d / 2 + 2), h.id).toBe(true);
    for (const p of HOUSE_POOLS) expect(clear(p.west - RIM, p.east + RIM, p.north - RIM, p.south + RIM), p.house).toBe(true);
    for (const b of danceStageStatics()) {
      expect(b.x - b.hx).toBeGreaterThan(west - 0.01);
      expect(b.x + b.hx).toBeLessThan(east + 0.01);
      expect(b.z - b.hz).toBeGreaterThan(north - 0.01);
      expect(b.z + b.hz).toBeLessThan(south + 0.01);
    }
  });

  it('lets a walker step onto the dance floor and climb the stage\'s steps', () => {
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND] });
    const f = ISLAND_DANCE_FLOOR;
    physics.addCharacter(1, f.east + 1.5, 0, (f.north + f.south) / 2);
    let at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 40; i++) at = physics.moveCharacter(1, -0.08, 0);
    expect(at.x).toBeLessThan(f.east - 1);
    expect(at.y).toBeCloseTo(f.top, 1);
    physics.removeCharacter(1);
    // Up the steps at the stage's south end, north onto the stage.
    physics.addCharacter(2, 353.7, 0, ISLAND_STAGE.south + 2);
    for (let i = 0; i < 60; i++) at = physics.moveCharacter(2, 0, -0.08);
    expect(at.z).toBeLessThan(ISLAND_STAGE.south - 1);
    expect(at.y).toBeCloseTo(ISLAND_STAGE.rise, 1);
  });

  it('stands its party on the right floors, clear of every solid: dancers on the floor, the DJ on the stage, the bar\'s people either side of it', () => {
    const solids = privateIslandStatics();
    for (const p of ISLAND_PEOPLE) {
      expect(islandFloor(p.x, p.z) ?? 0, p.role).toBeCloseTo(p.y, 6);
      // Nobody stands inside anything taller than the floor they're on (a body's 0.3 m round its feet).
      for (const b of solids) {
        if (b.y + b.hy <= p.y + 0.01) continue;
        const inside = Math.abs(p.x - b.x) < b.hx + 0.3 && Math.abs(p.z - b.z) < b.hz + 0.3;
        expect(inside, `${p.role} at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`).toBe(false);
      }
      expect(p.look).toBeGreaterThanOrEqual(0);
      expect(p.look).toBeLessThan(15);
    }
    const dancers = ISLAND_PEOPLE.filter((p) => p.role === 'dancer');
    expect(dancers.length).toBeGreaterThanOrEqual(12);
    for (const d of dancers) expect(d.act).toBe(PartyAct.Dance);
    expect(ISLAND_PEOPLE.find((p) => p.role === 'dj')!.y).toBe(ISLAND_STAGE.rise);
    for (const p of ISLAND_PEOPLE.filter((q) => q.role === 'patron')) expect(p.z).toBeGreaterThan(ISLAND_BAR.south);
    expect(ISLAND_PEOPLE.find((p) => p.role === 'bartender')!.z).toBeLessThan(ISLAND_BAR.north);
    // The bar on the grass, clear of the dance floor.
    expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, ISLAND_BAR.west, ISLAND_BAR.north)).toBeGreaterThan(9.5);
    expect(ISLAND_BAR.south).toBeLessThan(ISLAND_DANCE_FLOOR.north - 2);
  });

  it('stands the casino at the east spoke\'s end on the grass, its doors on the spoke, clear of the paths, houses and pools', () => {
    const c = ISLAND_CASINO;
    const coast = (x: number, z: number) => -polygonDistance(PRIVATE_ISLAND_OUTLINE, x, z);
    for (const [x, z] of [[c.west, c.north], [c.east, c.north], [c.west, c.south], [c.east, c.south]] as const) expect(coast(x, z)).toBeGreaterThan(9.5);
    const spoke = CART_PATHS[3]!.points.at(-1)!;
    expect(spoke[0]).toBeCloseTo(c.west, 6);
    expect(Math.abs(spoke[1] - ISLAND_CASINO_DOOR.z)).toBeLessThan(ISLAND_CASINO_DOOR.halfWidth - CART_PATH_WIDTH / 2 + 0.01);
    CART_PATHS.forEach((p, k) => {
      if (k === 3) return;
      const pts = p.loop ? [...p.points, p.points[0]!] : p.points;
      for (let i = 0; i + 1 < pts.length; i++) {
        for (let t = 0; t <= 1; t += 0.05) {
          const x = pts[i]![0] + (pts[i + 1]![0] - pts[i]![0]) * t;
          const z = pts[i]![1] + (pts[i + 1]![1] - pts[i]![1]) * t;
          const pad = CART_PATH_WIDTH / 2;
          expect(x > c.west - pad && x < c.east + pad && z > c.north - pad && z < c.south + pad, `path ${k} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
        }
      }
    });
    const clear = (x0: number, x1: number, z0: number, z1: number) => x1 < c.west - 2 || x0 > c.east + 2 || z1 < c.north - 2 || z0 > c.south + 2;
    for (const h of BEACH_HOUSES) {
      const [dx0, dx1, dz0, dz1] = beachHouseDeck(h);
      expect(clear(Math.min(h.x - h.w / 2, dx0), Math.max(h.x + h.w / 2, dx1), Math.min(h.z - h.d / 2, dz0), Math.max(h.z + h.d / 2, dz1)), h.id).toBe(true);
    }
    for (const p of HOUSE_POOLS) expect(clear(p.west - RIM, p.east + RIM, p.north - RIM, p.south + RIM), p.house).toBe(true);
  });

  it('lets a walker in through the casino\'s doors, and its walls stop one anywhere else', () => {
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND] });
    const c = ISLAND_CASINO;
    physics.addCharacter(1, c.west - 3, 0, ISLAND_CASINO_DOOR.z);
    let at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 100; i++) at = physics.moveCharacter(1, 0.08, 0);
    expect(inIslandCasino(at.x, at.z)).toBe(true);
    // Through the hall to the east wall, which holds.
    for (let i = 0; i < 300; i++) at = physics.moveCharacter(1, 0.08, 0);
    expect(at.x).toBeLessThan(c.east - c.wall);
    physics.removeCharacter(1);
    physics.addCharacter(2, c.west - 3, 0, c.north + 4);
    for (let i = 0; i < 100; i++) at = physics.moveCharacter(2, 0.08, 0);
    expect(at.x).toBeLessThan(c.west);
    expect(islandCasinoStatics().at(-1)!.y).toBeGreaterThan(c.height);
  });

  it('sets Palma de Sal\'s tables in the hall: inside its walls, clear of the doorway, every seat, the dealer and the wheel\'s rail on the floor', () => {
    const v = ISLAND_CASINO_VENUE;
    const c = ISLAND_CASINO;
    for (const t of islandCasinoTableStatics()) {
      expect(t.x - t.hx).toBeGreaterThan(c.west + 3);
      expect(t.x + t.hx).toBeLessThan(c.east - 1.5);
      expect(t.z - t.hz).toBeGreaterThan(c.north + 1.5);
      expect(t.z + t.hz).toBeLessThan(c.south - 1.5);
      // Not in the walk in from the doors.
      expect(Math.abs(t.z - ISLAND_CASINO_DOOR.z)).toBeGreaterThan(t.hz + ISLAND_CASINO_DOOR.halfWidth);
    }
    for (const s of [...BLACKJACK_SEATS, BLACKJACK_DEALER, { x: ROULETTE_TABLE.x, z: ROULETTE_TABLE.z + ROULETTE_TABLE.hz + 1 }]) expect(v.inRoom(s.x + v.dx, s.z + v.dz)).toBe(true);
    expect(ROULETTE_REACH).toBeGreaterThan(ROULETTE_TABLE.hz + 1);
    expect(privateIslandStatics()).toEqual(expect.arrayContaining(islandCasinoTableStatics()));
    // Walk-in, no slots.
    expect(v).toMatchObject({ walkIn: true, slots: false });
  });

  it('runs the yacht pier off the east shore into deep water, and moors the superyacht along it afloat', () => {
    // The pier starts on the grass and reaches past the drop-off.
    expect(-polygonDistance(PRIVATE_ISLAND_OUTLINE, YACHT_PIER.landward, (YACHT_PIER.north + YACHT_PIER.south) / 2)).toBeGreaterThan(0);
    expect(DOCK_LANDS).toEqual(expect.arrayContaining([...YACHT_PIER_LANDS]));
    // Every part of the hull floats over water deeper than its keel, clear of the pier and the island.
    const y = SUPERYACHT;
    for (let x = y.stern; x <= y.bow; x += 2) {
      for (const dz of [-y.beam / 2, 0, y.beam / 2]) {
        expect(seabedY(CITY_WITH_BASE.lands, x, SUPERYACHT_Z + dz), `${x}, ${dz}`).toBeLessThan(y.keel - 0.5);
        expect(insideLand(PRIVATE_ISLAND, x, SUPERYACHT_Z + dz)).toBe(false);
      }
    }
    expect(SUPERYACHT_Z + y.beam / 2).toBeLessThan(YACHT_PIER.north - 0.5);
    // Past the beach's reach, so people aboard stand on the decks (not on the beach's slope under the hull).
    for (let x = y.stern - 3; x <= y.bow; x += 2) for (const z of [YACHT_PIER.north - 0.3, SUPERYACHT_Z - y.beam / 2, SUPERYACHT_Z + y.beam / 2]) expect(beachGround([PRIVATE_ISLAND], x, z), `${x}, ${z}`).toBeUndefined();
    expect(y.bow).toBeLessThanOrEqual(YACHT_PIER.seaward);
    // Its solids stay inside its own length and beam.
    for (const b of superyachtStatics()) {
      expect(b.x).toBeGreaterThan(y.stern - 4);
      expect(b.x).toBeLessThan(y.bow);
      expect(Math.abs(b.z - SUPERYACHT_Z)).toBeLessThan(y.beam / 2 + 0.01);
    }
  });

  it('lets a walker up the gangway onto the superyacht\'s deck, and up its stern stair to the upper deck', () => {
    // The pier's seawall opens for the gangway, and only there.
    const g0 = YACHT_GANGWAY.x - YACHT_GANGWAY.halfWidth;
    const g1 = YACHT_GANGWAY.x + YACHT_GANGWAY.halfWidth;
    expect(SEAWALL_OPENINGS).toContainEqual({ axis: 'x', at: YACHT_PIER.north, from: g0, to: g1 });
    const north = shoreEdges(YACHT_PIER_LANDS).filter((e) => e.axis === 'x' && e.at === YACHT_PIER.north);
    expect(north.map((e) => [e.from, e.to])).toEqual([[YACHT_PIER.landward, g0], [g1, YACHT_PIER.seaward]]);
    const physics = new PhysicsWorld({ ...world(), lands: [PRIVATE_ISLAND, ...YACHT_PIER_LANDS] });
    const g = YACHT_GANGWAY;
    physics.addCharacter(1, g.x, 0, YACHT_PIER.south - 0.8);
    let at = { x: 0, y: 0, z: 0 };
    for (let i = 0; i < 160; i++) at = physics.moveCharacter(1, 0, -0.06);
    expect(at.z).toBeLessThan(SUPERYACHT_Z + 1);
    expect(at.y).toBeCloseTo(SUPERYACHT.deck, 1);
    // Aft along the deck to the stair's foot, then up it.
    physics.placeCharacter(1, SUPERYACHT.stern + 1.2, SUPERYACHT.deck, YACHT_STAIR.z);
    for (let i = 0; i < 200; i++) at = physics.moveCharacter(1, 0.06, 0);
    expect(at.y).toBeGreaterThan(SUPERYACHT.upper - 0.1);
    expect(at.y).toBeLessThan(SUPERYACHT.upper + 0.3);
    physics.removeCharacter(1);
  });
});
