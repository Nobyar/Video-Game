import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY_WITH_BASE, ISLA_LARGA } from '@game/shared';
import { buildStreets } from './block-view';
import { PROFILES } from './quality';

describe("the streets' Isla Larga meshes", () => {
  it("keep the island's ground and streets out of the mainland's meshes, so Low never draws them from the mainland", () => {
    const m = () => new THREE.MeshStandardNodeMaterial();
    const streets = buildStreets(CITY_WITH_BASE, { asphalt: m(), sidewalk: m(), concrete: m(), sand: m(), grass: m() });
    // The streets' own meshes (the offshore islands' group is a child too, with its own).
    const meshes = streets.group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh);
    const isla = meshes.filter((o) => o.name.endsWith('-isla'));
    expect(isla.map((o) => o.name)).toEqual(expect.arrayContaining(['roads-isla', 'sand-isla', 'kerbs-isla']));
    const triangles = (o: THREE.Mesh) => (o.geometry.index ? o.geometry.index.count : o.geometry.getAttribute('position').count) / 3;
    expect(isla.reduce((n, o) => n + triangles(o), 0)).toBeGreaterThan(5000);
    // Every Isla mesh lies past the Low camera's far plane (four draw distances) from the mainland's spawn (the origin).
    const far = PROFILES.low.drawDistance * 4;
    for (const o of isla) {
      o.geometry.computeBoundingSphere();
      const s = o.geometry.boundingSphere!;
      expect(s.center.length() - s.radius, o.name).toBeGreaterThan(far);
    }
    // ...and no mainland mesh reaches out to the island.
    for (const o of meshes.filter((m) => !m.name.endsWith('-isla'))) {
      o.geometry.computeBoundingBox();
      expect(o.geometry.boundingBox!.max.x, o.name).toBeLessThan(ISLA_LARGA.west);
    }
    streets.dispose();
  });
});
