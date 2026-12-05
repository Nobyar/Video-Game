import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { CITY_WITH_BASE, ISLA_BRIDGE, ISLA_LARGA } from '@game/shared';
import { bridgeOn as bridgeSpec, Causeway } from './water/causeway';
import { buildStreets } from './block-view';

const triangles = (o: THREE.Object3D, skip?: THREE.Object3D): number => {
  let n = 0;
  o.traverse((c) => {
    if (!(c as THREE.Mesh).isMesh || (c as THREE.InstancedMesh).isInstancedMesh) return;
    for (let p: THREE.Object3D | null = c; p; p = p.parent) if (p === skip) return;
    const g = (c as THREE.Mesh).geometry;
    n += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
  });
  return n;
};
const mat = () => new THREE.MeshBasicMaterial();

// Regression: merged into the city's meshes, the eastern islands' ground and the Isla Bridge were drawn in every view,
// and Low's street views on Lantern Point (380 m off across the bay) went over their triangle budget.
describe('the eastern islands from far off', () => {
  it('lays the islands\' ground in a group of its own, and the same ground in all', () => {
    const materials = { asphalt: mat(), sidewalk: mat(), concrete: mat(), sand: mat(), grass: mat() };
    const whole = buildStreets(CITY_WITH_BASE, materials);
    const split = buildStreets(CITY_WITH_BASE, materials, (b) => b.min.x > 120);
    expect(triangles(whole.far)).toBe(0);
    expect(triangles(split.far)).toBeGreaterThan(1000);
    expect(triangles(split.group)).toBe(triangles(whole.group));
    // Everything in the far group is on the islands' side of the channel, and nothing left behind is on an island.
    const box = new THREE.Box3().setFromObject(split.far);
    expect(box.min.x).toBeGreaterThan(120);
    const near = new THREE.Box3();
    for (const c of split.group.children) if (c !== split.far && c.name !== 'roads' && c.name !== 'kerbs' && c.name !== 'road-paint') near.expandByObject(c);
    expect(near.max.x).toBeLessThanOrEqual(ISLA_LARGA.west);
    split.far.visible = false;
    expect(split.far.parent).toBe(split.group);
    whole.dispose();
    split.dispose();
  });

  it('builds the Isla Bridge\'s fixed parts apart from the other bridges\'', () => {
    const spans = CITY_WITH_BASE.lands.filter((l) => l.kind === 'bridge').map(bridgeSpec);
    const materials = { concrete: mat(), metal: mat(), stucco: mat() };
    const whole = new Causeway(materials, -10, spans);
    const split = new Causeway(materials, -10, spans, undefined, new Set([ISLA_BRIDGE.name]));
    expect(triangles(whole.far)).toBe(0);
    expect(triangles(split.far)).toBeGreaterThan(500);
    expect(triangles(split.group)).toBe(triangles(whole.group));
    const box = new THREE.Box3();
    split.far.traverse((c) => {
      const g = (c as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (!g) return;
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (Number.isFinite(p.getX(i) + p.getY(i) + p.getZ(i))) box.expandByPoint(new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)));
      else throw new Error(`${c.name} has a vertex that is not a number`);
    });
    expect(box.min.x).toBeGreaterThan(ISLA_BRIDGE.west - 30);
    expect(box.max.x).toBeLessThan(ISLA_BRIDGE.east + 30);
    expect(Math.abs((box.min.z + box.max.z) / 2 - (ISLA_BRIDGE.north + ISLA_BRIDGE.south) / 2)).toBeLessThan(3);
    whole.dispose();
    split.dispose();
  });

  it('leaves Isla Larga\'s empty streets unlit for now', () => {
    expect(CITY_WITH_BASE.lamps.filter((l) => l.x > ISLA_LARGA.west - 1)).toHaveLength(0);
  });
});
