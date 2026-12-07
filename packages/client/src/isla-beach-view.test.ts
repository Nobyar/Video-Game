import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY, ISLA_BEACH_SETS, LIFEGUARD_STANDS } from '@game/shared';
import { IslaBeachView, islaSunbeds, standParts } from './isla-beach-view';

describe("Isla Larga's beach view", () => {
  it('draws the sunbeds in two meshes and the stands in one, and owns exactly the Isla sunbeds', () => {
    const view = new IslaBeachView(CITY, false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-sunbed-frames', 'isla-sunbed-fabric', 'isla-lifeguard-stands']);
    const mine = islaSunbeds(CITY);
    expect(mine).toHaveLength(ISLA_BEACH_SETS.length * 3);
    for (const p of mine) expect(view.owns(p.id)).toBe(true);
    expect(view.owns(0)).toBe(false);
    // Knocking one over moves it; back to rest puts it back.
    const fabric = meshes[1]!.geometry.getAttribute('position');
    const before = Array.from(fabric.array as Float32Array);
    const u = mine[2]!;
    view.placeProp(u.id, { x: u.x + 3, y: 0.3, z: u.z, qx: 0, qy: 0, qz: 0.7071, qw: 0.7071 });
    expect(Array.from(fabric.array as Float32Array)).not.toEqual(before);
    view.placeProp(u.id, null);
    Array.from(fabric.array as Float32Array).forEach((v, i) => expect(v).toBeCloseTo(before[i]!, 4));
    view.dispose();
  });

  it('builds each stand round its spot, deck up and hut over it', () => {
    for (const s of LIFEGUARD_STANDS) {
      const box = new THREE.Box3();
      for (const g of standParts(s)) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
        g.dispose();
      }
      expect(Math.hypot((box.min.x + box.max.x) / 2 - s.x, (box.min.z + box.max.z) / 2 - s.z)).toBeLessThan(4);
      expect(box.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(box.min.y).toBeLessThan(0.1);
      expect(box.max.y).toBeGreaterThan(4);
    }
  });
});
