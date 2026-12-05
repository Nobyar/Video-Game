import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CART_GARAGE, CART_PATH_WIDTH, CART_PATHS, GOLF_CART, HOUSE_POOLS, GOLF_CART_SPOTS, COURTYARD, GARDEN, CART_RING_RADIUS, MAIN_BUILDING, MAIN_ROOF, MAIN_STAIR, ISLAND_DANCE_FLOOR, ISLAND_STAGE, ISLAND_TEMPO, ISLAND_CASINO, YACHT_PIER, SUPERYACHT, SUPERYACHT_Z, WATER_LEVEL, insideLand, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE } from '@game/shared';
import { buildGolfCartModel, CART_TYRE } from './golf-cart-model';
import { yachtParts, casinoParts, danceTiles, fountainWater, gardenParts, mainBuildingParts, stageParts, garageParts, PrivateIslandView, pathRibbon } from './private-island-view';
import { isleParts } from './beach-shore';

const meshesOf = (view: PrivateIslandView): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  view.group.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

describe('the private island view', () => {
  it('draws the island\'s parts as one mesh and the pools\' water as another, all on the island', () => {
    const view = new PrivateIslandView(720);
    const meshes = meshesOf(view);
    expect(meshes.map((m) => m.name)).toEqual(['private-island-ground', 'private-island-pools', 'private-island-dance-floor', 'private-island-dance-floor']);
    const pos = meshes[0]!.geometry.getAttribute('position');
    // The whole resort in one draw, under 12k triangles, and none of it drawn from the city (hidden past the draw distance).
    expect(pos.count / 3).toBeLessThan(12000);
    // Everything on the island, but the superyacht and its gangway out along the yacht pier.
    for (let i = 0; i < pos.count; i++) expect(insideLand(PRIVATE_ISLAND, pos.getX(i), pos.getZ(i)) || (pos.getX(i) >= YACHT_PIER.landward && pos.getX(i) <= YACHT_PIER.seaward && pos.getZ(i) <= YACHT_PIER.south)).toBe(true);
    view.dispose();
  });

  it('lays the cart paths just over the grass', () => {
    for (const p of CART_PATHS) {
      const pos = pathRibbon(p).getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        expect(pos.getY(i)).toBeGreaterThan(0.015);
        expect(pos.getY(i)).toBeLessThan(0.05);
      }
    }
  });

  it('draws the garage over its plan, its roof over the carts\' canopies', () => {
    const g = new THREE.Box3();
    for (const p of garageParts()) {
      p.computeBoundingBox();
      g.union(p.boundingBox!);
    }
    expect(g.min.x).toBeGreaterThan(CART_GARAGE.west - 0.35);
    expect(g.max.x).toBeLessThan(CART_GARAGE.east + 0.35);
    expect(g.min.y).toBeCloseTo(0, 6);
    const cart = new THREE.Box3().setFromObject(buildGolfCartModel(new THREE.MeshStandardNodeMaterial()));
    expect(g.max.y - 0.2).toBeGreaterThan(cart.max.y);
    for (const s of GOLF_CART_SPOTS) expect(s.x - GOLF_CART.halfLength).toBeGreaterThan(g.min.x);
  });

  it('builds the cart to its box, on four named wheels that touch the ground', () => {
    const model = buildGolfCartModel(new THREE.MeshStandardNodeMaterial());
    const b = new THREE.Box3().setFromObject(model);
    expect(b.max.x - b.min.x).toBeLessThan(GOLF_CART.halfWidth * 2 + 0.15);
    expect(b.max.z - b.min.z).toBeLessThan(GOLF_CART.halfLength * 2 + 0.05);
    expect(b.max.y).toBeLessThan(GOLF_CART.halfHeight * 2 + 0.05);
    // (The tyres are 18-sided: their lowest flat is a few millimetres off the true radius.)
    expect(Math.abs(b.min.y)).toBeLessThan(0.005);
    const wheels = ['Wh_FL', 'Wh_FR', 'Wh_RL', 'Wh_RR'].map((n) => model.getObjectByName(n)!);
    for (const w of wheels) expect(w.position.y).toBeCloseTo(CART_TYRE, 6);
  });

  it('lays each path its full width, centred on its line', () => {
    const g = pathRibbon(CART_PATHS[1]!);
    const pos = g.getAttribute('position');
    const [[x0, z0], [x1, z1]] = CART_PATHS[1]!.points as [readonly [number, number], readonly [number, number]];
    const len = Math.hypot(x1 - x0, z1 - z0);
    // Distance of every vertex of the first segment from its line: up to half the width, no more.
    let widest = 0;
    for (let i = 0; i < pos.count; i++) {
      const [x, z] = [pos.getX(i), pos.getZ(i)];
      const along = ((x - x0) * (x1 - x0) + (z - z0) * (z1 - z0)) / len;
      // The first point's vertices (its mitre is the first segment's own).
      if (Math.abs(along) > 0.01) continue;
      widest = Math.max(widest, Math.abs(((x - x0) * (z1 - z0) - (z - z0) * (x1 - x0)) / len));
    }
    expect(widest).toBeCloseTo(CART_PATH_WIDTH / 2, 3);
  });

  it('hides past the draw distance from the island, and shows on it', () => {
    const view = new PrivateIslandView(300);
    view.update(new THREE.Vector3(PRIVATE_ISLAND_CENTRE.x, 2, PRIVATE_ISLAND_CENTRE.z));
    expect(view.group.visible).toBe(true);
    view.update(new THREE.Vector3(0, 2, 0));
    expect(view.group.visible).toBe(false);
    view.dispose();
  });

  it('leaves the grass open over every pool', () => {
    const grass = isleParts(PRIVATE_ISLAND).grass[0]!;
    const pos = grass.getAttribute('position');
    const index = grass.getIndex()!;
    for (let t = 0; t < index.count; t += 3) {
      const [a, b, c] = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
      const x = (pos.getX(a) + pos.getX(b) + pos.getX(c)) / 3;
      const z = (pos.getZ(a) + pos.getZ(b) + pos.getZ(c)) / 3;
      for (const p of HOUSE_POOLS) expect(x > p.west && x < p.east && z > p.north && z < p.south).toBe(false);
    }
  });
  it('draws the garden inside the ring, its fountain\'s water inside the basin and the bowl', () => {
    const b = new THREE.Box3();
    for (const p of gardenParts()) {
      p.computeBoundingBox();
      b.union(p.boundingBox!);
    }
    // Walkways run out to the ring's inner edge and no further.
    for (const [x, z] of [[b.min.x, b.min.z], [b.max.x, b.max.z]] as const) expect(Math.max(Math.abs(x - COURTYARD.x), Math.abs(z - COURTYARD.z))).toBeLessThan(CART_RING_RADIUS);
    expect(b.min.y).toBeGreaterThan(-0.01);
    for (const w of fountainWater()) {
      const pos = w.getAttribute('position');
      for (let i = 0; i < pos.count; i++) expect(Math.hypot(pos.getX(i) - COURTYARD.x, pos.getZ(i) - COURTYARD.z)).toBeLessThan(GARDEN.basin);
    }
  });

  it('draws the main building over its plan, the pergola standing over the patio', () => {
    const b = new THREE.Box3();
    for (const p of mainBuildingParts()) {
      p.computeBoundingBox();
      b.union(p.boundingBox!);
    }
    expect(b.min.x).toBeGreaterThan(MAIN_BUILDING.west - 0.3);
    expect(b.max.x).toBeLessThan(MAIN_BUILDING.east + MAIN_STAIR.width + 0.3);
    expect(b.min.z).toBeGreaterThan(MAIN_BUILDING.north - 0.3);
    // The forecourt's paving reaches the ring.
    expect(b.max.z).toBeGreaterThan(COURTYARD.z - CART_RING_RADIUS - 1.3);
    expect(b.min.y).toBeGreaterThan(-0.01);
    expect(b.max.y).toBeGreaterThan(MAIN_ROOF + 2.5);
  });

  it('draws the stage over its plan and tiles the whole dance floor in two checkered sets', () => {
    const b = new THREE.Box3();
    for (const p of stageParts()) {
      p.computeBoundingBox();
      b.union(p.boundingBox!);
    }
    expect(b.min.x).toBeGreaterThan(ISLAND_STAGE.west - 0.3);
    expect(b.max.x).toBeLessThan(ISLAND_DANCE_FLOOR.east + 0.01);
    expect(b.max.y).toBeGreaterThan(ISLAND_STAGE.rise + 4.5);
    const f = ISLAND_DANCE_FLOOR;
    const [a, c] = danceTiles();
    const tiles = (a.getAttribute('position').count + c.getAttribute('position').count) / 6;
    expect(tiles).toBe(((f.east - f.west) / f.tile) * ((f.south - f.north) / f.tile));
    expect(Math.abs(a.getAttribute('position').count - c.getAttribute('position').count)).toBeLessThanOrEqual(6);
  });

  it('flashes the dance floor\'s two sets in turn on the beat, and only while the island is near', () => {
    const view = new PrivateIslandView(720);
    const near = new THREE.Vector3(PRIVATE_ISLAND_CENTRE.x, 2, PRIVATE_ISLAND_CENTRE.z);
    const beat = 60 / ISLAND_TEMPO;
    view.update(near, beat * 1.01);
    const [odd0, odd1] = view.tiles.map((m) => m.color.r);
    view.update(near, beat * 2.01);
    const [even0, even1] = view.tiles.map((m) => m.color.r);
    expect(odd0).toBeGreaterThan(odd1!);
    expect(even1).toBeGreaterThan(even0!);
    view.update(new THREE.Vector3(PRIVATE_ISLAND_CENTRE.x - 2000, 2, PRIVATE_ISLAND_CENTRE.z), beat * 3.01);
    expect(view.group.visible).toBe(false);
    view.dispose();
  });

  it('draws the casino over its plan, the marquee out over the doors', () => {
    const b = new THREE.Box3();
    for (const p of casinoParts()) {
      p.computeBoundingBox();
      b.union(p.boundingBox!);
    }
    const c = ISLAND_CASINO;
    expect(b.min.x).toBeGreaterThan(c.west - 3.5);
    expect(b.min.x).toBeLessThan(c.west - 2.5);
    expect(b.max.x).toBeLessThan(c.east + 0.3);
    expect(b.min.z).toBeGreaterThan(c.north - 0.3);
    expect(b.max.z).toBeLessThan(c.south + 0.3);
    expect(b.min.y).toBeGreaterThan(-0.01);
  });

  it('draws the superyacht to its plan: navy below the boot line, white above, up to its cabin roof', () => {
    const b = new THREE.Box3();
    for (const p of yachtParts()) {
      p.computeBoundingBox();
      b.union(p.boundingBox!);
    }
    const y = SUPERYACHT;
    expect(b.min.x).toBeGreaterThan(y.stern - 5);
    expect(b.max.x).toBeLessThan(y.bow + 0.1);
    expect(b.min.y).toBeCloseTo(y.keel, 3);
    expect(b.max.y).toBeGreaterThan(y.upper + 4);
    expect(b.min.z).toBeGreaterThan(SUPERYACHT_Z - y.beam / 2 - 0.1);
    // The gangway reaches back onto the pier.
    expect(b.max.z).toBeGreaterThan(YACHT_PIER.north + 1);
    expect(WATER_LEVEL).toBeGreaterThan(y.keel);
  });
});
