import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEACH_HOUSE_EAVE, BEACH_HOUSE_ROOF, BEACH_HOUSE_WALL, BEACH_HOUSES, beachHouseDeck, CART_GARAGE, HOUSE_POOL_RIM, HOUSE_POOL_RIM_TOP, HOUSE_POOL_SURFACE, HOUSE_POOLS, housePoolFloors, type HousePool, CART_PATH_WIDTH, CART_PATHS, cartGarageStatics, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE, type BeachHouse, type CartPath } from '@game/shared';
import { box, paint } from './rental-shack-view';

/**
 * Cayo Sereno's built parts (shared world/private-island.ts has the plan): its cart paths, pale crushed-shell paving
 * laid just over the grass, the cart garage by the dock path, and the beach houses. One vertex-coloured mesh (one draw), hidden past the draw distance from the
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
  return [...CART_PATHS.map((p) => pathRibbon(p)), ...caps, ...garageParts(), ...BEACH_HOUSES.flatMap((h, i) => houseParts(h, i)), ...HOUSE_POOLS.flatMap(poolParts)];
}

const BOARD = 0xf2efe6;
const ROOF = 0x5d6a6e;
const SLAB = 0xb8b4aa;

/** The cart garage: a concrete slab, white board walls on three sides, a grey roof, and a charging point on the back wall. */
export function garageParts(): THREE.BufferGeometry[] {
  const g = CART_GARAGE;
  const [back, north, south, roof] = cartGarageStatics() as [ReturnType<typeof cartGarageStatics>[number], ...ReturnType<typeof cartGarageStatics>];
  const solid = (b: typeof back, color: number) => box(b.hx * 2, b.hy * 2, b.hz * 2, b.x, b.y, b.z, color);
  const out = [solid(back, BOARD), solid(north!, BOARD), solid(south!, BOARD), solid(roof!, ROOF)];
  out.push(box(g.east - g.west, 0.06, g.south - g.north, (g.west + g.east) / 2, 0.03, (g.north + g.south) / 2, SLAB));
  // A fascia board over the open front, and a charging post for each bay on the back wall.
  out.push(box(0.12, 0.3, g.south - g.north, g.west + 0.06, g.height - 0.15, (g.north + g.south) / 2, BOARD));
  for (const k of [-1, 1]) out.push(box(0.12, 0.5, 0.3, g.east - g.wall - 0.06, 1.1, (g.north + g.south) / 2 + k * 2.2, 0x2f6f4f));
  return out.map((p) => {
    const n = p.index ? p.toNonIndexed() : p;
    n.deleteAttribute('uv');
    return n;
  });
}

/** How far the island's parts reach from its middle (m), for the draw distance. */
const RADIUS = Math.hypot(PRIVATE_ISLAND.east - PRIVATE_ISLAND.west, PRIVATE_ISLAND.south - PRIVATE_ISLAND.north) / 2;

export class PrivateIslandView {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  private readonly water = new THREE.MeshStandardNodeMaterial({ color: 0x3fb7c9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, emissive: 0x1a6f7a, emissiveIntensity: 0.25, depthWrite: false });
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
    // The pools' water: one translucent sheet for all of them.
    const water = new THREE.Mesh(poolWater(), this.water);
    water.name = 'private-island-pools';
    this.group.add(water);
  }

  update(camera: THREE.Vector3): void {
    this.group.visible = Math.hypot(camera.x - PRIVATE_ISLAND_CENTRE.x, camera.z - PRIVATE_ISLAND_CENTRE.z) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
    this.water.dispose();
    this.group.removeFromParent();
  }
}

const STUCCO = 0xf3f0e8;
/** Each house's shutters and door in its own seaside colour. */
const ACCENTS = [0x5f9ea0, 0xd98b6a, 0x7fa37a, 0x6b8fc2, 0xe0b85a, 0xb07aa1];
const GLASS = 0x2a4651;
const FASCIA = 0x3b3f42;
const DECK = 0xa27a52;

/**
 * A beach house: a white stucco box on a low plinth, a full-width glass front (in frames) toward the sea with a door
 * in it, a window either side, a flat roof slab oversailing the walls with a dark fascia, and a timber deck out front.
 */
export function houseParts(h: BeachHouse, index: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const accent = ACCENTS[index % ACCENTS.length]!;
  const H = BEACH_HOUSE_WALL;
  out.push(box(h.w, H, h.d, h.x, H / 2, h.z, STUCCO));
  out.push(box(h.w + 0.12, 0.25, h.d + 0.12, h.x, 0.125, h.z, 0xcfc8b8));
  out.push(box(h.w + BEACH_HOUSE_EAVE * 2, BEACH_HOUSE_ROOF - H - 0.08, h.d + BEACH_HOUSE_EAVE * 2, h.x, (H + BEACH_HOUSE_ROOF - 0.08) / 2, h.z, STUCCO));
  out.push(box(h.w + BEACH_HOUSE_EAVE * 2 + 0.04, 0.12, h.d + BEACH_HOUSE_EAVE * 2 + 0.04, h.x, BEACH_HOUSE_ROOF - 0.06, h.z, FASCIA));
  // Along the front (u runs along the face, the face's outward normal is n).
  const alongX = h.face === 'n' || h.face === 's';
  const sign = h.face === 's' || h.face === 'e' ? 1 : -1;
  const len = alongX ? h.w : h.d;
  const half = (alongX ? h.d : h.w) / 2;
  const panel = (u: number, y: number, width: number, height: number, out0: number, color: number) =>
    alongX ? box(width, height, 0.06, h.x + u, y, h.z + sign * (half + out0), color) : box(0.06, height, width, h.x + sign * (half + out0), y, h.z + u, color);
  // The glass front: four panes between frames, the second a door in the house's colour.
  const panes = 4;
  const pw = (len - 2) / panes;
  for (let i = 0; i < panes; i++) {
    const u = -len / 2 + 1 + pw * (i + 0.5);
    out.push(panel(u, 1.45, pw - 0.12, 2.5, 0.03, i === 1 ? accent : GLASS));
    out.push(panel(u - pw / 2, 1.45, 0.1, 2.6, 0.05, FASCIA));
  }
  out.push(panel(len / 2 - 1, 1.45, 0.1, 2.6, 0.05, FASCIA));
  // A window with shutters on each side wall.
  for (const side of [-1, 1]) {
    const across = (alongX ? h.w : h.d) / 2 + 0.03;
    const at = (w: number, color: number, du = 0) =>
      alongX ? box(0.06, 1.2, w, h.x + side * across, 1.7, h.z + du, color) : box(w, 1.2, 0.06, h.x + du, 1.7, h.z + side * across, color);
    out.push(at(1.4, GLASS));
    out.push(at(0.6, accent, -1.05));
    out.push(at(0.6, accent, 1.05));
  }
  // The deck: boards on a frame, just proud of the grass.
  const [x0, x1, z0, z1] = beachHouseDeck(h);
  out.push(box(x1 - x0, 0.08, z1 - z0, (x0 + x1) / 2, 0.04, (z0 + z1) / 2, DECK));
  return out.map((p) => {
    const n = p.index ? p.toNonIndexed() : p;
    n.deleteAttribute('uv');
    return n;
  });
}

const TILE = 0x9fd3dc;
const COPING = 0xe6e0d2;

/** A pool's basin and rim: pale stone coping round it, tiled walls down to its stepped floor (the floor's bands). */
export function poolParts(p: HousePool): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const r = HOUSE_POOL_RIM;
  const [w, d] = [p.east - p.west, p.south - p.north];
  const [mx, mz] = [(p.west + p.east) / 2, (p.north + p.south) / 2];
  // The coping: four slabs, their tops at the rim's.
  const t = 0.12;
  const y = HOUSE_POOL_RIM_TOP - t / 2;
  out.push(box(w + 2 * r, t, r, mx, y, p.north - r / 2, COPING), box(w + 2 * r, t, r, mx, y, p.south + r / 2, COPING));
  out.push(box(r, t, d, p.west - r / 2, y, mz, COPING), box(r, t, d, p.east + r / 2, y, mz, COPING));
  // The walls, faced with tile, from the coping down to under the deep floor.
  const h = HOUSE_POOL_RIM_TOP - t - (p.floor - 0.05);
  const wy = HOUSE_POOL_RIM_TOP - t - h / 2;
  out.push(box(w, h, 0.1, mx, wy, p.north - 0.05, TILE), box(w, h, 0.1, mx, wy, p.south + 0.05, TILE));
  out.push(box(0.1, h, d, p.west - 0.05, wy, mz, TILE), box(0.1, h, d, p.east + 0.05, wy, mz, TILE));
  // The floor and its treads: the tops of the floor's colliders.
  for (const b of housePoolFloors(p)) out.push(box(b.hx * 2, 0.08, b.hz * 2, b.x, b.y + b.hy - 0.04, b.z, TILE));
  return out.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    return n;
  });
}

/** The pools' water surfaces as one geometry. */
export function poolWater(): THREE.BufferGeometry {
  const parts = HOUSE_POOLS.map((p) => new THREE.PlaneGeometry(p.east - p.west, p.south - p.north).rotateX(-Math.PI / 2).translate((p.west + p.east) / 2, HOUSE_POOL_SURFACE, (p.north + p.south) / 2));
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}
