import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CART_PATH_WIDTH, CART_PATHS, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE, type CartPath } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Cayo Sereno's built parts (shared world/private-island.ts has the plan): for now its cart paths, pale crushed-shell
 * paving laid just over the grass. One vertex-coloured mesh (one draw), hidden past the draw distance from the
 * island's edge, so nothing of it is drawn from the city.
 */
const PATH = 0xd9d2c0;
const PATH_EDGE = 0xb9b19c;
/** Paving height over the grass (the isle's grass is at 0.015). */
const PATH_Y = 0.03;

/** A flat ribbon along a cart path: its middle in the paving colour, a narrow darker edge each side. */
export function pathRibbon(path: CartPath, width = CART_PATH_WIDTH, y = PATH_Y): THREE.BufferGeometry {
  const pts = path.loop ? [...path.points, path.points[0]!] : path.points;
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const mid = new THREE.Color(PATH);
  const edge = new THREE.Color(PATH_EDGE);
  // Across the ribbon: edge, paving, paving, edge.
  const across = [-0.5, -0.42, 0.42, 0.5];
  const tones = [edge, mid, mid, edge];
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i]!;
    // The mitred normal at each point: the average of the two segments' normals (loops wrap round).
    const prev = pts[i - 1] ?? (path.loop ? pts[pts.length - 2]! : pts[i]!);
    const next = pts[i + 1] ?? (path.loop ? pts[1]! : pts[i]!);
    const n = (ax: number, az: number, bx: number, bz: number): [number, number] => {
      const l = Math.hypot(bx - ax, bz - az) || 1;
      return [-(bz - az) / l, (bx - ax) / l];
    };
    const n0 = i > 0 || path.loop ? n(prev[0], prev[1], x, z) : n(x, z, next[0], next[1]);
    const n1 = i < pts.length - 1 || path.loop ? n(x, z, next[0], next[1]) : n0;
    let [nx, nz] = [n0[0] + n1[0], n0[1] + n1[1]];
    const len = Math.hypot(nx, nz) || 1;
    [nx, nz] = [nx / len, nz / len];
    const miter = 1 / Math.max(0.5, nx * n1[0] + nz * n1[1]);
    across.forEach((a, k) => {
      pos.push(x + nx * a * width * miter, y, z + nz * a * width * miter);
      col.push(tones[k]!.r, tones[k]!.g, tones[k]!.b);
    });
  }
  for (let i = 0; i + 1 < pts.length; i++) {
    for (let k = 0; k < 3; k++) {
      const a = i * 4 + k;
      const b = (i + 1) * 4 + k;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Every drawn part of the island, non-indexed and vertex-coloured, to merge into one mesh. */
export function privateIslandParts(): THREE.BufferGeometry[] {
  // Round the ends of each path where it meets another, with a small disc of paving.
  const caps = CART_PATHS.filter((p) => !p.loop).flatMap((p) => [p.points[0]!, p.points[p.points.length - 1]!]).map(([x, z]) => paint(new THREE.CircleGeometry(CART_PATH_WIDTH / 2, 12).rotateX(-Math.PI / 2).translate(x, PATH_Y - 0.002, z).deleteAttribute('uv').toNonIndexed(), PATH));
  return [...CART_PATHS.map((p) => pathRibbon(p)), ...caps];
}

/** How far the island's parts reach from its middle (m), for the draw distance. */
const RADIUS = Math.hypot(PRIVATE_ISLAND.east - PRIVATE_ISLAND.west, PRIVATE_ISLAND.south - PRIVATE_ISLAND.north) / 2;

export class PrivateIslandView {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  private readonly reach: number;

  constructor(drawDistance: number) {
    this.reach = drawDistance + RADIUS;
    this.group.name = 'private-island';
    const parts = privateIslandParts();
    const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, this.material);
    for (const p of parts) p.dispose();
    mesh.name = 'private-island-ground';
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  update(camera: THREE.Vector3): void {
    this.group.visible = Math.hypot(camera.x - PRIVATE_ISLAND_CENTRE.x, camera.z - PRIVATE_ISLAND_CENTRE.z) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
    this.group.removeFromParent();
  }
}
