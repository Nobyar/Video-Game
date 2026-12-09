import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { ISLA_STAGE_SITE, STAGE_DECK } from '@game/shared';
import { IslaStageView, stageBanner, stageParts } from './isla-stage-view';

const tris = (g: THREE.BufferGeometry): number => (g.index ? g.index.count : g.getAttribute('position').count) / 3;

describe("Isla Larga's music stage view", () => {
  it('draws it in four meshes and under 30k triangles, hidden from afar', () => {
    const view = new IslaStageView(false, 720);
    const meshes: THREE.Mesh[] = [];
    view.group.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o as THREE.Mesh));
    expect(meshes.map((m) => m.name)).toEqual(['isla-stage-body', 'isla-stage-lights', 'isla-stage-fabric', 'isla-stage-banner']);
    expect(meshes.reduce((n, m) => n + tris(m.geometry), 0)).toBeLessThan(30000);
    view.update(new THREE.Vector3(0, 0, 0));
    expect(view.group.visible).toBe(false);
    view.update(new THREE.Vector3(ISLA_STAGE_SITE.west, 1.7, ISLA_STAGE_SITE.south + 20));
    expect(view.group.visible).toBe(true);
    view.dispose();
  });

  it('keeps it on its site, the roof over the deck, the screen and banner facing the lawn', () => {
    const parts = stageParts();
    const box = new THREE.Box3();
    for (const g of [...parts.body, ...parts.lights, ...parts.fabric]) {
      g.computeBoundingBox();
      box.union(g.boundingBox!);
    }
    const s = ISLA_STAGE_SITE;
    expect(box.min.x).toBeGreaterThan(s.west - 0.1);
    expect(box.max.x).toBeLessThan(s.east + 0.1);
    expect(box.min.z).toBeGreaterThan(s.north - 0.1);
    expect(box.max.z).toBeLessThan(s.south + 0.1);
    expect(box.max.y).toBeGreaterThan(STAGE_DECK.roof);
    // The screen's bands and the lenses face south, toward the lawn.
    for (const g of parts.lights) {
      g.computeVertexNormals();
      expect(g.getAttribute('normal').getZ(0)).toBeGreaterThan(0.5);
    }
    const banner = stageBanner();
    banner.computeBoundingBox();
    expect(banner.boundingBox!.min.z).toBeGreaterThan(STAGE_DECK.south);
    banner.dispose();
    for (const g of [...parts.body, ...parts.lights, ...parts.fabric]) g.dispose();
  });
});
