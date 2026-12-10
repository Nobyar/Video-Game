import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { JET_CENTER, JET_HANGAR, JET_LOUNGE, jetHangarBoxes, jetLoungeBoxes } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The jet centre's buildings south of the runway (shared world/private-aviation.ts has the plan and colliders): the
 * lounge, white render with a glass front to the stands and a dark roof edge, sofas and a desk inside; and the private
 * hangar, a pale grey metal shed with a shallow gable. One vertex-coloured mesh for both, and one for the two name
 * boards on one canvas sheet (two draws), hidden past the draw distance.
 */
const RENDER = 0xf1efe9;
const TRIM = 0x34383c;
const GLASS = 0x26444f;
const FLOOR = 0xb8b3a8;
const SOFA = 0x3d4b5c;
const DESK = 0x8a6a4a;
const SHED = 0xc9cdd1;
const SHED_DARK = 0x9aa0a6;
const INSIDE = 0x6f7378;

const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);
const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): THREE.BufferGeometry =>
  solid(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color);
const fromBox = (b: { x: number; y: number; z: number; hx: number; hy: number; hz: number }, color: number): THREE.BufferGeometry =>
  slab(b.x - b.hx, b.x + b.hx, b.y - b.hy, b.y + b.hy, b.z - b.hz, b.z + b.hz, color);

/** The boards: the lounge's over its glass front, the hangar's over its door, both facing north to the stands. */
export const JET_SIGNS = [
  { text: JET_CENTER.name.toUpperCase(), x: (JET_LOUNGE.west + JET_LOUNGE.east) / 2, y: JET_LOUNGE.height + 1.1, z: JET_LOUNGE.north - 0.12, width: 22, height: 1.6 },
  { text: 'PRIVATE HANGAR', x: (JET_HANGAR.west + JET_HANGAR.east) / 2, y: JET_HANGAR.doorHead + 0.75, z: JET_HANGAR.north - 0.12, width: 18, height: 1.2 },
] as const;

/** The lounge's drawn parts (non-indexed, vertex-coloured). */
export function loungeParts(): THREE.BufferGeometry[] {
  const L = JET_LOUNGE;
  const [nw, ne, nl, south, wn, ws, wl, east, roof, desk] = jetLoungeBoxes();
  const out: THREE.BufferGeometry[] = [];
  // The glass front: the piers and the lintel in glass, with mullions every 2.5 m and a dark band at the floor.
  for (const b of [nw!, ne!, nl!]) out.push(fromBox(b, GLASS));
  for (let x = L.west + 2.5; x < L.east - 1; x += 2.5) {
    const mid = (L.west + L.east) / 2;
    if (Math.abs(x - mid) < L.door / 2) continue;
    out.push(slab(x - 0.06, x + 0.06, 0, L.height, L.north - 0.04, L.north + L.wall + 0.04, TRIM));
  }
  out.push(slab(L.west, L.east, 0, 0.3, L.north - 0.03, L.north + L.wall + 0.03, TRIM));
  // The other walls in white render, the roof with a dark fascia proud of the walls, a floor inside.
  for (const b of [south!, wn!, ws!, wl!, east!]) out.push(fromBox(b, RENDER));
  out.push(fromBox(roof!, RENDER));
  out.push(slab(L.west - 0.6, L.east + 0.6, L.height + L.roof - 0.1, L.height + L.roof + 0.5, L.north - 0.6, L.south + 0.6, TRIM));
  out.push(slab(L.west + L.wall, L.east - L.wall, 0, 0.04, L.north + L.wall, L.south - L.wall, FLOOR));
  // Inside: the reception desk and two rows of sofas, either side of the walk from the landside door to it.
  out.push(fromBox(desk!, DESK));
  const mid = (L.west + L.east) / 2;
  for (const side of [-1, 1]) {
    for (const z of [L.north + 3.5, L.south - 3.5]) {
      const x = mid + side * 10;
      out.push(slab(x - 3, x + 3, 0, 0.45, z - 0.9, z + 0.9, SOFA));
      // Backs to the nearer wall, so each row faces the walk.
      const back = z < (L.north + L.south) / 2 ? -1 : 1;
      out.push(slab(x - 3, x + 3, 0.45, 0.95, z + back * 0.6 - (back < 0 ? 0.3 : 0), z + back * 0.6 + (back > 0 ? 0.3 : 0), SOFA));
    }
  }
  return out;
}

/** The hangar's drawn parts: the shed's walls and roof slab, a gable over it, the open door's frame and a dark floor. */
export function hangarParts(): THREE.BufferGeometry[] {
  const H = JET_HANGAR;
  const [back, west, east, pw, pe, lintel, roof] = jetHangarBoxes();
  const out: THREE.BufferGeometry[] = [];
  for (const b of [back!, west!, east!, pw!, pe!, lintel!]) out.push(fromBox(b, SHED));
  out.push(fromBox(roof!, SHED_DARK));
  // The gable: a shallow ridge running north to south over the slab.
  const width = H.east - H.west;
  const rise = H.ridge - H.eave - H.roof;
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2 - 0.4, 0);
  shape.lineTo(width / 2 + 0.4, 0);
  shape.lineTo(0, rise);
  shape.closePath();
  const gable = new THREE.ExtrudeGeometry(shape, { depth: H.south - H.north + 0.8, bevelEnabled: false }).translate((H.west + H.east) / 2, H.eave + H.roof, H.north - 0.4);
  out.push(solid(gable, SHED_DARK));
  // The door's frame, a band at the eaves and the floor inside.
  const mid = (H.west + H.east) / 2;
  out.push(slab(mid - H.door / 2 - 0.3, mid - H.door / 2, 0, H.doorHead, H.north - 0.1, H.north + H.wall + 0.1, TRIM));
  out.push(slab(mid + H.door / 2, mid + H.door / 2 + 0.3, 0, H.doorHead, H.north - 0.1, H.north + H.wall + 0.1, TRIM));
  out.push(slab(mid - H.door / 2 - 0.3, mid + H.door / 2 + 0.3, H.doorHead - 0.3, H.doorHead, H.north - 0.1, H.north + H.wall + 0.1, TRIM));
  out.push(slab(H.west + H.wall, H.east - H.wall, 0, 0.04, H.north + H.wall, H.south - H.wall, INSIDE));
  return out;
}

/** Both boards as one geometry: each a plane facing north, its uvs on its own row of the sheet. */
export function jetSigns(): THREE.BufferGeometry {
  const rows = JET_SIGNS.length;
  const faces = JET_SIGNS.map((s, i) => {
    const g = new THREE.PlaneGeometry(s.width, s.height).rotateY(Math.PI).translate(s.x, s.y, s.z);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / rows);
    return g;
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

const SHEET = { width: 1024, row: 80 } as const;

/** The sign sheet: each row a dark board with the name in white, and a gold rule under it. */
function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = SHEET.width;
  c.height = SHEET.row * JET_SIGNS.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  JET_SIGNS.forEach((s, i) => {
    const y = i * SHEET.row;
    g.fillStyle = '#20262c';
    g.fillRect(0, y, SHEET.width, SHEET.row);
    g.fillStyle = '#c9a24a';
    g.fillRect(40, y + SHEET.row - 12, SHEET.width - 80, 3);
    g.fillStyle = '#f4f2ec';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = 'Arial, Helvetica, sans-serif';
    let size = 52;
    g.font = `600 ${size}px ${family}`;
    const room = SHEET.width - 120;
    const wide = g.measureText(s.text).width;
    if (wide > room) size = Math.floor((size * room) / wide);
    g.font = `600 ${size}px ${family}`;
    g.fillText(s.text, SHEET.width / 2, y + SHEET.row / 2 - 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class JetCenterView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` (measured to the apron's nearest edge). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'jet-center';
    const parts = [...loungeParts(), ...hangarParts()];
    const buildings = new THREE.Mesh(mergeGeometries(parts, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
    for (const p of parts) p.dispose();
    buildings.name = 'jet-center-buildings';
    buildings.castShadow = shadows;
    buildings.receiveShadow = true;
    this.group.add(buildings);
    this.materials.push(buildings.material as THREE.Material);

    const sheet = signSheet();
    const face = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x20262c);
    const signs = new THREE.Mesh(jetSigns(), face);
    signs.name = 'jet-center-signs';
    signs.receiveShadow = true;
    this.group.add(signs);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const dx = Math.max(JET_CENTER.west - camera.x, 0, camera.x - JET_CENTER.east);
    const dz = Math.max(JET_CENTER.north - camera.z, 0, camera.z - JET_CENTER.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
