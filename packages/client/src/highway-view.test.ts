import { describe, expect, it } from 'vitest';
import { CROSSING_Z, DIVIDER_HEIGHT, HIGHWAY_DECK_WIDTH, HIGHWAY_EAST, HIGHWAY_WEST, HIGHWAY_WIDTH, ISLA_WEST_SHORE, WATER_LEVEL } from '@game/shared';
import { deckParts, HighwayView, paintParts, PIER_XS, proxyParts } from './highway-view';
import * as THREE from 'three/webgpu';

const flatSeabed = () => WATER_LEVEL - 6;

const bounds = (parts: THREE.BufferGeometry[]): THREE.Box3 => {
  const box = new THREE.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  return box;
};

describe('highway view', () => {
  it('spans no more than a girder can between supports, and no pier stands on the reef wall\'s dive site', () => {
    const supports = [HIGHWAY_WEST, ...PIER_XS, ISLA_WEST_SHORE];
    for (let i = 1; i < supports.length; i++) expect(supports[i]! - supports[i - 1]!, `${supports[i - 1]}..${supports[i]}`).toBeLessThanOrEqual(90);
    for (const x of PIER_XS) expect(x < 240 || x > 300, `pier at ${x}`).toBe(true);
  });

  it('draws one deck the full width, parapet to parapet, with the low barriers on it', () => {
    const deck = bounds(deckParts(HIGHWAY_WEST, HIGHWAY_WEST + 200));
    expect(deck.min.z).toBeCloseTo(CROSSING_Z - HIGHWAY_DECK_WIDTH / 2, 2);
    expect(deck.max.z).toBeCloseTo(CROSSING_Z + HIGHWAY_DECK_WIDTH / 2, 2);
    // The paint stays on the roadway, between the sidewalk barriers.
    const paint = bounds(paintParts(HIGHWAY_WEST, HIGHWAY_WEST + 200));
    expect(paint.min.z).toBeGreaterThan(CROSSING_Z - HIGHWAY_WIDTH / 2);
    expect(paint.max.z).toBeLessThan(CROSSING_Z + HIGHWAY_WIDTH / 2);
    expect(DIVIDER_HEIGHT).toBeLessThan(1);
  });

  it('draws the whole length far off in a few hundred triangles', () => {
    const parts = proxyParts();
    const tris = parts.reduce((n, g) => n + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
    expect(tris).toBeLessThan(1000);
    const box = bounds(parts);
    expect(box.min.x).toBeLessThanOrEqual(HIGHWAY_WEST + 1);
    expect(box.max.x).toBeGreaterThanOrEqual(HIGHWAY_EAST - 1);
  });

  it('shows only the cells near the camera and frees everything it built', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    // The first few frames draw every cell, so each is on the GPU from the start.
    view.update(43, -9);
    expect(view.visibleCells()).toBe(2);
    for (let i = 0; i < 3; i++) view.update(43, -9);
    expect(view.visibleCells()).toBe(1);
    view.update(300, -9);
    expect(view.visibleCells()).toBe(2);
    view.update(300, 2000);
    expect(view.visibleCells()).toBe(0);
    view.dispose();
  });

  it('lights up only after dusk: lamp lenses and deck pools, hidden (no draws) by day', () => {
    const mat = () => new THREE.MeshStandardNodeMaterial();
    const view = new HighwayView({ asphalt: mat(), concrete: mat() }, flatSeabed, 300);
    const names = ['highway-lamp-lenses', 'highway-light-pools'];
    const shown = () => names.map((n) => view.group.getObjectByName(n)!.visible);
    view.setNight(0);
    expect(shown()).toEqual([false, false]);
    view.setNight(1);
    expect(shown()).toEqual([true, true]);
    view.dispose();
  });
});
