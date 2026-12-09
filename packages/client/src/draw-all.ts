import type * as THREE from 'three/webgpu';

/**
 * Draws `scene` once with everything loaded in it on the GPU, whichever way the camera faces: frustum culling off, hidden
 * meshes shown (the pocket buoys, aircraft out of range) and every layer on, then puts it all back. The renderer counts
 * only what it has drawn, so a mesh first drawn later reads as growth in the soak. The layers matter for the meshes only
 * the shadow pass draws (each kit cell's shadow caster, shadow-casters.ts): those go on the GPU when the sun's shadow
 * camera first covers their cell, which follows where the player has walked, so a cell first shadowed in lap 2 read as
 * up to ten geometries of growth (fort-furnish's run, 2026-12-07).
 */
export async function drawAll(scene: THREE.Object3D, camera: THREE.Camera, draw: () => Promise<unknown>): Promise<void> {
  const culled: THREE.Object3D[] = [];
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => {
    if (o.frustumCulled) {
      o.frustumCulled = false;
      culled.push(o);
    }
    if (!o.visible) {
      o.visible = true;
      hidden.push(o);
    }
  });
  const mask = camera.layers.mask;
  camera.layers.enableAll();
  try {
    await draw();
  } finally {
    camera.layers.mask = mask;
    for (const o of culled) o.frustumCulled = true;
    for (const o of hidden) o.visible = false;
  }
}
