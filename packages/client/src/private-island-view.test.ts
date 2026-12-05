import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CART_GARAGE, CART_PATH_WIDTH, CART_PATHS, GOLF_CART, GOLF_CART_SPOTS, insideLand, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE } from '@game/shared';
import { buildGolfCartModel, CART_TYRE } from './golf-cart-model';
import { garageParts, PrivateIslandView, pathRibbon } from './private-island-view';

const meshesOf = (view: PrivateIslandView): THREE.Mesh[] => {
  const out: THREE.Mesh[] = [];
  view.group.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
};

describe('the private island view', () => {
  it('draws the island\'s parts as one mesh, all on the island', () => {
    const view = new PrivateIslandView(720);
    const meshes = meshesOf(view);
    expect(meshes.length).toBe(1);
    const pos = meshes[0]!.geometry.getAttribute('position');
    expect(pos.count / 3).toBeLessThan(8000);
    for (let i = 0; i < pos.count; i++) expect(insideLand(PRIVATE_ISLAND, pos.getX(i), pos.getZ(i))).toBe(true);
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
});
