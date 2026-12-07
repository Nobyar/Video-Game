import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_HOME, ISLA_HOMES, ISLA_HOMES_BOUNDS, type IslaHome } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's homes (shared world/isla-homes.ts has the lots and colliders): stucco houses of one or two storeys,
 * the ground floor on a low plinth, white bands between the floors, framed windows, a panelled front door under a
 * little canopy and a path down to the sidewalk, roofed in terracotta tiles on a hip or flat behind a white parapet.
 *
 * Two draws for the whole island (every house merged into one vertex-coloured mesh, every pane into one glass mesh),
 * hidden past the draw distance so they cost nothing from the mainland.
 */

/** The bay's stucco, sRGB: sand, coral, mint, sky, butter, blush, sage and white. */
export const STUCCO: readonly number[] = [0xead9bd, 0xe9a98f, 0xb9dcc8, 0xa9cde0, 0xf1dc9a, 0xeec3c4, 0xc7cfa8, 0xf2efe8];
const TILE = [0xb5562f, 0xa4482a, 0xc0683a] as const;
const TRIM = 0xf6f3ec;
const PLINTH = 0x8d8a83;
const DOOR = [0x5b3a24, 0x2f4f5f, 0x6b2d2a] as const;
const FRAME = 0xf8f8f4;
const SLAB = 0xa7a39b;
const PATH = 0xc9c3b6;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/**
 * A hip roof over a `w` by `d` rectangle at height y0, rising `rise` to a ridge along the longer side: two trapezoid
 * pitches and two triangular hips, non-indexed with normals and (unused) uvs.
 */
export function hipRoof(w: number, d: number, y0: number, rise: number, color: number): THREE.BufferGeometry {
  const [hx, hz] = [w / 2, d / 2];
  const alongX = w >= d;
  const inset = Math.min(hx, hz);
  // Ridge ends.
  const r0 = alongX ? [-hx + inset, y0 + rise, 0] : [0, y0 + rise, -hz + inset];
  const r1 = alongX ? [hx - inset, y0 + rise, 0] : [0, y0 + rise, hz - inset];
  const c = { nw: [-hx, y0, -hz], ne: [hx, y0, -hz], se: [hx, y0, hz], sw: [-hx, y0, hz] };
  const tris: number[][] = alongX
    ? [
        // North pitch (faces -z), south pitch (+z), west hip, east hip. Counter-clockwise seen from outside.
        [...c.nw, ...r0, ...r1], [...c.nw, ...r1, ...c.ne],
        [...c.se, ...r1, ...r0], [...c.se, ...r0, ...c.sw],
        [...c.sw, ...r0, ...c.nw],
        [...c.ne, ...r1, ...c.se],
      ]
    : [
        [...c.ne, ...r0, ...r1], [...c.ne, ...r1, ...c.se],
        [...c.sw, ...r1, ...r0], [...c.sw, ...r0, ...c.nw],
        [...c.nw, ...r0, ...c.ne],
        [...c.se, ...r1, ...c.sw],
      ];
  const pos = new Float32Array(tris.flat());
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.computeVertexNormals();
  // Each triangle must face up and out: flip any the winding above got upside down.
  const n = g.getAttribute('normal');
  for (let t = 0; t < pos.length / 9; t++) {
    if (n.getY(t * 3) >= 0) continue;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t * 9 + 3, t * 9 + 6];
      const tmp = [pos[a + k]!, pos[b + k]!];
      pos[a + k] = tmp[1]!;
      pos[b + k] = tmp[0]!;
    }
  }
  g.computeVertexNormals();
  return paint(g, color);
}

const YAW: Record<IslaHome['facing'], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };

/**
 * One house's parts, built facing +z (its front) round its own centre at ground level, then turned to face its street
 * and moved onto its lot: `body` merges into the vertex-coloured mesh, `glass` into the panes.
 */
export function homeParts(h: IslaHome): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] } {
  const { storey, plinth } = ISLA_HOME;
  const ns = h.facing === 'e' || h.facing === 'w';
  const w = ns ? h.south - h.north : h.east - h.west;
  const d = ns ? h.east - h.west : h.south - h.north;
  const [hw, hd] = [w / 2, d / 2];
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const wall = STUCCO[h.colour % STUCCO.length]!;
  const top = h.height;
  body.push(solid(w + 0.12, plinth, d + 0.12, 0, plinth / 2, 0, PLINTH));
  body.push(solid(w, top - plinth, d, 0, plinth + (top - plinth) / 2, 0, wall));
  // A white band at each upper floor, and a cornice under the roof.
  for (let s = 1; s < h.storeys; s++) body.push(solid(w + 0.14, 0.22, d + 0.14, 0, plinth + s * storey, 0, TRIM));
  body.push(solid(w + 0.2, 0.3, d + 0.2, 0, top - 0.15, 0, TRIM));
  // Windows: framed panes, front and back across the width, and on each side across the depth.
  const pane = (along: number, y: number, face: 'f' | 'b' | 'l' | 'r', wide: number): void => {
    const [fw, fh] = [wide, 1.45];
    const out = 0.05;
    if (face === 'f' || face === 'b') {
      const z = (face === 'f' ? 1 : -1) * (hd + out / 2);
      body.push(solid(fw + 0.24, fh + 0.24, out, along, y, z, FRAME));
      body.push(solid(fw + 0.5, 0.1, out * 3, along, y - fh / 2 - 0.17, z, TRIM));
      glass.push(solid(fw, fh, out, along, y, z + (face === 'f' ? 0.02 : -0.02), 0xffffff));
    } else {
      const x = (face === 'r' ? 1 : -1) * (hw + out / 2);
      body.push(solid(out, fh + 0.24, fw + 0.24, x, y, along, FRAME));
      body.push(solid(out * 3, 0.1, fw + 0.5, x, y - fh / 2 - 0.17, along, TRIM));
      glass.push(solid(out, fh, fw, x + (face === 'r' ? 0.02 : -0.02), y, along, 0xffffff));
    }
  };
  for (let s = 0; s < h.storeys; s++) {
    const y = plinth + s * storey + 1.55;
    // The front's ground floor has the door in the middle: a window either side of it.
    const front = s === 0 ? [-hw * 0.6, hw * 0.6] : [-hw * 0.6, 0, hw * 0.6];
    for (const a of front) pane(a, y, 'f', 1.3);
    for (const a of [-hw * 0.55, hw * 0.55]) pane(a, y, 'b', 1.2);
    for (const a of [-hd * 0.45, hd * 0.45]) {
      pane(a, y, 'l', 1);
      pane(a, y, 'r', 1);
    }
  }
  // The front door, its surround and a canopy over it, and a path out to the sidewalk.
  const door = DOOR[h.id % DOOR.length]!;
  body.push(solid(1.5, 2.55, 0.06, 0, plinth + 1.24, hd + 0.03, FRAME));
  body.push(solid(1.1, 2.25, 0.08, 0, plinth + 1.12, hd + 0.06, door));
  body.push(solid(2.2, 0.14, 1.1, 0, plinth + 2.75, hd + 0.55, TRIM));
  body.push(solid(1.6, 0.16, 1, 0, 0.08, hd + 0.5, PATH));
  body.push(solid(1.3, 0.03, ISLA_HOME.setback - 1, 0, 0.015, hd + 1 + (ISLA_HOME.setback - 1) / 2, PATH));
  // The roof.
  if (h.roof === 'hip') {
    const over = 0.5;
    body.push(solid(w + over * 2, 0.12, d + over * 2, 0, top + 0.06, 0, TRIM));
    body.push(hipRoof(w + over * 2, d + over * 2, top + 0.12, Math.min(w, d) * 0.28, TILE[h.id % TILE.length]!));
  } else {
    body.push(solid(w - 0.4, 0.06, d - 0.4, 0, top + 0.03, 0, SLAB));
    const [p, t] = [0.8, 0.25];
    body.push(solid(w + 0.1, p, t, 0, top + p / 2, hd - t / 2 + 0.05, wall), solid(w + 0.1, p, t, 0, top + p / 2, -hd + t / 2 - 0.05, wall));
    body.push(solid(t, p, d - 0.4, hw - t / 2 + 0.05, top + p / 2, 0, wall), solid(t, p, d - 0.4, -hw + t / 2 - 0.05, top + p / 2, 0, wall));
    body.push(solid(w + 0.3, 0.1, d + 0.3, 0, top + p + 0.05, 0, TRIM));
    // A rooftop air-conditioner.
    body.push(solid(1.1, 0.8, 0.8, hw * 0.4, top + 0.46, -hd * 0.4, 0xb8bcbd));
  }
  const m = new THREE.Matrix4().makeRotationY(YAW[h.facing]).setPosition((h.west + h.east) / 2, 0, (h.north + h.south) / 2);
  for (const g of [...body, ...glass]) g.applyMatrix4(m);
  return { body, glass };
}

export class IslaHomesView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` (measured to the homes' nearest edge). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-homes';
    const parts = ISLA_HOMES.map(homeParts);
    const bodies = parts.flatMap((p) => p.body);
    const panes = parts.flatMap((p) => p.glass);
    const houses = new THREE.Mesh(mergeGeometries(bodies, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }));
    houses.name = 'isla-houses';
    houses.castShadow = shadows;
    houses.receiveShadow = true;
    const glass = new THREE.Mesh(mergeGeometries(panes, false)!, new THREE.MeshStandardNodeMaterial({ color: 0x2c4150, roughness: 0.12, metalness: 0.5 }));
    glass.name = 'isla-house-glass';
    for (const g of [...bodies, ...panes]) g.dispose();
    this.group.add(houses, glass);
    this.materials.push(houses.material as THREE.Material, glass.material as THREE.Material);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_HOMES_BOUNDS;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
