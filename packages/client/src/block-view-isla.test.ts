import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY_WITH_BASE, ISLA_LARGA } from '@game/shared';
import { buildStreets } from './block-view';

describe("the streets' Isla Larga meshes", () => {
  it("keep the island's ground and streets out of the mainland's meshes, so they cull with the island", () => {
    const m = () => new THREE.MeshStandardNodeMaterial();
    const streets = buildStreets(CITY_WITH_BASE, { asphalt: m(), sidewalk: m(), concrete: m(), sand: m(), grass: m() });
    const meshes = streets.group.children as THREE.Mesh[];
    const isla = meshes.filter((o) => o.name.endsWith('-isla'));
    expect(isla.map((o) => o.name)).toEqual(expect.arrayContaining(['roads-isla', 'sand-isla', 'kerbs-isla']));
    const triangles = (o: THREE.Mesh) => (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3;
    expect(isla.reduce((n, o) => n + triangles(o), 0)).toBeGreaterThan(5000);
    // Every Isla mesh is the island's alone (its ground, beach and streets), so it culls as the island does.
    for (const o of isla) {
      o.geometry.computeBoundingBox();
      expect(o.geometry.boundingBox!.min.x, o.name).toBeGreaterThan(ISLA_LARGA.west - 40);
    }
    streets.dispose();
  });
});
