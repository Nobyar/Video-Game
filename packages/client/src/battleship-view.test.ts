import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { BATTLESHIP, BATTLESHIP_BERTH, BATTLESHIP_BOUNDS, halfBeam, shipX, shipZ, WATER_LEVEL } from '@game/shared';
import { BattleshipView, deckGeometry, hullLoft } from './battleship-view';

describe('the battleship view', () => {
  it('draws her in four meshes and a modest number of triangles', () => {
    const view = new BattleshipView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['battleship-hull', 'battleship-deck', 'battleship-glass', 'battleship-lights']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(30000);
    view.dispose();
  });

  it('lofts the hull to her plan, from the keel to the deck edge, with its faces looking outboard', () => {
    const g = hullLoft();
    g.computeBoundingBox();
    const b = g.boundingBox!;
    expect(b.min.x).toBeCloseTo(BATTLESHIP_BOUNDS.west, 0);
    expect(b.max.x).toBeCloseTo(BATTLESHIP_BOUNDS.east, 1);
    expect(b.min.z).toBeCloseTo(BATTLESHIP_BOUNDS.north, 1);
    expect(b.max.z).toBeCloseTo(BATTLESHIP_BOUNDS.south, 1);
    expect(b.min.y).toBeCloseTo(BATTLESHIP.keel, 3);
    expect(b.max.y).toBeCloseTo(BATTLESHIP.main, 3);
    expect(b.min.y).toBeLessThan(WATER_LEVEL);
    // Amidships at the waterline the side's normal points away from her centre line, on both sides.
    const pos = g.getAttribute('position');
    const nrm = g.getAttribute('normal');
    let checked = 0;
    for (let i = 0; i < pos.count; i++) {
      const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)];
      if (Math.abs(x - BATTLESHIP_BERTH.x) > 20 || Math.abs(y - WATER_LEVEL - 0.9) > 0.01) continue;
      const out = Math.sign(z - BATTLESHIP_BERTH.z);
      if (Math.abs(z - BATTLESHIP_BERTH.z) < 1) continue;
      expect(nrm.getZ(i) * out).toBeGreaterThan(0.5);
      checked++;
    }
    expect(checked).toBeGreaterThan(4);
    g.dispose();
  });

  it('lays the deck over her outline, facing up, with the hatch left open', () => {
    const g = deckGeometry();
    g.computeBoundingBox();
    expect(g.boundingBox!.max.y).toBeCloseTo(BATTLESHIP.main + 0.01, 3);
    const nrm = g.getAttribute('normal');
    for (let i = 0; i < nrm.count; i++) expect(nrm.getY(i)).toBeGreaterThan(0.99);
    expect(g.boundingBox!.min.z).toBeCloseTo(shipZ(-halfBeam(0)), 1);
    expect(g.boundingBox!.max.x).toBeCloseTo(shipX(BATTLESHIP.half), 1);
    g.dispose();
  });

  it('hides past its draw distance and shows inside it', () => {
    const view = new BattleshipView(false, 300);
    view.update(new THREE.Vector3(BATTLESHIP_BOUNDS.east + 301, 2, BATTLESHIP_BERTH.z));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(BATTLESHIP_BOUNDS.east + 299, 2, BATTLESHIP_BERTH.z));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });
});
