import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { COURTYARD_CENTRE, COURTYARD_TABLES, ISLA_COURTYARD } from '@game/shared';
import { IslaCourtyardView, courtyardParts } from './isla-courtyard-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Isla Larga's courtyard view", () => {
  it('draws it in four meshes and under 25k triangles, hidden from afar', () => {
    const view = new IslaCourtyardView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-courtyard-stone', 'isla-courtyard-water', 'isla-courtyard-fabric', 'isla-courtyard-bulbs']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(25000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(COURTYARD_CENTRE.x, 1.7, COURTYARD_CENTRE.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps everything inside the courtyard, water in the fountain, an umbrella per table', () => {
    const parts = courtyardParts();
    const box = new THREE.Box3();
    for (const g of [...parts.body, ...parts.water, ...parts.fabric, ...parts.bulbs]) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    const c = ISLA_COURTYARD;
    expect(box.min.x).toBeGreaterThan(c.west - 0.05);
    expect(box.max.x).toBeLessThan(c.east + 0.05);
    expect(box.min.z).toBeGreaterThan(c.north - 0.05);
    expect(box.max.z).toBeLessThan(c.south + 0.05);
    const water = new THREE.Box3();
    for (const g of parts.water) water.union(g.boundingBox!);
    expect(water.getCenter(new THREE.Vector3()).x).toBeCloseTo(COURTYARD_CENTRE.x, 2);
    expect(water.max.x - water.min.x).toBeLessThan(6);
    expect(parts.fabric.length).toBe(COURTYARD_TABLES.length);
    expect(parts.bulbs.length).toBeGreaterThan(60);
    for (const g of [...parts.body, ...parts.water, ...parts.fabric, ...parts.bulbs]) g.dispose();
  });
});
