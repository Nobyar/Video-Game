import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_CASINOS, ISLA_CASINOS_BOUNDS, type IslaCasino } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's boardwalk casinos (shared world/isla-casinos.ts): art deco fronts looking over the boardwalk, in white
 * stucco with coloured pilasters and eyebrow ledges up to a stepped crown, glass doors in a gold frame under a marquee
 * edged with bulbs, the casino's name in lights across the front and a blade sign on the corner.
 *
 * Four draws for the row: the buildings (vertex-coloured), the glass, the lights (unlit, so they read as lit by day and
 * night) and the name signs (one canvas sheet, unlit). Hidden past the draw distance.
 */

/** Each casino's accent (pilasters, ledges) and its lights' colour. */
export const CASINO_PALETTE: readonly { accent: number; light: number; sign: string; glow: string }[] = [
  { accent: 0xd9a441, light: 0xffd36b, sign: '#2a1a05', glow: '#ffd36b' },
  { accent: 0x2fa3a0, light: 0x7ff3ec, sign: '#06232a', glow: '#8ff7f0' },
  { accent: 0xc24a6e, light: 0xff8fb6, sign: '#2a0614', glow: '#ff9cc0' },
];
const STUCCO = 0xf4efe4;
const GOLD = 0xc9a24a;
const DARK = 0x1c2026;

/** The name sign across the front: its height and centre height over the marquee, and how far proud of the wall. */
export const CASINO_SIGN = { height: 2.2, y: 6.6, proud: 0.6 } as const;
const SHEET = { width: 1024, row: 128 } as const;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** Frontage (along z) and depth (along x): every casino faces east, over the boardwalk. */
const size = (c: IslaCasino): [number, number] => [c.south - c.north, c.east - c.west];
/** Built facing +z round its centre; turned to face +x (east) and moved onto its lot. */
const placing = (c: IslaCasino): THREE.Matrix4 => new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition((c.west + c.east) / 2, 0, (c.north + c.south) / 2);

/** One casino's parts: `body` (lit), `glass`, and `lights` (unlit bulbs and neon). */
export function casinoParts(c: IslaCasino): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; lights: THREE.BufferGeometry[] } {
  const [w, d] = size(c);
  const [hw, hd] = [w / 2, d / 2];
  const pal = CASINO_PALETTE[c.lights % CASINO_PALETTE.length]!;
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const H = c.height;
  body.push(solid(w, H, d, 0, H / 2, 0, STUCCO));
  body.push(solid(w + 0.1, 0.6, d + 0.1, 0, 0.3, 0, DARK));
  // A stepped crown over the middle of the front: two setbacks rising above the roof line.
  body.push(solid(w * 0.5, 2.2, 3, 0, H + 1.1, hd - 1.5, STUCCO), solid(w * 0.26, 2, 2.2, 0, H + 3.2, hd - 1.1, STUCCO));
  body.push(solid(w * 0.5 + 0.2, 0.25, 3.2, 0, H + 2.2, hd - 1.5, pal.accent), solid(w * 0.26 + 0.2, 0.25, 2.4, 0, H + 4.2, hd - 1.1, pal.accent));
  // Pilasters up the front in the accent colour, and eyebrow ledges across it.
  for (const x of [-hw + 0.5, -hw * 0.35, hw * 0.35, hw - 0.5]) body.push(solid(0.8, H - 0.6, 0.35, x, 0.6 + (H - 0.6) / 2, hd + 0.17, pal.accent));
  for (const y of [8.4, H - 0.6]) if (y > 8) body.push(solid(w + 0.3, 0.18, 0.9, 0, y, hd + 0.45, STUCCO));
  // Porthole windows on the upper floor between the pilasters, and slit windows on the sides.
  for (const x of [-hw * 0.68, hw * 0.68]) for (let y = 9.6; y < H - 1.2; y += 2.6) glass.push(solid(1.6, 1.6, 0.06, x, y, hd + 0.04, 0xffffff));
  for (const s of [-1, 1]) for (let z = -hd + 3; z < hd - 2; z += 4) glass.push(solid(0.06, 3, 0.8, s * (hw + 0.04), H * 0.55, z, 0xffffff));
  // The doors: a wide glass front in a gold frame under the marquee.
  const door = Math.min(9, w * 0.5);
  glass.push(solid(door, 3.2, 0.06, 0, 1.6 + 0.6, hd + 0.05, 0xffffff));
  body.push(solid(door + 0.5, 0.25, 0.2, 0, 3.95, hd + 0.1, GOLD));
  for (let k = 0; k <= 4; k++) body.push(solid(0.12, 3.4, 0.16, -door / 2 + (k * door) / 4, 2.3, hd + 0.08, GOLD));
  // The marquee: a deep canopy out over the promenade, gold-faced, its edges lined with bulbs.
  const reach = 2.8;
  const my = 4.6;
  body.push(solid(door + 3, 0.5, reach, 0, my, hd + reach / 2, DARK));
  body.push(solid(door + 3.1, 0.35, 0.08, 0, my, hd + reach + 0.04, GOLD));
  for (let x = -(door + 3) / 2 + 0.25; x <= (door + 3) / 2 - 0.2; x += 0.45) lights.push(solid(0.12, 0.12, 0.06, x, my - 0.32, hd + reach + 0.1, pal.light));
  for (let z = hd + 0.3; z < hd + reach; z += 0.45) for (const s of [-1, 1]) lights.push(solid(0.06, 0.12, 0.12, s * ((door + 3) / 2 + 0.04), my - 0.32, z, pal.light));
  // The sign's backing over the marquee (its face is from the sheet), and a neon line round it.
  const sw = w * 0.78;
  body.push(solid(sw + 0.3, CASINO_SIGN.height + 0.3, CASINO_SIGN.proud, 0, CASINO_SIGN.y, hd + CASINO_SIGN.proud / 2, DARK));
  lights.push(solid(sw + 0.5, 0.08, 0.06, 0, CASINO_SIGN.y + CASINO_SIGN.height / 2 + 0.22, hd + CASINO_SIGN.proud, pal.light));
  lights.push(solid(sw + 0.5, 0.08, 0.06, 0, CASINO_SIGN.y - CASINO_SIGN.height / 2 - 0.22, hd + CASINO_SIGN.proud, pal.light));
  // A blade sign standing out from the front's corner, neon down both faces.
  const bx = hw - 1.6;
  body.push(solid(0.4, H * 0.55, 1.6, bx, H * 0.55, hd + 1, DARK));
  for (const s of [-1, 1]) for (let y = H * 0.32; y < H * 0.78; y += 0.9) lights.push(solid(0.04, 0.55, 1.1, bx + s * 0.23, y, hd + 1, pal.light));
  const m = placing(c);
  for (const g of [...body, ...glass, ...lights]) g.applyMatrix4(m);
  return { body, glass, lights };
}

/** The name signs, one plane per casino on its own row of the sheet. */
export function casinoSigns(): THREE.BufferGeometry {
  const rows = ISLA_CASINOS.length;
  const faces = ISLA_CASINOS.map((c, i) => {
    const [w, d] = size(c);
    const g = new THREE.PlaneGeometry(w * 0.78, CASINO_SIGN.height).translate(0, CASINO_SIGN.y, d / 2 + CASINO_SIGN.proud + 0.01);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / rows);
    return g.applyMatrix4(placing(c));
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = SHEET.width;
  c.height = SHEET.row * ISLA_CASINOS.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  ISLA_CASINOS.forEach((casino, i) => {
    const pal = CASINO_PALETTE[casino.lights % CASINO_PALETTE.length]!;
    const y = i * SHEET.row;
    g.fillStyle = pal.sign;
    g.fillRect(0, y, SHEET.width, SHEET.row);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = casino.name.toUpperCase();
    let px = 84;
    const family = '"Didot", "Bodoni 72", Georgia, serif';
    g.font = `700 ${px}px ${family}`;
    const room = SHEET.width - 60;
    const wide = g.measureText(text).width;
    if (wide > room) px = Math.floor((px * room) / wide);
    g.font = `700 ${px}px ${family}`;
    // Neon: a soft glow, then the bright tube.
    g.shadowColor = pal.glow;
    g.shadowBlur = 18;
    g.fillStyle = pal.glow;
    g.fillText(text, SHEET.width / 2, y + SHEET.row / 2 + 4);
    g.shadowBlur = 0;
    g.fillStyle = '#fffaf0';
    g.font = `700 ${Math.round(px * 0.98)}px ${family}`;
    g.fillText(text, SHEET.width / 2, y + SHEET.row / 2 + 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaCasinosView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-casinos';
    const parts = ISLA_CASINOS.map(casinoParts);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = cast;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-casino-walls', parts.flatMap((p) => p.body), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 }), shadows);
    add('isla-casino-glass', parts.flatMap((p) => p.glass), new THREE.MeshStandardNodeMaterial({ color: 0x2a3640, roughness: 0.08, metalness: 0.6 }), false);
    add('isla-casino-lights', parts.flatMap((p) => p.lights), new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
    const sheet = signSheet();
    const face = new THREE.MeshBasicNodeMaterial();
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x333333);
    const signs = new THREE.Mesh(casinoSigns(), face);
    signs.name = 'isla-casino-signs';
    this.group.add(signs);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_CASINOS_BOUNDS;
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
