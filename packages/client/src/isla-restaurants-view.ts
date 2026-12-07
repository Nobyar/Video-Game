import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BAR, BAR_COUNTER, DINING_ROOM, DINING_TABLE, DINING_TABLES, ISLA_RESTAURANT, ISLA_RESTAURANTS, ISLA_RESTAURANTS_BOUNDS, KITCHEN_DEPTH, type IslaRestaurant } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's beachfront restaurants (shared world/isla-restaurants.ts): whitewashed or pastel fronts glazed onto
 * the sea, each over a timber terrace with a rail, a striped canopy and tables; the name in painted letters on the
 * fascia. Casa Marea is built hollow: through its door, a tiled dining room with round tables and chairs, a bar along
 * the east wall with stools, the kitchen pass across the back and pendant lamps over the tables.
 *
 * Five draws for the row: the solids (vertex-coloured), the glass, the fabric (canopies, cushions), the lamps (unlit)
 * and the names (one canvas sheet). Hidden past the draw distance.
 */

export const RESTAURANT_PALETTE: readonly { body: number; trim: number; canopy: number; sign: string }[] = [
  { body: 0xf6f1e7, trim: 0x2c6e8f, canopy: 0x2c6e8f, sign: '#2c6e8f' },
  { body: 0xf3d9b8, trim: 0x9c4a2f, canopy: 0xc8553d, sign: '#8a3b22' },
  { body: 0xe6f0ea, trim: 0x2f7d5b, canopy: 0x3f9a70, sign: '#25664a' },
  { body: 0xf7e7a8, trim: 0x23405f, canopy: 0x23405f, sign: '#23405f' },
];
const TIMBER = 0xa77a52;
const DECK = 0xb98b5e;
const TILE = 0xd9cbb3;
const DARK = 0x2b2622;
const STEEL = 0xbfc3c7;
const WHITE = 0xf5f3ee;

/** The fascia sign: its height and how far above the front's foot its centre is. */
export const RESTAURANT_SIGN = { height: 0.8, y: ISLA_RESTAURANT.height - 0.1 } as const;
const SHEET = { width: 1024, row: 128 } as const;

export const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);
export const disc = (r: number, h: number, x: number, y: number, z: number, color: number, sides = 12): THREE.BufferGeometry =>
  paint(new THREE.CylinderGeometry(r, r, h, sides).translate(x, y, z).toNonIndexed(), color);

/** A chair facing +x or -x (`facing`), seat 0.45 m up. */
export function chair(x: number, z: number, facing: 1 | -1, color: number): THREE.BufferGeometry[] {
  return [
    solid(0.42, 0.05, 0.42, x, 0.45, z, color),
    solid(0.04, 0.45, 0.42, x - facing * 0.19, 0.7, z, color),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => solid(0.04, 0.45, 0.04, x + sx * 0.18, 0.225, z + sz * 0.18, DARK))),
  ];
}

/** A round table with its pedestal. */
export const table = (x: number, z: number, top: number): THREE.BufferGeometry[] => [
  disc(DINING_TABLE.radius, 0.04, x, DINING_TABLE.height - 0.02, z, top, 16),
  disc(0.05, DINING_TABLE.height - 0.04, x, (DINING_TABLE.height - 0.04) / 2, z, DARK, 6),
  disc(0.25, 0.03, x, 0.015, z, DARK, 10),
];

export function restaurantParts(r: IslaRestaurant): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; fabric: THREE.BufferGeometry[]; lamps: THREE.BufferGeometry[] } {
  const R = ISLA_RESTAURANT;
  const pal = RESTAURANT_PALETTE[r.colour % RESTAURANT_PALETTE.length]!;
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const fabric: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const w = r.east - r.west;
  const cx = (r.west + r.east) / 2;
  const depth = r.front - r.north;
  const cz = (r.north + r.front) / 2;
  const H = R.height;
  const t = R.wall;
  if (!r.walkIn) {
    body.push(solid(w, H, depth, cx, H / 2, cz, pal.body));
    // Glazed front with mullions, and a door in the middle.
    glass.push(solid(w - 1.2, 2.5, 0.06, cx, 1.55, r.front + 0.03, 0xffffff));
    for (let x = r.west + 0.6; x <= r.east - 0.5; x += (w - 1.2) / 6) body.push(solid(0.1, 2.6, 0.1, x, 1.55, r.front + 0.06, pal.trim));
  } else {
    // Hollow: four walls (the front with the door and windows either side), the roof, and the tiled floor inside.
    const side = (w - R.door) / 2;
    body.push(solid(w, H, t, cx, H / 2, r.north + t / 2, pal.body));
    body.push(solid(t, H, depth, r.west + t / 2, H / 2, cz, pal.body), solid(t, H, depth, r.east - t / 2, H / 2, cz, pal.body));
    for (const s of [-1, 1]) {
      const x = cx + s * (R.door / 2 + side / 2);
      // Below and above a window, then the glass in the middle.
      body.push(solid(side, 0.9, t, x, 0.45, r.front - t / 2, pal.body), solid(side, H - 2.6, t, x, (2.6 + H) / 2, r.front - t / 2, pal.body));
      glass.push(solid(side - 0.6, 1.7, 0.04, x, 1.75, r.front - t / 2, 0xffffff));
      for (const e of [-1, 1]) body.push(solid(0.3, 1.7, t, x + e * (side / 2 - 0.15), 1.75, r.front - t / 2, pal.body));
    }
    body.push(solid(R.door, H - R.doorHeight, t, cx, (R.doorHeight + H) / 2, r.front - t / 2, pal.body));
    body.push(solid(R.door + 0.3, 0.12, 0.12, cx, R.doorHeight + 0.06, r.front + 0.02, pal.trim));
    for (const s of [-1, 1]) body.push(solid(0.12, R.doorHeight, 0.12, cx + s * (R.door / 2 + 0.06), R.doorHeight / 2, r.front + 0.02, pal.trim));
    body.push(solid(w, R.roof, depth, cx, H + R.roof / 2, cz, WHITE));
    const room = DINING_ROOM;
    body.push(solid(room.east - room.west, 0.04, room.south - room.north, cx, 0.02, (room.north + room.south) / 2, TILE));
    // The kitchen: a dark back wall behind the pass, the pass counter with a steel top and a shelf of plates over it.
    body.push(solid(room.east - room.west, H, 0.1, cx, H / 2, room.north + 0.05, 0x5a4a3e));
    const passZ = room.north + KITCHEN_DEPTH;
    body.push(solid(room.east - room.west, BAR_COUNTER.height - 0.05, 0.5, cx, (BAR_COUNTER.height - 0.05) / 2, passZ, TIMBER));
    body.push(solid(room.east - room.west, 0.05, 0.55, cx, BAR_COUNTER.height - 0.025, passZ, STEEL));
    body.push(solid(room.east - room.west - 1, 0.04, 0.3, cx, 2.1, passZ, STEEL));
    for (let x = room.west + 1; x < room.east - 1; x += 0.8) body.push(disc(0.12, 0.03, x, 2.15, passZ, WHITE, 10));
    // The bar down the east wall, with bottles on a shelf behind and stools in front.
    const barX = (BAR.west + BAR.east) / 2;
    const barZ = (BAR.north + BAR.south) / 2;
    const barLen = BAR.south - BAR.north;
    body.push(solid(BAR.east - BAR.west, BAR_COUNTER.height - 0.05, barLen, barX, (BAR_COUNTER.height - 0.05) / 2, barZ, pal.trim));
    body.push(solid(BAR.east - BAR.west + 0.1, 0.05, barLen + 0.1, barX, BAR_COUNTER.height - 0.025, barZ, TIMBER));
    for (let z = BAR.north + 0.4; z < BAR.south - 0.2; z += 0.6) {
      body.push(disc(0.18, 0.06, BAR.west - 0.45, 0.75, z, DARK, 10), disc(0.03, 0.72, BAR.west - 0.45, 0.36, z, STEEL, 6));
    }
    // Tables, two chairs each, a pendant lamp over each.
    for (const d of DINING_TABLES) {
      body.push(...table(d.x, d.z, WHITE), ...chair(d.x - 0.7, d.z, 1, pal.trim), ...chair(d.x + 0.7, d.z, -1, pal.trim));
      body.push(disc(0.01, H - 2.2, d.x, (H + 2.2) / 2, d.z, DARK, 4));
      lamps.push(paint(new THREE.SphereGeometry(0.16, 10, 6).translate(d.x, 2.1, d.z).toNonIndexed(), 0xffe2a8));
    }
  }
  // Parapet and fascia, and the sign's board over the front.
  body.push(solid(w + 0.2, 0.5, depth + 0.2, cx, H + 0.25 + (r.walkIn ? R.roof : 0), cz, pal.trim));
  body.push(solid(w * 0.7 + 0.2, RESTAURANT_SIGN.height + 0.2, 0.1, cx, RESTAURANT_SIGN.y + (r.walkIn ? R.roof : 0) + 0.25, r.front + 0.1, WHITE));
  // The terrace: a timber deck, its rail (open opposite the door), a striped canopy on posts and a few tables.
  const deck = r.south - r.front;
  body.push(solid(w, 0.1, deck, cx, 0.05, r.front + deck / 2, DECK));
  const rt = R.railThick;
  const half = (w - R.door - 1) / 2;
  for (const [x, z, lw, ld] of [
    [r.west + rt / 2, r.front + deck / 2, rt, deck],
    [r.east - rt / 2, r.front + deck / 2, rt, deck],
    [r.west + half / 2, r.south - rt / 2, half, rt],
    [r.east - half / 2, r.south - rt / 2, half, rt],
  ] as const) {
    body.push(solid(lw + 0.04, 0.08, ld + 0.04, x, R.rail, z, TIMBER));
    const along = lw > ld;
    const n = Math.max(2, Math.round((along ? lw : ld) / 1.2));
    for (let k = 0; k <= n; k++) {
      const f = k / n - 0.5;
      body.push(solid(0.08, R.rail, 0.08, along ? x + f * lw : x, R.rail / 2, along ? z : z + f * ld, TIMBER));
    }
  }
  const stripes = 8;
  for (let k = 0; k < stripes; k++) {
    const x = r.west + (k + 0.5) * (w / stripes);
    // Sloping down from the front wall to the posts.
    const g = new THREE.BoxGeometry(w / stripes, 0.04, deck + 0.4);
    g.rotateX(0.18).translate(x, 2.75, r.front + deck / 2);
    fabric.push(paint(g.toNonIndexed(), k % 2 ? 0xffffff : pal.canopy));
  }
  for (const x of [r.west + 0.3, cx - R.door / 2 - 0.3, cx + R.door / 2 + 0.3, r.east - 0.3]) body.push(solid(0.1, 2.45, 0.1, x, 1.22, r.south - 0.35, TIMBER));
  for (let x = r.west + 2; x <= r.east - 2; x += 4) {
    if (Math.abs(x - cx) < R.door) continue;
    const z = r.front + deck / 2 - 0.2;
    body.push(...table(x, z, WHITE), ...chair(x - 0.7, z, 1, pal.trim), ...chair(x + 0.7, z, -1, pal.trim));
  }
  for (const g of [...body, ...glass, ...fabric, ...lamps]) if (g.getAttribute('uv')) g.deleteAttribute('uv');
  return { body, glass, fabric, lamps };
}

/** The names on the fascias, one plane each on its own row of the sheet. */
export function restaurantSigns(): THREE.BufferGeometry {
  const rows = ISLA_RESTAURANTS.length;
  const faces = ISLA_RESTAURANTS.map((r, i) => {
    const w = r.east - r.west;
    const g = new THREE.PlaneGeometry(w * 0.7, RESTAURANT_SIGN.height).translate((r.west + r.east) / 2, RESTAURANT_SIGN.y + (r.walkIn ? ISLA_RESTAURANT.roof : 0) + 0.25, r.front + 0.16);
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
  c.height = SHEET.row * ISLA_RESTAURANTS.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  ISLA_RESTAURANTS.forEach((r, i) => {
    const pal = RESTAURANT_PALETTE[r.colour % RESTAURANT_PALETTE.length]!;
    const y = i * SHEET.row;
    g.fillStyle = '#f5f3ee';
    g.fillRect(0, y, SHEET.width, SHEET.row);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const family = 'Georgia, "Times New Roman", serif';
    let px = 88;
    g.font = `italic 700 ${px}px ${family}`;
    const wide = g.measureText(r.name).width;
    if (wide > SHEET.width - 60) px = Math.floor((px * (SHEET.width - 60)) / wide);
    g.font = `italic 700 ${px}px ${family}`;
    g.fillStyle = pal.sign;
    g.fillText(r.name, SHEET.width / 2, y + SHEET.row / 2 + 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaRestaurantsView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-restaurants';
    const parts = ISLA_RESTAURANTS.map(restaurantParts);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-restaurant-walls', parts.flatMap((p) => p.body), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }), shadows);
    add('isla-restaurant-glass', parts.flatMap((p) => p.glass), new THREE.MeshStandardNodeMaterial({ color: 0x3a4c58, roughness: 0.06, metalness: 0.5, transparent: true, opacity: 0.55 }), false);
    add('isla-restaurant-fabric', parts.flatMap((p) => p.fabric), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), shadows);
    add('isla-restaurant-lamps', parts.flatMap((p) => p.lamps), new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
    const sheet = signSheet();
    const face = new THREE.MeshBasicNodeMaterial();
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0xeeeeee);
    const signs = new THREE.Mesh(restaurantSigns(), face);
    signs.name = 'isla-restaurant-signs';
    this.group.add(signs);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_RESTAURANTS_BOUNDS;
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
