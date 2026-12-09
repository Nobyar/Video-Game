import { describe, expect, it } from 'vitest';
import * as THREE from 'three/webgpu';
import { CITY_WITH_BASE, PRIVATE_ISLAND_LANDS, type Road } from '@game/shared';
import { buildStreets, markingRuns } from './block-view';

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

describe('road markings', () => {
  it('break for a road that crosses, not for one on the same line on another island', () => {
    const avenue: Road = { axis: 'ns', at: 0, width: 10, from: -100, to: 100 };
    const street: Road = { axis: 'ew', at: -40, width: 10, from: -60, to: 60 };
    const islandStreet: Road = { axis: 'ew', at: 40, width: 10, from: 300, to: 600 };
    expect(markingRuns(avenue, [avenue, street, islandStreet])).toEqual([[-100, -45], [-35, 100]]);
  });

  it('paint no crossings in the middle of the bay\'s streets', () => {
    // Every run's inner end (a zebra crossing) is at a road that reaches this one.
    const roads = CITY_WITH_BASE.roads;
    for (const road of roads) {
      for (const [a0, a1] of markingRuns(road, roads)) {
        for (const end of [a0, a1]) {
          if (end <= road.from || end >= road.to) continue;
          const crossed = roads.some((r) => r.axis !== road.axis && Math.abs(Math.abs(end - r.at) - r.width / 2) < 0.01 && road.at >= r.from - road.width / 2 && road.at <= r.to + road.width / 2);
          expect(crossed, `${road.axis} road at ${road.at}: a crossing at ${end}`).toBe(true);
        }
      }
    }
  });
});
