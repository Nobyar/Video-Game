import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_CASINOS } from '@game/shared';
import { CASINO_PALETTE, CASINO_SIGN, casinoParts, casinoSigns, IslaCasinosView } from './isla-casinos-view';

describe("Isla Larga's casinos view", () => {
  it('draws the row in four meshes and under 20k triangles', () => {
    const view = new IslaCasinosView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-casino-walls', 'isla-casino-glass', 'isla-casino-lights', 'isla-casino-signs']);
    const tris = meshes.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(20000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_CASINOS[0]!.east + 10, 2, ISLA_CASINOS[0]!.north));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('faces each casino east, over the promenade: the marquee and blade sign out front, nothing out the back', () => {
    expect(CASINO_PALETTE.length).toBeGreaterThanOrEqual(ISLA_CASINOS.length);
    for (const c of ISLA_CASINOS) {
      const { body, glass, lights } = casinoParts(c);
      const box = new THREE.Box3();
      for (const g of [...body, ...glass, ...lights]) {
        g.computeBoundingBox();
        box.union(g.boundingBox!);
      }
      expect(box.min.y).toBeCloseTo(0, 6);
      expect(box.max.y).toBeGreaterThan(c.height + 3);
      expect(box.min.x, c.name).toBeGreaterThan(c.west - 0.1);
      expect(box.max.x - c.east, c.name).toBeGreaterThan(2);
      // Out front no further than the room left before the promenade.
      expect(box.max.x - c.east, c.name).toBeLessThan(3);
      expect(box.min.z, c.name).toBeGreaterThan(c.north - 0.4);
      expect(box.max.z, c.name).toBeLessThan(c.south + 0.4);
      for (const g of [...body, ...glass, ...lights]) g.dispose();
    }
  });

  it('puts each name sign proud of the front, on its own row of the sheet', () => {
    const g = casinoSigns();
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv');
    expect(uv.count).toBe(ISLA_CASINOS.length * 4);
    ISLA_CASINOS.forEach((c, i) => {
      const vs = [0, 1, 2, 3].map((k) => uv.getY(i * 4 + k));
      expect(Math.min(...vs)).toBeCloseTo(1 - (i + 1) / ISLA_CASINOS.length, 6);
      expect(Math.max(...vs)).toBeCloseTo(1 - i / ISLA_CASINOS.length, 6);
      for (let k = 0; k < 4; k++) expect(pos.getX(i * 4 + k)).toBeCloseTo(c.east + CASINO_SIGN.proud + 0.01, 2);
    });
    g.dispose();
  });
});
