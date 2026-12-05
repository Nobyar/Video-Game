import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_SEWER_BOUNDS, SEWER_CUT, SEWER_FLOOR, SEWER_PARAPET, SEWER_WALL } from '@game/shared';
import { IslaSewerView, sewerGeometry } from './isla-sewer-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Isla Larga's storm drain view", () => {
  it('draws in two meshes and under 10k triangles, hidden from afar', () => {
    const view = new IslaSewerView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-sewer-body', 'isla-sewer-lamps']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(10000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(SEWER_CUT.west, 1.7, SEWER_CUT.north));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('stays inside its bounds and under the street, but for the mouth: nothing over the grass on the roof', () => {
    const { body, lamps } = sewerGeometry();
    const b = ISLA_SEWER_BOUNDS;
    for (const g of [...body, ...lamps]) {
      const pos = g.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
        expect(x).toBeGreaterThanOrEqual(b.west);
        expect(x).toBeLessThanOrEqual(b.east);
        expect(z).toBeGreaterThanOrEqual(b.north);
        expect(z).toBeLessThanOrEqual(b.south);
        expect(y).toBeGreaterThanOrEqual(SEWER_FLOOR - 0.31);
        expect(y).toBeLessThanOrEqual(SEWER_PARAPET + 0.1);
        // Above the street only the mouth's parapets, headwall and bollards.
        if (y > 0.001) {
          expect(x).toBeGreaterThan(SEWER_CUT.west - 1);
          expect(x).toBeLessThan(SEWER_CUT.east + 0.5);
          expect(z).toBeGreaterThan(SEWER_CUT.north - SEWER_WALL - 0.1);
          expect(z).toBeLessThan(SEWER_CUT.south + SEWER_WALL + 0.1);
        }
      }
      g.dispose();
    }
  });
});
