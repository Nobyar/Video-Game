import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEACH_UMBRELLA, ISLA_RESORT, ISLA_RESORTS, ISLA_RESORTS_BOUNDS, resortHeight, type IslaResort } from '@game/shared';
import { paint } from './rental-shack-view';
import { CANOPIES, canopy, lounger, WHITE } from './beach-view';

/**
 * Isla Larga's beach resorts (shared world/isla-resorts.ts): a hotel tower at the back of each lot with a balcony on
 * every room facing the sea, a lobby glazed across the ground floor under a canopy, and its name on the roof; in front,
 * a paved deck walled off from the promenade (a gate in the middle) round a pool lined with loungers and umbrellas.
 *
 * Five draws for both: the solids (vertex-coloured), the glass, the pool's water, the fabric (cushions, umbrellas,
 * the lobby canopy) and the rooftop names (one canvas sheet, unlit). Hidden past the draw distance.
 */

export const RESORT_PALETTE: readonly { body: number; accent: number; fabric: number; sign: string }[] = [
  { body: 0xf3e2c7, accent: 0x2f8f9d, fabric: CANOPIES[0], sign: '#2f8f9d' },
  { body: 0xf1f3f2, accent: 0xd9705a, fabric: CANOPIES[1], sign: '#d9705a' },
];
const STONE = 0xe9e1d0;
const PAVING = 0xd8cdb6;
const RAIL = 0xf7f7f5;

/** The rooftop name: its height, and how far above the roof its centre stands. */
export const RESORT_SIGN = { height: 2.4, above: 1.6 } as const;
const SHEET = { width: 1024, row: 128 } as const;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** One resort's parts in world space. */
export function resortParts(r: IslaResort): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; water: THREE.BufferGeometry[]; fabric: THREE.BufferGeometry[] } {
  const pal = RESORT_PALETTE[r.colour % RESORT_PALETTE.length]!;
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const fabric: THREE.BufferGeometry[] = [];
  const H = resortHeight(r);
  const S = ISLA_RESORT.storey;
  const len = r.south - r.north;
  const cz = (r.north + r.south) / 2;
  const tx = (r.west + r.towerEast) / 2;
  const depth = r.towerEast - r.west;
  const face = r.towerEast;
  // The tower, a darker plinth, and a parapet round the roof.
  body.push(solid(depth, H, len, tx, H / 2, cz, pal.body));
  body.push(solid(depth + 0.1, 0.5, len + 0.1, tx, 0.25, cz, 0x8c8577));
  body.push(solid(depth + 0.2, 0.6, len + 0.2, tx, H + 0.3, cz, pal.accent));
  // The lobby: glass across the ground floor's front, a canopy over its doors.
  glass.push(solid(0.06, S - 0.6, len - 2, face + 0.03, 0.5 + (S - 0.6) / 2, cz, 0xffffff));
  fabric.push(paint(new THREE.BoxGeometry(2.4, 0.12, 8).translate(face + 1.2, S - 0.1, cz).toNonIndexed(), pal.accent));
  for (const s of [-1, 1]) body.push(solid(0.1, S - 0.2, 0.1, face + 2.3, (S - 0.2) / 2, cz + s * 3.9, RAIL));
  // A balcony for every room on every floor above: a slab out over the deck, a white rail and glass panel along its
  // front, and the room's glass doors behind; dividers between rooms.
  const bays = Math.max(2, Math.floor(len / 4.2));
  for (let f = 1; f < r.storeys; f++) {
    const y = f * S;
    body.push(solid(1.4, 0.16, len - 0.6, face + 0.7, y, cz, STONE));
    body.push(solid(0.06, 0.06, len - 0.6, face + 1.37, y + 1.05, cz, RAIL));
    glass.push(solid(0.04, 0.9, len - 0.7, face + 1.37, y + 0.55, cz, 0xffffff));
    glass.push(solid(0.06, 2.3, len - 1.2, face + 0.03, y + 1.3, cz, 0xffffff));
    for (let b = 0; b <= bays; b++) body.push(solid(1.4, 1.1, 0.1, face + 0.7, y + 0.6, r.north + 0.3 + b * ((len - 0.6) / bays), pal.body));
  }
  // Windows down both ends and across the back.
  for (let f = 1; f < r.storeys; f++) {
    const y = f * S + 1.5;
    for (const z of [r.north - 0.03, r.south + 0.03]) for (let x = r.west + 1.6; x < r.towerEast - 1; x += 3) glass.push(solid(1.4, 1.5, 0.06, x, y, z, 0xffffff));
    for (let z = r.north + 2; z < r.south - 1.5; z += 3.2) glass.push(solid(0.06, 1.5, 1.4, r.west - 0.03, y, z, 0xffffff));
  }
  // The deck's paving, the pool's coping and water.
  const deckW = r.east - face;
  body.push(solid(deckW, 0.06, len, face + deckW / 2, 0.03, cz, PAVING));
  const p = r.pool;
  const [pw, pl] = [p.east - p.west, p.south - p.north];
  const [px, pz] = [(p.west + p.east) / 2, (p.north + p.south) / 2];
  body.push(solid(pw + 0.8, 0.12, 0.4, px, 0.06, p.north - 0.2, STONE), solid(pw + 0.8, 0.12, 0.4, px, 0.06, p.south + 0.2, STONE));
  body.push(solid(0.4, 0.12, pl, p.west - 0.2, 0.06, pz, STONE), solid(0.4, 0.12, pl, p.east + 0.2, 0.06, pz, STONE));
  water.push(new THREE.PlaneGeometry(pw, pl).rotateX(-Math.PI / 2).translate(px, 0.08, pz).toNonIndexed());
  // The deck's walls, capped, with gate piers either side of the gap in front.
  const { wall: wh, thick: t, gate } = ISLA_RESORT;
  const half = (len - gate) / 2;
  const walls: [number, number, number, number][] = [
    [deckW, t, face + deckW / 2, r.north + t / 2],
    [deckW, t, face + deckW / 2, r.south - t / 2],
    [t, half, r.east - t / 2, r.north + half / 2],
    [t, half, r.east - t / 2, r.south - half / 2],
  ];
  for (const [w, d, x, z] of walls) body.push(solid(w, wh, d, x, wh / 2, z, pal.body), solid(w + 0.1, 0.08, d + 0.1, x, wh + 0.04, z, STONE));
  for (const s of [-1, 1]) body.push(solid(0.6, 1.6, 0.6, r.east - t / 2, 0.8, cz + s * (gate / 2 + 0.3), pal.accent));
  // Loungers and umbrellas.
  const tint = new THREE.Color(pal.fabric);
  for (const l of r.loungers) {
    const m = new THREE.Matrix4().makeRotationY(l.yaw).setPosition(l.x, 0.06, l.z);
    const { frame, cushion } = lounger();
    for (const g of frame) body.push(paint(g.applyMatrix4(m).toNonIndexed(), WHITE.getHex()));
    for (const g of cushion) fabric.push(paint(g.applyMatrix4(m).toNonIndexed(), tint.getHex()));
    for (const g of [...frame, ...cushion]) g.dispose();
    if (l.umbrella) {
      const at = new THREE.Matrix4().makeTranslation(l.x, 0.06, l.z + 0.65);
      const pole = new THREE.CylinderGeometry(0.025, 0.025, BEACH_UMBRELLA.height, 6, 1, true).translate(0, BEACH_UMBRELLA.height / 2, 0).applyMatrix4(at);
      body.push(paint(pole.toNonIndexed(), 0xd9d4c7));
      pole.dispose();
      fabric.push(canopy(tint).applyMatrix4(at));
    }
  }
  for (const g of [...body, ...glass, ...water, ...fabric]) if (g.getAttribute('uv')) g.deleteAttribute('uv');
  for (const g of fabric) if (!g.getAttribute('normal')) g.computeVertexNormals();
  return { body, glass, water, fabric };
}

/** The rooftop names, one plane per resort facing the sea, each on its own row of the sheet. */
export function resortSigns(): THREE.BufferGeometry {
  const rows = ISLA_RESORTS.length;
  const faces = ISLA_RESORTS.map((r, i) => {
    const len = r.south - r.north;
    const g = new THREE.PlaneGeometry(len * 0.8, RESORT_SIGN.height)
      .rotateY(Math.PI / 2)
      .translate(r.towerEast - 0.6, resortHeight(r) + RESORT_SIGN.above, (r.north + r.south) / 2);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / rows);
    return g;
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = SHEET.width;
  c.height = SHEET.row * ISLA_RESORTS.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  ISLA_RESORTS.forEach((r, i) => {
    const pal = RESORT_PALETTE[r.colour % RESORT_PALETTE.length]!;
    const y = i * SHEET.row;
    g.clearRect(0, y, SHEET.width, SHEET.row);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = '"Futura", "Avenir Next", "Trebuchet MS", sans-serif';
    let px = 96;
    g.font = `600 ${px}px ${family}`;
    const wide = g.measureText(r.name).width;
    if (wide > SHEET.width - 40) px = Math.floor((px * (SHEET.width - 40)) / wide);
    g.font = `600 ${px}px ${family}`;
    g.fillStyle = pal.sign;
    g.fillText(r.name, SHEET.width / 2, y + SHEET.row / 2 + 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaResortsView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-resorts';
    const parts = ISLA_RESORTS.map(resortParts);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-resort-walls', parts.flatMap((p) => p.body), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.02 }), shadows);
    add('isla-resort-glass', parts.flatMap((p) => p.glass), new THREE.MeshStandardNodeMaterial({ color: 0x31475a, roughness: 0.06, metalness: 0.55 }), false);
    add('isla-resort-pool', parts.flatMap((p) => p.water), new THREE.MeshStandardNodeMaterial({ color: 0x3cc4d6, roughness: 0.04, metalness: 0.1 }), false);
    add('isla-resort-fabric', parts.flatMap((p) => p.fabric), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), shadows);
    const sheet = signSheet();
    const face = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide });
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x333333);
    const signs = new THREE.Mesh(resortSigns(), face);
    signs.name = 'isla-resort-signs';
    this.group.add(signs);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_RESORTS_BOUNDS;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
