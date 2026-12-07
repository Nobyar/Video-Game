import type * as THREE from 'three/webgpu';

interface GeometriesLike {
  initGeometry(g: THREE.BufferGeometry): void;
}

/**
 * Keeps a list of the geometries the renderer has on the GPU (what renderer.info.memory.geometries counts), so a soak
 * that sees the count grow can say which geometries are new. Debug only: it reads, never changes, what's uploaded.
 */
export function trackGeometries(renderer: THREE.WebGPURenderer): { list(scene: THREE.Object3D): string[] } {
  const live = new Set<THREE.BufferGeometry>();
  const geometries = (renderer as unknown as { _geometries?: GeometriesLike })._geometries;
  if (geometries) {
    const init = geometries.initGeometry.bind(geometries);
    geometries.initGeometry = (g) => {
      init(g);
      live.add(g);
      const gone = (): void => { live.delete(g); g.removeEventListener('dispose', gone); };
      g.addEventListener('dispose', gone);
    };
  }
  return {
    list(scene) {
      const users = new Map<THREE.BufferGeometry, string>();
      scene.traverse((o) => {
        const g = (o as THREE.Mesh).geometry;
        if (!g || users.has(g)) return;
        let top: THREE.Object3D = o;
        while (top.parent && top.parent !== scene) top = top.parent;
        users.set(g, `${top.name || top.type}: ${o.parent?.name ?? ''}/${o.name || o.type}`);
      });
      return [...live].map((g) => users.get(g) ?? `(not in scene) ${g.name || g.type} ${g.getAttribute('position')?.count ?? 0} verts`).sort();
    },
  };
}
