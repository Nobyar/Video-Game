import { describe, expect, it } from 'vitest';
import { CITY, EAST_QUAY } from '@game/shared';
import { planDock } from './dock-plan';
import { FITTING_CELL, fittingCells } from './dock-view';

describe('dock fittings', () => {
  // One instanced draw for every cleat in the bay was drawn whole whenever any cleat was in range: 88k triangles on Low.
  it('are instanced per square of docks, so each square culls on its own', () => {
    const plan = planDock(CITY.lands, EAST_QUAY);
    const cells = fittingCells(plan.cleats);
    expect(cells.length).toBeGreaterThan(3);
    expect(cells.flat().length).toBe(plan.cleats.length);
    for (const cell of cells) {
      const xs = cell.map((f) => f.x);
      const zs = cell.map((f) => f.z);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(FITTING_CELL);
      expect(Math.max(...zs) - Math.min(...zs)).toBeLessThan(FITTING_CELL);
    }
  });
});

describe("Isla Larga's marina docks", () => {
  // Merged with the mainland's docks they'd share one mesh's bounds and be drawn (and counted on Low) from the spawn.
  it('draw in meshes of their own, apart from the mainland docks', async () => {
    const THREE = await import('three/webgpu');
    const { buildDocks } = await import('./dock-view');
    const { ISLA_MARINA_BOUNDS } = await import('@game/shared');
    const docks = buildDocks(CITY, { deck: new THREE.MeshStandardNodeMaterial(), timber: new THREE.MeshStandardNodeMaterial() });
    const meshes: InstanceType<typeof THREE.Mesh>[] = [];
    docks.group.traverse((o) => (o as InstanceType<typeof THREE.Mesh>).isMesh && meshes.push(o as InstanceType<typeof THREE.Mesh>));
    const isla = meshes.filter((m) => m.name.endsWith('-isla'));
    expect(isla.map((m) => m.name).sort()).toEqual(['dock-deck-isla', 'dock-rubber-isla', 'dock-timber-isla']);
    for (const m of isla) {
      m.geometry.computeBoundingBox();
      expect(m.geometry.boundingBox!.min.x).toBeGreaterThan(ISLA_MARINA_BOUNDS.west - 1);
    }
    for (const m of meshes.filter((k) => !k.name.endsWith('-isla'))) {
      m.geometry.computeBoundingBox();
      expect(m.geometry.boundingBox!.max.x).toBeLessThan(ISLA_MARINA_BOUNDS.west - 100);
    }
    docks.dispose();
  });
});
