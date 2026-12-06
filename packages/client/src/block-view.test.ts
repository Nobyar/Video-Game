import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY_WITH_BASE, PRIVATE_ISLAND_LANDS } from '@game/shared';
import { buildStreets } from './block-view';

const mat = () => new THREE.MeshStandardNodeMaterial();
const materials = () => ({ asphalt: mat(), sidewalk: mat(), concrete: mat(), sand: mat(), grass: mat() });
/** Each mesh's triangle count by name. */
const triangles = (group: THREE.Object3D): Record<string, number> =>
  Object.fromEntries(group.children.filter((m): m is THREE.Mesh => (m as THREE.Mesh).isMesh).map((m) => [m.name, (m.geometry.index?.count ?? m.geometry.getAttribute('position').count) / 3]));

describe('buildStreets', () => {
  it('keeps Cayo Sereno\'s beach and grass out of the mainland\'s meshes, in the offshore group drawn only within range', () => {
    const streets = buildStreets(CITY_WITH_BASE, materials());
    const without = buildStreets({ ...CITY_WITH_BASE, lands: CITY_WITH_BASE.lands.filter((l) => !PRIVATE_ISLAND_LANDS.includes(l)) }, materials());
    expect(Object.keys(triangles(streets.offshore)).sort()).toEqual(['island-grass-offshore', 'sand-offshore']);
    // The meshes drawn from everywhere are exactly what they are without the island (so it costs nothing at the spawn).
    expect(triangles(streets.group)).toEqual(triangles(without.group));
    expect(without.offshore.children).toHaveLength(0);
    streets.dispose();
    without.dispose();
  });
});
