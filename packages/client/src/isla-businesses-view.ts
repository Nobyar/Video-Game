import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_BUSINESS, ISLA_BUSINESSES, ISLA_BUSINESSES_BOUNDS, type IslaBusiness } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Downtown Isla Larga's shops and offices (shared world/isla-businesses.ts has the lots and colliders): each built to
 * the sidewalk, with a glass shopfront between slim mullions, a door in the middle, a striped awning over it and the
 * shop's name on a board above, then rows of windows on the floors over it to a parapet with a coping and a few
 * rooftop units.
 *
 * Three draws for the whole of downtown (the buildings merged into one vertex-coloured mesh, the glass into one, the
 * signs into one on a single sheet), hidden past the draw distance so they cost nothing from the mainland.
 */

/** Facades, sRGB: white, cream, sand, coral, aqua, butter, pale grey and terracotta. */
export const FACADE: readonly number[] = [0xf3f1ea, 0xeee2c8, 0xd9c6a4, 0xe8a08a, 0x9fd0cc, 0xf0d98c, 0xcfd3d4, 0xc97b5a];
/** Awning stripes (two colours each) and the sign board's ground and ink to match. */
export const AWNINGS: readonly { a: number; b: number; ground: string; ink: string }[] = [
  { a: 0x1f6f8b, b: 0xf4f4ef, ground: '#1f6f8b', ink: '#ffffff' },
  { a: 0xc8553d, b: 0xf6efe2, ground: '#f6efe2', ink: '#a33c28' },
  { a: 0x2e7d4f, b: 0xf2f2ea, ground: '#2e7d4f', ink: '#fdfbf2' },
  { a: 0xe0a526, b: 0x3a2e1f, ground: '#3a2e1f', ink: '#f2c24a' },
  { a: 0x6b3f8f, b: 0xf1ecf6, ground: '#f1ecf6', ink: '#55307a' },
  { a: 0x1b2a3a, b: 0xd9dee4, ground: '#1b2a3a', ink: '#e7edf3' },
];
const MULLION = 0x2a2d30;
const COPING = 0xf7f6f2;
const BASE = 0x6f6a62;
const UNIT = 0xb9bdbf;

/** The sign board over the awning: its height, how far its centre sits over the shop floor, how far proud. */
export const SHOP_SIGN = { height: 1.05, y: ISLA_BUSINESS.ground - 0.55, proud: 0.1 } as const;
const SHEET = { width: 1024, row: 96 } as const;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

const YAW: Record<IslaBusiness['facing'], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };

/** Frontage and depth of a lot, whichever way it faces. */
function size(b: IslaBusiness): [number, number] {
  const ns = b.facing === 'e' || b.facing === 'w';
  return ns ? [b.south - b.north, b.east - b.west] : [b.east - b.west, b.south - b.north];
}

/** The matrix that turns a building built facing +z round its centre onto its lot. */
const placing = (b: IslaBusiness): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(YAW[b.facing]).setPosition((b.west + b.east) / 2, 0, (b.north + b.south) / 2);

/** One building's parts, built facing +z round its centre, then put on its lot: `body` and `glass`. */
export function businessParts(b: IslaBusiness): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] } {
  const { ground, floor } = ISLA_BUSINESS;
  const [w, d] = size(b);
  const [hw, hd] = [w / 2, d / 2];
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const face = FACADE[b.colour % FACADE.length]!;
  const aw = AWNINGS[b.awning % AWNINGS.length]!;
  const top = b.height;
  // The shell, set back at the shopfront so the glass sits in a recess under the fascia.
  const recess = 0.35;
  body.push(solid(w, top - ground, d, 0, ground + (top - ground) / 2, 0, face));
  body.push(solid(w, ground, d - recess, 0, ground / 2, -recess / 2, face));
  // Piers at the shopfront's ends, a dark base course, and the fascia band over the glass.
  for (const s of [-1, 1]) body.push(solid(0.6, ground, recess, s * (hw - 0.3), ground / 2, hd - recess / 2, face));
  body.push(solid(w + 0.06, 0.45, d + 0.06, 0, 0.225, 0, BASE));
  body.push(solid(w, 0.5, 0.08, 0, ground - 0.25, hd + 0.04, COPING));
  // The shopfront: glass from a low stall riser up to the transom, mullions every ~2.4 m, a door in the middle.
  const gz = hd - recess;
  const span = w - 1.2;
  body.push(solid(span, 0.5, 0.12, 0, 0.25, gz + 0.06, MULLION));
  body.push(solid(span, 0.12, 0.14, 0, ground - 1.25, gz + 0.07, MULLION));
  glass.push(solid(span, ground - 1.85, 0.04, 0, 0.5 + (ground - 1.85) / 2, gz + 0.02, 0xffffff));
  const bays = Math.max(2, Math.round(span / 2.4));
  for (let i = 0; i <= bays; i++) body.push(solid(0.1, ground - 1.25, 0.14, -span / 2 + (i * span) / bays, (ground - 1.25) / 2, gz + 0.07, MULLION));
  body.push(solid(1.9, 2.4, 0.16, 0, 1.2, gz + 0.08, MULLION));
  glass.push(solid(1.6, 2.2, 0.04, 0, 1.15, gz + 0.17, 0xffffff));
  // The awning: two stripes' worth of slats sloping out over the sidewalk, and its valance.
  const reach = 1.8;
  const drop = 0.6;
  const slope = Math.atan2(drop, reach);
  const slats = Math.max(6, Math.round(span / 0.9));
  for (let i = 0; i < slats; i++) {
    const sw = span / slats;
    const g = new THREE.BoxGeometry(sw, 0.05, Math.hypot(reach, drop)).rotateX(slope).translate(-span / 2 + sw * (i + 0.5), ground - 1.4 - drop / 2, hd + reach / 2);
    body.push(paint(g.toNonIndexed(), i % 2 ? aw.b : aw.a));
  }
  body.push(solid(span, 0.25, 0.04, 0, ground - 1.4 - drop - 0.12, hd + reach, aw.a));
  // The sign board's backing (its face is drawn from the sheet).
  body.push(solid(span * 0.8 + 0.2, SHOP_SIGN.height + 0.16, SHOP_SIGN.proud, 0, SHOP_SIGN.y, hd + SHOP_SIGN.proud / 2, MULLION));
  // The floors over the shop: a row of windows each, front and back, and a band at each floor.
  const across = Math.max(2, Math.floor(w / 3));
  for (let f = 0; f < b.floors; f++) {
    const y = ground + f * floor + 1.7;
    body.push(solid(w + 0.12, 0.16, d + 0.12, 0, ground + f * floor + 0.05, 0, COPING));
    for (let i = 0; i < across; i++) {
      const x = -hw + (w / across) * (i + 0.5);
      for (const s of [1, -1]) {
        body.push(solid(1.5, 1.75, 0.06, x, y, s * (hd + 0.03), COPING));
        glass.push(solid(1.3, 1.55, 0.04, x, y, s * (hd + 0.06), 0xffffff));
      }
    }
    // A window or two in each side wall where it stands clear of a neighbour's (the upper floors only).
    for (const s of [-1, 1]) {
      body.push(solid(0.06, 1.75, 1.5, s * (hw + 0.03), y, 0, COPING));
      glass.push(solid(0.04, 1.55, 1.3, s * (hw + 0.06), y, 0, 0xffffff));
    }
  }
  // The parapet and its coping, and the rooftop units.
  const p = 0.9;
  const t = 0.25;
  body.push(solid(w, p, t, 0, top + p / 2, hd - t / 2, face), solid(w, p, t, 0, top + p / 2, -hd + t / 2, face));
  body.push(solid(t, p, d - 2 * t, hw - t / 2, top + p / 2, 0, face), solid(t, p, d - 2 * t, -hw + t / 2, top + p / 2, 0, face));
  body.push(solid(w + 0.2, 0.1, d + 0.2, 0, top + p + 0.05, 0, COPING));
  body.push(solid(1.6, 1, 1.2, -hw * 0.4, top + 0.5, -hd * 0.3, UNIT), solid(1.2, 0.8, 1.2, hw * 0.35, top + 0.4, -hd * 0.45, UNIT));
  const m = placing(b);
  for (const g of [...body, ...glass]) g.applyMatrix4(m);
  return { body, glass };
}

/** Every sign face as one geometry: each a plane over its shop's awning, its uvs on its row of the sheet. */
export function businessSigns(): THREE.BufferGeometry {
  const rows = ISLA_BUSINESSES.length;
  const faces = ISLA_BUSINESSES.map((b, i) => {
    const [w, d] = size(b);
    const g = new THREE.PlaneGeometry((w - 1.2) * 0.8, SHOP_SIGN.height).translate(0, SHOP_SIGN.y, d / 2 + SHOP_SIGN.proud + 0.005);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / rows);
    return g.applyMatrix4(placing(b));
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

/** The sign sheet: one row per business, its name in its awning's colours. */
function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = SHEET.width;
  c.height = SHEET.row * ISLA_BUSINESSES.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  ISLA_BUSINESSES.forEach((b, i) => {
    const aw = AWNINGS[b.awning % AWNINGS.length]!;
    const y = i * SHEET.row;
    g.fillStyle = aw.ground;
    g.fillRect(0, y, SHEET.width, SHEET.row);
    g.strokeStyle = aw.ink;
    g.lineWidth = 4;
    g.strokeRect(8, y + 8, SHEET.width - 16, SHEET.row - 16);
    g.fillStyle = aw.ink;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = i % 2 ? 'Georgia, "Times New Roman", serif' : '"Helvetica Neue", Arial, sans-serif';
    const room = SHEET.width - 80;
    let px = 62;
    g.font = `700 ${px}px ${family}`;
    const text = b.name.toUpperCase();
    const wide = g.measureText(text).width;
    if (wide > room) px = Math.floor((px * room) / wide);
    g.font = `700 ${px}px ${family}`;
    g.fillText(text, SHEET.width / 2, y + SHEET.row / 2 + 2);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaBusinessesView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` (measured to downtown's nearest edge). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-businesses';
    const parts = ISLA_BUSINESSES.map(businessParts);
    const bodies = parts.flatMap((p) => p.body);
    const panes = parts.flatMap((p) => p.glass);
    const blocks = new THREE.Mesh(mergeGeometries(bodies, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 }));
    blocks.name = 'isla-shops';
    blocks.castShadow = shadows;
    blocks.receiveShadow = true;
    const glass = new THREE.Mesh(mergeGeometries(panes, false)!, new THREE.MeshStandardNodeMaterial({ color: 0x35505e, roughness: 0.1, metalness: 0.5 }));
    glass.name = 'isla-shop-glass';
    for (const g of [...bodies, ...panes]) g.dispose();
    const sheet = signSheet();
    const face = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0 });
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x333333);
    const signs = new THREE.Mesh(businessSigns(), face);
    signs.name = 'isla-shop-signs';
    signs.receiveShadow = true;
    this.group.add(blocks, glass, signs);
    this.materials.push(blocks.material as THREE.Material, glass.material as THREE.Material, face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_BUSINESSES_BOUNDS;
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
