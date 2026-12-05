import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { YACHT_PIER, SUPERYACHT, SUPERYACHT_Z, superyachtStatics, gangwayStatics, WATER_LEVEL, ISLAND_CASINO, ISLAND_CASINO_DOOR, islandCasinoStatics, ISLAND_BAR, ISLAND_BAR_SHADE, islandBarStatics, ISLAND_STAGE, ISLAND_DANCE_FLOOR, ISLAND_DJ_BOOTH, ISLAND_SPEAKERS, ISLAND_SPEAKER, ISLAND_STAGE_STEPS, ISLAND_TEMPO, ISLAND_TRUSS, danceStageStatics, MAIN_BUILDING, MAIN_ROOF, MAIN_STAIR, MAIN_LANDING, mainStairStatics, parapetStatics, PATIO, COURTYARD, GARDEN, GARDEN_BENCH, GARDEN_BENCHES, gardenBeds, gardenHedges, fountainStatics, type Pose, BEACH_HOUSE_EAVE, BEACH_HOUSE_ROOF, BEACH_HOUSE_WALL, BEACH_HOUSES, beachHouseDeck, CART_GARAGE, HOUSE_POOL_RIM, HOUSE_POOL_RIM_TOP, HOUSE_POOL_SURFACE, HOUSE_POOLS, housePoolFloors, type HousePool, CART_PATH_WIDTH, CART_PATHS, CART_RING_RADIUS, cartGarageStatics, PRIVATE_ISLAND, PRIVATE_ISLAND_CENTRE, type BeachHouse, type CartPath } from '@game/shared';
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
/** The ring's inner edge, where the garden's walkways meet it. */
const CART_RING_RADIUS_INNER = CART_RING_RADIUS - CART_PATH_WIDTH / 2;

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
  return [...CART_PATHS.map((p) => pathRibbon(p)), ...caps, ...garageParts(), ...BEACH_HOUSES.flatMap((h, i) => houseParts(h, i)), ...HOUSE_POOLS.flatMap(poolParts), ...gardenParts(), ...mainBuildingParts(), ...stageParts(), ...barParts(), ...casinoParts(), ...yachtParts()];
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
const RADIUS = Math.max(Math.hypot(PRIVATE_ISLAND.east - PRIVATE_ISLAND.west, PRIVATE_ISLAND.south - PRIVATE_ISLAND.north) / 2, Math.hypot(YACHT_PIER.seaward - PRIVATE_ISLAND_CENTRE.x, YACHT_PIER.north - PRIVATE_ISLAND_CENTRE.z));

export class PrivateIslandView {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  private readonly water = new THREE.MeshStandardNodeMaterial({ color: 0x3fb7c9, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.55, emissive: 0x1a6f7a, emissiveIntensity: 0.25, depthWrite: false });
  private readonly reach: number;
  /** The dance floor's two tile sets: unlit, their colour scaled on the beat (the tiles' own colours are vertex colours). */
  readonly tiles = [0, 1].map(() => new THREE.MeshBasicNodeMaterial({ vertexColors: true }));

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
    // The dance floor's tiles, in two checkered sets that flash in turn on the DJ's beat.
    danceTiles().forEach((g, i) => {
      const tiles = new THREE.Mesh(g, this.tiles[i]!);
      tiles.name = 'private-island-dance-floor';
      this.group.add(tiles);
    });
  }

  /** Hides the island past the draw distance; near it, flashes the dance floor on the beat (`seconds` on the world clock). */
  update(camera: THREE.Vector3, seconds = 0): void {
    this.group.visible = Math.hypot(camera.x - PRIVATE_ISLAND_CENTRE.x, camera.z - PRIVATE_ISLAND_CENTRE.z) < this.reach;
    if (!this.group.visible) return;
    const beat = (seconds * ISLAND_TEMPO) / 60;
    const kick = Math.exp(-(beat % 1) * 4);
    const odd = Math.floor(beat) % 2;
    this.tiles[0]!.color.setScalar(0.35 + 0.9 * (odd ? kick : 0.15));
    this.tiles[1]!.color.setScalar(0.35 + 0.9 * (odd ? 0.15 : kick));
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
    this.water.dispose();
    for (const m of this.tiles) m.dispose();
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
  const parts: THREE.BufferGeometry[] = HOUSE_POOLS.map((p) => new THREE.PlaneGeometry(p.east - p.west, p.south - p.north).rotateX(-Math.PI / 2).translate((p.west + p.east) / 2, HOUSE_POOL_SURFACE, (p.north + p.south) / 2).deleteAttribute('uv'));
  // The fountain's basin and its upper bowl.
  parts.push(...fountainWater());
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

// ---------------------------------------------------------------------------------------------------------------
// The courtyard garden

const PLAZA = 0xe4dccb;
const STONE = 0xd7d0c0;
const HEDGE = 0x3f6b3a;
const SOIL = 0x5a4632;
const FLOWERS = [0xd8475f, 0xf2c14e, 0xf4f1ea, 0xb565a7, 0xef8a3c] as const;
const WOOD = 0x8a6141;
const IRON = 0x2c2f31;
/** The fountain's water heights: the basin's and the upper bowl's. */
const BASIN_WATER = 0.42;

/** A box turned `ry` about +Y round its own middle (the statics' convention). */
const turned = (b: { x: number; y: number; z: number; hx: number; hy: number; hz: number; ry?: number }, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2).rotateY(b.ry ?? 0).translate(b.x, b.y, b.z), color);

const flat = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const n = g.index ? g.toNonIndexed() : g;
  n.deleteAttribute('uv');
  return n;
};

/** A bench: a slatted seat on iron legs with a backrest on the side away from the fountain. */
function benchParts(b: Pose): THREE.BufferGeometry[] {
  const c = GARDEN_BENCH;
  const at = (lx: number, y: number, lz: number, w: number, h: number, d: number, color: number) => {
    // Local x along the bench, local z outward (away from the fountain).
    const ox = Math.cos(b.yaw) * lx + Math.sin(b.yaw) * lz;
    const oz = -Math.sin(b.yaw) * lx + Math.cos(b.yaw) * lz;
    return turned({ x: b.x + ox, y, z: b.z + oz, hx: w / 2, hy: h / 2, hz: d / 2, ry: b.yaw }, color);
  };
  const out = [at(0, c.seat - 0.04, 0, c.length, 0.08, c.depth, WOOD), at(0, c.seat + 0.25, c.depth / 2 - 0.04, c.length, 0.32, 0.06, WOOD)];
  for (const lx of [-c.length / 2 + 0.12, c.length / 2 - 0.12]) out.push(at(lx, (c.seat - 0.08) / 2, 0, 0.06, c.seat - 0.08, c.depth - 0.06, IRON));
  return out;
}

/** The garden: the plaza and walkways, the hedge, the beds, the fountain and the benches. */
export function gardenParts(): THREE.BufferGeometry[] {
  const g = GARDEN;
  const out: THREE.BufferGeometry[] = [];
  // The plaza, a pale stone disc inside the hedge, and a walkway out through each gap to the ring.
  out.push(paint(new THREE.CircleGeometry(g.hedge + g.hedgeThick / 2, 48).rotateX(-Math.PI / 2).translate(COURTYARD.x, PATH_Y - 0.001, COURTYARD.z), PLAZA));
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r0 = g.hedge;
    const r1 = CART_RING_RADIUS_INNER;
    const mid = (r0 + r1) / 2;
    out.push(turned({ x: COURTYARD.x + Math.sin(a) * mid, y: PATH_Y - 0.001, z: COURTYARD.z + Math.cos(a) * mid, hx: g.hedgeGap / 2, hy: 0.001, hz: (r1 - r0) / 2 + 0.3, ry: a }, PLAZA));
  }
  for (const b of gardenHedges()) out.push(turned(b, HEDGE));
  gardenBeds().forEach((b, i) => {
    out.push(turned({ ...b, hy: 0.09, y: 0.09 }, SOIL));
    // The flowers: a lower, narrower band of colour on the soil.
    out.push(turned({ ...b, hx: b.hx - 0.05, hz: b.hz - 0.2, hy: 0.06, y: 0.2 }, FLOWERS[i % FLOWERS.length]!));
  });
  // The fountain: the basin's wall, the pedestal and the bowl on it, a finial over the bowl.
  for (const b of fountainStatics().slice(0, -1)) out.push(turned(b, STONE));
  out.push(paint(new THREE.CylinderGeometry(g.basin - g.basinWall, g.basin - g.basinWall, 0.1, 24).translate(COURTYARD.x, 0.05, COURTYARD.z), STONE));
  out.push(paint(new THREE.CylinderGeometry(g.pedestal * 0.8, g.pedestal, g.pedestalTop, 16).translate(COURTYARD.x, g.pedestalTop / 2, COURTYARD.z), STONE));
  out.push(paint(new THREE.CylinderGeometry(g.bowl, g.bowl * 0.55, 0.3, 24).translate(COURTYARD.x, g.pedestalTop + 0.1, COURTYARD.z), STONE));
  out.push(paint(new THREE.CylinderGeometry(0.08, 0.14, 0.7, 10).translate(COURTYARD.x, g.pedestalTop + 0.6, COURTYARD.z), STONE));
  out.push(paint(new THREE.SphereGeometry(0.16, 10, 8).translate(COURTYARD.x, g.pedestalTop + 1.0, COURTYARD.z), STONE));
  for (const b of GARDEN_BENCHES) out.push(...benchParts(b));
  return out.map(flat);
}

/** The fountain's water: a disc in the basin and one in the bowl. */
export function fountainWater(): THREE.BufferGeometry[] {
  const g = GARDEN;
  return [
    new THREE.CircleGeometry(g.basin - g.basinWall, 32).rotateX(-Math.PI / 2).translate(COURTYARD.x, BASIN_WATER, COURTYARD.z).deleteAttribute('uv'),
    new THREE.CircleGeometry(g.bowl - 0.06, 24).rotateX(-Math.PI / 2).translate(COURTYARD.x, g.pedestalTop + 0.22, COURTYARD.z).deleteAttribute('uv'),
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// The main building

const TEAK = 0x9a6a43;
const CUSHION = 0xf4f1ea;
const PLANT = 0x4d7a3e;
const AWNING = 0x2e5e6b;

/** The main building: white stucco storeys with glass bands, an entrance canopy, the stair, and the patio on the roof. */
export function mainBuildingParts(): THREE.BufferGeometry[] {
  const b = MAIN_BUILDING;
  const out: THREE.BufferGeometry[] = [];
  const w = b.east - b.west;
  const d = b.south - b.north;
  const mx = (b.west + b.east) / 2;
  const mz = (b.north + b.south) / 2;
  out.push(box(w, MAIN_ROOF, d, mx, MAIN_ROOF / 2, mz, STUCCO));
  // The floor line between the storeys and the roof's edge, as fascia bands standing proud of the walls.
  for (const y of [b.storey, MAIN_ROOF]) out.push(box(w + 0.3, 0.22, d + 0.3, mx, y - 0.11, mz, FASCIA));
  // Glass: a band along each storey on the garden front, smaller panes round the other sides.
  for (let k = 0; k < b.storeys; k++) {
    const y0 = k * b.storey + 0.5;
    const h = b.storey - 1.1;
    out.push(box(w - 3, h, 0.06, mx, y0 + h / 2, b.south + 0.03, GLASS));
    for (let x = b.west + 1.5; x <= b.east - 1.5 + 1e-6; x += 2.5) out.push(box(0.1, h, 0.1, x, y0 + h / 2, b.south + 0.06, FASCIA));
    for (let x = b.west + 3; x < b.east - 2; x += 4) out.push(box(2, h * 0.75, 0.06, x + 1, y0 + h * 0.5, b.north - 0.03, GLASS));
    for (let z = b.north + 3; z < b.south - 2; z += 4) out.push(box(0.06, h * 0.75, 2, b.west - 0.03, y0 + h * 0.5, z + 1, GLASS));
  }
  // The entrance: a canopy over the doors on its two posts, and paving from the ring to them.
  out.push(box(6, 0.2, 2.6, mx, b.storey - 0.4, b.south + 1.3, AWNING));
  for (const x of [mx - 2.8, mx + 2.8]) out.push(box(0.14, b.storey - 0.5, 0.14, x, (b.storey - 0.5) / 2, b.south + 2.4, FASCIA));
  const ringEdge = COURTYARD.z - CART_RING_RADIUS - CART_PATH_WIDTH / 2;
  out.push(box(8, 0.02, ringEdge - b.south + 0.4, mx, PATH_Y - 0.011, (b.south + ringEdge + 0.4) / 2, PLAZA));
  // The stair: stone steps on a white stringer, a dark rail along the outer side.
  for (const s of mainStairStatics()) out.push(turned(s, s.hx < 0.1 || s.hz < 0.1 ? FASCIA : s.y + s.hy > MAIN_ROOF - 0.01 && s.hz > MAIN_STAIR.run ? SLAB : STONE));
  // The roof: a teak deck inside the parapet, the parapet itself.
  out.push(box(w - 0.5, 0.04, d - 0.5, mx, MAIN_ROOF + 0.02, mz, TEAK));
  out.push(box(MAIN_STAIR.width, 0.04, MAIN_LANDING.south - MAIN_LANDING.north, b.east + MAIN_STAIR.width / 2, MAIN_ROOF + 0.02, (MAIN_LANDING.north + MAIN_LANDING.south) / 2, TEAK));
  for (const p of parapetStatics()) out.push(turned(p, STUCCO));
  // The patio: the pergola's posts and slats, the bar, loungers and planters.
  const pg = PATIO.pergola;
  for (const x of [pg.west, pg.east]) for (const z of [pg.north, pg.south]) out.push(box(0.24, pg.height, 0.24, x, MAIN_ROOF + pg.height / 2, z, STUCCO));
  for (const z of [pg.north, pg.south]) out.push(box(pg.east - pg.west + 0.4, 0.22, 0.2, (pg.west + pg.east) / 2, MAIN_ROOF + pg.height - 0.11, z, STUCCO));
  for (let x = pg.west + 0.6; x < pg.east; x += 0.8) out.push(box(0.08, 0.14, pg.south - pg.north + 0.6, x, MAIN_ROOF + pg.height + 0.07, (pg.north + pg.south) / 2, TEAK));
  const bar = PATIO.bar;
  out.push(box(bar.east - bar.west, bar.height, bar.south - bar.north, (bar.west + bar.east) / 2, MAIN_ROOF + bar.height / 2, (bar.north + bar.south) / 2, TEAK));
  out.push(box(bar.east - bar.west + 0.2, 0.06, bar.south - bar.north + 0.3, (bar.west + bar.east) / 2, MAIN_ROOF + bar.height + 0.03, (bar.north + bar.south) / 2, STONE));
  for (const l of PATIO.loungers) {
    out.push(box(0.7, 0.3, 1.9, l.x, MAIN_ROOF + 0.15, l.z - 0.2, TEAK));
    out.push(box(0.64, 0.1, 1.8, l.x, MAIN_ROOF + 0.35, l.z - 0.2, CUSHION));
  }
  for (let x = b.west + 1.2; x < b.east - 1; x += 6) {
    out.push(box(1.2, 0.6, 0.6, x, MAIN_ROOF + 0.3, b.north + 0.6, STONE));
    out.push(box(1.0, 0.5, 0.45, x, MAIN_ROOF + 0.85, b.north + 0.6, PLANT));
  }
  return out.map(flat);
}

// ---------------------------------------------------------------------------------------------------------------
// The stage and dance floor

const STAGE_DECK = 0x2b2b2e;
const STAGE_SKIRT = 0x18181a;
const TRUSS_METAL = 0x9aa0a6;
const SPEAKER_BOX = 0x151517;
const SPEAKER_CONE = 0x3a3a3e;
const DECKS = 0x0f0f10;
const TILE_COLOURS = [0xff3d7f, 0x3dd6ff, 0xffd23d, 0x8a5cff, 0x3dff9a] as const;

/** The stage: its deck and skirt, steps, the DJ's booth with decks on it, the speaker stacks, and the truss over all. */
export function stageParts(): THREE.BufferGeometry[] {
  const st = ISLAND_STAGE;
  const out: THREE.BufferGeometry[] = [];
  const [stage, floor, booth, ...rest] = danceStageStatics();
  out.push(turned(stage!, STAGE_SKIRT));
  out.push(box(st.east - st.west, 0.04, st.south - st.north, (st.west + st.east) / 2, st.rise + 0.02, (st.north + st.south) / 2, STAGE_DECK));
  // The floor's base under the tiles: a dark frame showing round their edge.
  out.push(turned(floor!, STAGE_SKIRT));
  out.push(turned(booth!, DECKS));
  const b = ISLAND_DJ_BOOTH;
  for (const k of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 16).translate((b.west + b.east) / 2, st.rise + b.height + 0.015, (b.north + b.south) / 2 + k * 0.8), SPEAKER_CONE));
  const steps = rest.slice(0, ISLAND_STAGE_STEPS.count - 1);
  for (const s of steps) out.push(turned(s, STAGE_DECK));
  for (const s of ISLAND_SPEAKERS) {
    const h = ISLAND_SPEAKER.height;
    out.push(box(ISLAND_SPEAKER.half * 2, h, ISLAND_SPEAKER.half * 2, s.x, st.rise + h / 2, s.z, SPEAKER_BOX));
    // Two cones on the face toward the floor (east).
    for (const y of [0.55, 1.45]) out.push(paint(new THREE.CylinderGeometry(0.3, 0.3, 0.04, 16).rotateZ(Math.PI / 2).translate(s.x + ISLAND_SPEAKER.half + 0.02, st.rise + y, s.z), SPEAKER_CONE));
  }
  for (const p of rest.slice(ISLAND_STAGE_STEPS.count - 1 + ISLAND_SPEAKERS.length)) out.push(turned(p, TRUSS_METAL));
  // The truss's top: a beam along each side over the posts.
  const top = st.rise + ISLAND_TRUSS.height;
  const [x0, x1, z0, z1] = [st.west + 0.2, st.east - 0.2, st.north + 0.2, st.south - 0.2];
  out.push(box(x1 - x0 + 0.3, 0.3, 0.3, (x0 + x1) / 2, top, z0, TRUSS_METAL), box(x1 - x0 + 0.3, 0.3, 0.3, (x0 + x1) / 2, top, z1, TRUSS_METAL));
  out.push(box(0.3, 0.3, z1 - z0, x0, top, (z0 + z1) / 2, TRUSS_METAL), box(0.3, 0.3, z1 - z0, x1, top, (z0 + z1) / 2, TRUSS_METAL));
  // Lamps hung along the front beam, aimed down at the floor.
  for (let z = z0 + 1.5; z < z1 - 1; z += 2) out.push(box(0.3, 0.4, 0.3, x1, top - 0.35, z, SPEAKER_BOX));
  return out.map(flat);
}

/** The dance floor's tiles, in two checkered sets (each one geometry), coloured round a palette. */
export function danceTiles(): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const f = ISLAND_DANCE_FLOOR;
  const sets: THREE.BufferGeometry[][] = [[], []];
  const nx = Math.round((f.east - f.west) / f.tile);
  const nz = Math.round((f.south - f.north) / f.tile);
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const g = new THREE.PlaneGeometry(f.tile - 0.06, f.tile - 0.06).rotateX(-Math.PI / 2).translate(f.west + (i + 0.5) * f.tile, f.top + 0.005, f.north + (j + 0.5) * f.tile);
      sets[(i + j) % 2]!.push(flat(paint(g, TILE_COLOURS[(i * 3 + j * 2) % TILE_COLOURS.length]!)));
    }
  }
  return sets.map((parts) => {
    const g = mergeGeometries(parts, false)!;
    for (const p of parts) p.dispose();
    return g;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
}

const CANVAS = 0xf1e9d6;
const BOTTLES = [0x2f7a4a, 0x8a3b2e, 0xd9c27a, 0x3a5f8a] as const;

/** The beach bar: a teak counter with a stone top, a back bar of shelves and bottles, under a canvas shade on four posts. */
export function barParts(): THREE.BufferGeometry[] {
  const b = ISLAND_BAR;
  const sh = ISLAND_BAR_SHADE;
  const [counter, ...posts] = islandBarStatics();
  const out = [turned(counter!, TEAK)];
  const mx = (b.west + b.east) / 2;
  out.push(box(b.east - b.west + 0.2, 0.06, b.south - b.north + 0.3, mx, b.height + 0.03, (b.north + b.south) / 2, STONE));
  // The back bar against the shade's north edge, a shelf of bottles on it.
  out.push(box(b.east - b.west, 1.0, 0.5, mx, 0.5, sh.north + 0.4, TEAK));
  for (let i = 0; i < 12; i++) out.push(box(0.08, 0.3, 0.08, b.west + 0.4 + i * ((b.east - b.west - 0.8) / 11), 1.15, sh.north + 0.4, BOTTLES[i % BOTTLES.length]!));
  for (const p of posts) out.push(turned(p, TEAK));
  // The canvas: a shallow pitched roof, its ridge along the bar.
  const run = (sh.south - sh.north) / 2;
  const pitch = Math.atan2(0.5, run);
  const len = Math.hypot(run, 0.5) + 0.2;
  for (const k of [-1, 1]) {
    const g = new THREE.BoxGeometry(sh.east - sh.west + 0.4, 0.05, len).rotateX(k * pitch).translate(mx, sh.height + 0.25, (sh.north + sh.south) / 2 + (k * run) / 2);
    out.push(paint(g, CANVAS));
  }
  return out.map(flat);
}

// ---------------------------------------------------------------------------------------------------------------
// The casino

const LIMESTONE = 0xe9dfc8;
const GOLD = 0xc9a44a;
const CARPET = 0x6e1a2a;
const WALLPAPER = 0x3d2430;
const CEILING = 0x231a1f;
const MARQUEE_LIGHT = 0xfff1c4;

/** The casino: limestone walls with dark glass high up, a gold cornice, a marquee over the doors; inside, carpet, papered walls and chandeliers. */
export function casinoParts(): THREE.BufferGeometry[] {
  const c = ISLAND_CASINO;
  const d = ISLAND_CASINO_DOOR;
  const out: THREE.BufferGeometry[] = [];
  const walls = islandCasinoStatics();
  const roof = walls.pop()!;
  for (const w of walls) out.push(turned(w, LIMESTONE));
  out.push(turned(roof, LIMESTONE));
  const mx = (c.west + c.east) / 2;
  const mz = (c.north + c.south) / 2;
  const [w, dd] = [c.east - c.west, c.south - c.north];
  // The cornice round the top, and a plinth round the foot.
  out.push(box(w + 0.4, 0.4, dd + 0.4, mx, c.height + 0.1, mz, GOLD));
  // Dark glass high up on every face (outside), in bays between limestone piers.
  const glassY = 4.2;
  const glassH = 2.2;
  for (let x = c.west + 1.5; x + 2.5 <= c.east - 1; x += 3.5) {
    out.push(box(2.5, glassH, 0.06, x + 1.25, glassY + glassH / 2, c.north - 0.03, GLASS));
    out.push(box(2.5, glassH, 0.06, x + 1.25, glassY + glassH / 2, c.south + 0.03, GLASS));
  }
  for (let z = c.north + 1.5; z + 2.5 <= c.south - 1; z += 3.5) {
    out.push(box(0.06, glassH, 2.5, c.east + 0.03, glassY + glassH / 2, z + 1.25, GLASS));
    if (Math.abs(z + 1.25 - d.z) > d.halfWidth + 1.5) out.push(box(0.06, glassH, 2.5, c.west - 0.03, glassY + glassH / 2, z + 1.25, GLASS));
  }
  // The marquee: a deep canopy over the doors, lit underneath, on two gold columns.
  out.push(box(3.2, 0.4, d.halfWidth * 2 + 2.4, c.west - 1.6, d.height + 0.3, d.z, GOLD));
  out.push(box(3.0, 0.04, d.halfWidth * 2 + 2.2, c.west - 1.6, d.height + 0.08, d.z, MARQUEE_LIGHT));
  for (const k of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(0.18, 0.2, d.height + 0.1, 12).translate(c.west - 2.9, (d.height + 0.1) / 2, d.z + k * (d.halfWidth + 0.9)), GOLD));
  // Inside: carpet over the floor (and the path's end under the doors), papered walls, a dark ceiling, chandeliers.
  const t = c.wall;
  out.push(box(w - 2 * t, 0.02, dd - 2 * t, mx, 0.045, mz, CARPET));
  const lining = 0.02;
  out.push(box(w - 2 * t, c.height, lining, mx, c.height / 2, c.north + t + lining / 2, WALLPAPER), box(w - 2 * t, c.height, lining, mx, c.height / 2, c.south - t - lining / 2, WALLPAPER));
  out.push(box(lining, c.height, dd - 2 * t, c.east - t - lining / 2, c.height / 2, mz, WALLPAPER));
  for (const [z0, z1] of [[c.north + t, d.z - d.halfWidth], [d.z + d.halfWidth, c.south - t]] as const) out.push(box(lining, c.height, z1 - z0, c.west + t + lining / 2, c.height / 2, (z0 + z1) / 2, WALLPAPER));
  out.push(box(lining, c.height - d.height, d.halfWidth * 2, c.west + t + lining / 2, (c.height + d.height) / 2, d.z, WALLPAPER));
  out.push(box(w - 2 * t, lining, dd - 2 * t, mx, c.height - lining / 2, mz, CEILING));
  for (const x of [c.west + w * 0.3, c.west + w * 0.7]) {
    for (const z of [c.north + dd * 0.3, c.north + dd * 0.7]) {
      out.push(box(0.04, 1.2, 0.04, x, c.height - 0.6, z, GOLD));
      out.push(paint(new THREE.CylinderGeometry(0.9, 0.5, 0.6, 12).translate(x, c.height - 1.5, z), MARQUEE_LIGHT));
    }
  }
  return out.map(flat);
}

// ---------------------------------------------------------------------------------------------------------------
// The superyacht

const HULL_WHITE = 0xf4f6f7;
const HULL_NAVY = 0x1d2b44;

/** The hull's outline from above: square stern, parallel sides to the shoulder, closing to a point at the bow. As shape points (x, -z). */
function hullShape(inset = 0): THREE.Shape {
  const y = SUPERYACHT;
  const hb = y.beam / 2 - inset;
  const z = SUPERYACHT_Z;
  const shape = new THREE.Shape();
  shape.moveTo(y.stern + inset, -(z - hb));
  shape.lineTo(y.shoulder, -(z - hb));
  shape.lineTo(y.bow - inset * 2, -z);
  shape.lineTo(y.shoulder, -(z + hb));
  shape.lineTo(y.stern + inset, -(z + hb));
  shape.closePath();
  return shape;
}

/** The hull between two heights: the outline extruded upward. */
function hullBand(y0: number, y1: number, color: number): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(hullShape(), { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0);
  return paint(g, color);
}

/** The superyacht: a navy hull below the boot line, white above, a teak deck, white superstructure banded with dark glass, the gangway. */
export function yachtParts(): THREE.BufferGeometry[] {
  const y = SUPERYACHT;
  const z = SUPERYACHT_Z;
  const out: THREE.BufferGeometry[] = [];
  const boot = WATER_LEVEL + 0.35;
  out.push(hullBand(y.keel, boot, HULL_NAVY), hullBand(boot, y.deck, HULL_WHITE));
  out.push(paint(new THREE.ShapeGeometry(hullShape(0.05)).rotateX(-Math.PI / 2).translate(0, y.deck + 0.01, 0), TEAK));
  const statics = superyachtStatics();
  // Skip the hull's own boxes (drawn as bands above); draw the bulwark, the superstructure, its rails and the stair.
  const hullBoxes = 1 + 2 + 4;
  for (const b of statics.slice(hullBoxes)) out.push(turned(b, b.hz > 1 && b.hy > 1 ? HULL_WHITE : b.y < y.upper && b.hx < 0.3 ? TEAK : HULL_WHITE));
  // Glass bands round the superstructure, and the sun-deck cabin with its own band and a radar arch over it.
  const hz = y.beam / 2 - y.houseInset;
  const mx = (y.houseAft + y.houseFore) / 2;
  const len = y.houseFore - y.houseAft;
  out.push(box(len - 1.2, 1.1, hz * 2 + 0.04, mx, y.deck + 1.8, z, GLASS));
  const cabin = { aft: y.houseAft + 6, fore: y.houseFore - 2.5 };
  out.push(box(cabin.fore - cabin.aft, 2.2, hz * 2 - 1.6, (cabin.aft + cabin.fore) / 2, y.upper + 1.1, z, HULL_WHITE));
  out.push(box(cabin.fore - cabin.aft - 0.8, 0.9, hz * 2 - 1.56, (cabin.aft + cabin.fore) / 2, y.upper + 1.3, z, GLASS));
  out.push(box(0.4, 2.4, hz * 2 - 2, cabin.aft + 1.5, y.upper + 3.4, z, HULL_WHITE));
  out.push(box(1.2, 0.3, 0.3, cabin.aft + 1.5, y.upper + 4.7, z, FASCIA));
  // The upper deck's teak, behind the cabin.
  out.push(box(cabin.aft - y.houseAft, 0.04, hz * 2, (y.houseAft + cabin.aft) / 2, y.upper + 0.02, z, TEAK));
  for (const b of gangwayStatics()) out.push(turned(b, TEAK));
  return out.map(flat);
}
