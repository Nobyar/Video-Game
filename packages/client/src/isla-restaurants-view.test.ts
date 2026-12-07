import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { DINING_ROOM, ISLA_RESTAURANT, ISLA_RESTAURANTS, WALK_IN } from '@game/shared';
import { IslaRestaurantsView, RESTAURANT_PALETTE, restaurantParts, restaurantSigns } from './isla-restaurants-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Isla Larga's restaurants view", () => {
  it('draws all four in five meshes and under 30k triangles, hidden from afar', () => {
    const view = new IslaRestaurantsView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-restaurant-walls', 'isla-restaurant-glass', 'isla-restaurant-fabric', 'isla-restaurant-lamps', 'isla-restaurant-signs']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(30000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(WALK_IN.west, 2, WALK_IN.south + 10));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps each restaurant on its own lot, and furnishes only the walk-in', () => {
    expect(RESTAURANT_PALETTE.length).toBeGreaterThanOrEqual(ISLA_RESTAURANTS.length);
    for (const r of ISLA_RESTAURANTS) {
      const parts = restaurantParts(r);
      const all = [...parts.body, ...parts.glass, ...parts.fabric, ...parts.lamps];
      const box = new THREE.Box3();
      for (const g of all) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
      }
      expect(box.min.x, r.name).toBeGreaterThan(r.west - 0.3);
      expect(box.max.x, r.name).toBeLessThan(r.east + 0.3);
      expect(box.min.z, r.name).toBeGreaterThan(r.north - 0.3);
      expect(box.max.z, r.name).toBeLessThan(r.south + 0.3);
      expect(box.max.y, r.name).toBeGreaterThan(ISLA_RESTAURANT.height);
      // Something stands inside the walk-in's dining room at table height; nothing is modelled inside a closed one.
      const room = new THREE.Box3(new THREE.Vector3(r.west + 1, 0.3, DINING_ROOM.north + 2), new THREE.Vector3(r.east - 1, 1.2, r.front - 1));
      const furnished = parts.body.some((g) => g.boundingBox!.intersectsBox(room) && g.boundingBox!.max.y < 2);
      expect(furnished, r.name).toBe(r.walkIn);
      for (const g of all) g.dispose();
    }
  });

  it('puts each name over its own front, on its own row of the sheet', () => {
    const g = restaurantSigns();
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    expect(uv.count).toBe(ISLA_RESTAURANTS.length * 4);
    ISLA_RESTAURANTS.forEach((r, i) => {
      const vs = [0, 1, 2, 3].map((k) => uv.getY(i * 4 + k));
      expect(Math.min(...vs)).toBeCloseTo(1 - (i + 1) / ISLA_RESTAURANTS.length, 6);
      const xs = [0, 1, 2, 3].map((k) => pos.getX(i * 4 + k));
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo((r.west + r.east) / 2, 2);
      expect(pos.getZ(i * 4)).toBeGreaterThan(r.front);
    });
    g.dispose();
  });
});
