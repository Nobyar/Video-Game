import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CART_PATH_WIDTH, CART_PATHS, insideLand, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE } from '@game/shared';
import { PrivateIslandView, pathRibbon } from './private-island-view';

const meshesOf = (view: PrivateIslandView): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  view.group.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

describe('the private island view', () => {
  it('draws the cart paths as one mesh on the island, just over its grass', () => {
    const view = new PrivateIslandView(720);
    const meshes = meshesOf(view);
    expect(meshes.length).toBe(1);
    const pos = meshes[0]!.geometry.getAttribute('position');
    expect(pos.count / 3).toBeLessThan(6000);
    for (let i = 0; i < pos.count; i++) {
      expect(insideLand(PRIVATE_ISLAND, pos.getX(i), pos.getZ(i))).toBe(true);
      expect(pos.getY(i)).toBeGreaterThan(0.015);
      expect(pos.getY(i)).toBeLessThan(0.05);
    }
    view.dispose();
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
});
