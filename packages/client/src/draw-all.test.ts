import * as THREE from 'three/webgpu';
import { describe, expect, it } from 'vitest';
import { drawAll } from './draw-all';
import { SHADOW_ONLY_LAYER } from './shadow-casters';

describe('drawAll', () => {
  it('draws shadow-only, hidden and culled meshes once, then puts the scene and camera back', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const shadowOnly = new THREE.Mesh();
    shadowOnly.layers.set(SHADOW_ONLY_LAYER);
    const hidden = new THREE.Mesh();
    hidden.visible = false;
    const plain = new THREE.Mesh();
    scene.add(shadowOnly, hidden, plain);
    const mask = camera.layers.mask;
    let seen: { shadow: boolean; hidden: boolean; culled: boolean } | null = null;
    await drawAll(scene, camera, async () => {
      seen = { shadow: camera.layers.test(shadowOnly.layers), hidden: hidden.visible, culled: plain.frustumCulled };
    });
    // A shadow caster the sun's camera hadn't reached yet still goes on the GPU (the soak's late kit-chunks:shadow).
    expect(seen).toEqual({ shadow: true, hidden: true, culled: false });
    expect(camera.layers.mask).toBe(mask);
    expect(camera.layers.test(shadowOnly.layers)).toBe(false);
    expect(hidden.visible).toBe(false);
    expect(plain.frustumCulled).toBe(true);
  });

  it('puts everything back when the draw fails', async () => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    const hidden = new THREE.Mesh();
    hidden.visible = false;
    scene.add(hidden);
    const mask = camera.layers.mask;
    await expect(drawAll(scene, camera, () => Promise.reject(new Error('lost')))).rejects.toThrow('lost');
    expect(camera.layers.mask).toBe(mask);
    expect(hidden.visible).toBe(false);
  });
});
