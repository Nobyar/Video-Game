import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  BATTLESHIP,
  BATTLESHIP_BERTH,
  BATTLESHIP_BOUNDS,
  battleshipParts,
  BULKHEADS,
  halfBeam,
  MAIN_GUN,
  roomFittings,
  SHIP_ROOMS,
  SHIP_STAIRS,
  shipX,
  shipZ,
  stairEnd,
  SUPERSTRUCTURE,
  TURRETS,
  WATER_LEVEL,
  type StaticBox,
} from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The battleship at Cayo Hierro's south quay (shared world/battleship.ts has her plan and colliders). Outside, a faired
 * hull lofted from her half-beams (haze grey topsides, a black boot-top at the waterline, red below), a teak main deck
 * with its hatch, rails along the true deck edge, the turrets with their guns, the superstructure, the bridge's
 * windows, the funnel and a tripod mast. Inside, the lower deck's walls, floor and ceiling, its furniture, and strip
 * lights along the corridor. The interior walls and stairs are the colliders themselves.
 *
 * Four draws: everything opaque in one vertex-coloured mesh, the teak deck, the bridge's glass and the corridor
 * lights. Hidden past the draw distance.
 */

const HAZE = 0x7f878d;
const HAZE_LIGHT = 0x9aa1a6;
const BOOT = 0x1d1f20;
const RED = 0x6e2a22;
const STEEL = 0x55595c;
const INTERIOR = 0xb9c0b4;
const FLOOR = 0x5d3a33;
const CEILING = 0xd5d8d0;
const STAIR = 0x6b6f70;
const GUN = 0x6f777c;
const BLACK = 0x222324;

const FITTING: Record<string, number> = { berths: 0x4c5a4a, mess: 0x8a7a5e, galley: 0xa9adab, sickbay: 0xe3e4df, engine: 0x6a6e66, magazine: 0x5a5d3c, stores: 0x7d6a4c };

const solid = (b: StaticBox, color: number): THREE.BufferGeometry => paint(new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2).translate(b.x, b.y, b.z).toNonIndexed(), color);
const block = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): THREE.BufferGeometry => solid({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 }, color);

/** Stations along her length for the loft, bow and stern included, closer together where the hull curves. */
export function stations(): number[] {
  const S = BATTLESHIP;
  const out: number[] = [];
  for (let u = -S.half; u < S.half; u += u < -80 || u > 60 ? 2.5 : 5) out.push(u);
  out.push(S.half);
  return out;
}

/**
 * The hull's sides, lofted through each station's section: from the deck edge down the topsides, the boot-top at the
 * waterline, the bilge, to the flat of the keel. Rows are doubled where the paint changes so the bands are crisp.
 */
export function hullLoft(): THREE.BufferGeometry {
  const S = BATTLESHIP;
  const W = WATER_LEVEL;
  // Each row: the half-beam's share at that height, the height, and its paint.
  const rows: [number, number, number][] = [
    [1, S.main, HAZE],
    [0.985, W + 0.9, HAZE],
    [0.985, W + 0.9, BOOT],
    [0.975, W - 0.3, BOOT],
    [0.975, W - 0.3, RED],
    [0.9, S.keel + 2, RED],
    [0.62, S.keel, RED],
    [0, S.keel, RED],
  ];
  const us = stations();
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (const u of us) {
      const hb = halfBeam(u);
      for (const [k, y, color] of rows) {
        pos.push(shipX(u), y, shipZ(side * hb * k));
        c.setHex(color, THREE.SRGBColorSpace);
        col.push(c.r, c.g, c.b);
      }
    }
    const R = rows.length;
    for (let i = 0; i + 1 < us.length; i++) {
      for (let r = 0; r + 1 < R; r++) {
        if (rows[r]![1] === rows[r + 1]![1] && rows[r]![0] === rows[r + 1]![0]) continue;
        const a = base + i * R + r;
        const b = a + R;
        // Faces outward on both sides.
        if (side > 0) idx.push(a, a + 1, b, b, a + 1, b + 1);
        else idx.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  // A transom across the stern, from the deck down to the keel.
  const hs = halfBeam(-S.half);
  const transom = block(shipX(-S.half) - 0.05, shipX(-S.half) + 0.05, S.keel, S.main, shipZ(-hs), shipZ(hs), HAZE);
  const merged = mergeGeometries([withUv(flat), transom], false)!;
  flat.dispose();
  transom.dispose();
  return merged;
}

/** Gives a geometry an empty uv set if it has none, so it merges with the boxes. */
function withUv(g: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.getAttribute('position').count * 2), 2));
  return g;
}

/** The main deck: her outline at deck height, less the hatch's opening. */
export function deckGeometry(): THREE.BufferGeometry {
  const us = stations();
  // The shape in (u, -v), turned flat so it faces up with z = v.
  const outline = [...us.map((u) => new THREE.Vector2(u, halfBeam(u))), ...[...us].reverse().map((u) => new THREE.Vector2(u, -halfBeam(u)))];
  const shape = new THREE.Shape(outline);
  const h = SHIP_STAIRS[0]!;
  const [h0, h1] = [h.u0, stairEnd(h) + h.run];
  shape.holes.push(new THREE.Path([new THREE.Vector2(h0, -h.v0), new THREE.Vector2(h0, -h.v1), new THREE.Vector2(h1, -h.v1), new THREE.Vector2(h1, -h.v0)]));
  const g = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(BATTLESHIP_BERTH.x, BATTLESHIP.main + 0.01, BATTLESHIP_BERTH.z);
  return g;
}

/** Rails along the true deck edge: a top rail between stations, and stanchions every station. */
function railParts(): THREE.BufferGeometry[] {
  const S = BATTLESHIP;
  const out: THREE.BufferGeometry[] = [];
  const us = stations();
  const y = S.main + S.rail;
  for (const side of [-1, 1]) {
    for (let i = 0; i + 1 < us.length; i++) {
      const [a, b] = [us[i]!, us[i + 1]!];
      // The gangway comes aboard through the port rail.
      if (side < 0 && b > -12 && a < -8) continue;
      const [x0, z0, x1, z1] = [shipX(a), shipZ(side * halfBeam(a)), shipX(b), shipZ(side * halfBeam(b))];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const rail = new THREE.BoxGeometry(len, 0.06, 0.06).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      out.push(paint(rail.toNonIndexed(), HAZE_LIGHT));
      out.push(block(x0 - 0.03, x0 + 0.03, S.main, y, z0 - 0.03, z0 + 0.03, HAZE_LIGHT));
    }
  }
  return out;
}

/** A turret's guns: barrels out of its face, toward the bow or the stern. */
function gunParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const t of TURRETS) {
    const face = shipX(t.u + t.facing * t.hu);
    for (let k = 0; k < MAIN_GUN.count; k++) {
      const v = (k - (MAIN_GUN.count - 1) / 2) * MAIN_GUN.spacing;
      const barrel = new THREE.CylinderGeometry(0.32, 0.45, MAIN_GUN.length, 10, 1, false).rotateZ(Math.PI / 2).translate(face + (t.facing * MAIN_GUN.length) / 2, t.barbette + MAIN_GUN.y - 0.4, shipZ(v));
      out.push(paint(barrel.toNonIndexed(), GUN));
    }
    // A sighting hood and a rangefinder's arms on the turret's roof.
    out.push(block(shipX(t.u - 1), shipX(t.u + 1), t.top, t.top + 0.7, shipZ(-t.hv + 1), shipZ(-t.hv + 2.4), STEEL));
    out.push(block(shipX(t.u - t.facing * 3) - 0.3, shipX(t.u - t.facing * 3) + 0.3, t.top, t.top + 0.5, shipZ(-t.hv - 0.6), shipZ(t.hv + 0.6), STEEL));
  }
  return out;
}

/** The tripod mast over the bridge, its yards and radar, and the funnel's cap. */
function mastParts(): THREE.BufferGeometry[] {
  const T = SUPERSTRUCTURE;
  const top = T.roof + T.bridge.top;
  const out: THREE.BufferGeometry[] = [];
  const foot = shipX(T.bridge.u0 + 4);
  const peak = new THREE.Vector3(foot, top + 18, shipZ(0));
  for (const [dx, dz] of [[0, 0], [-5, -3], [-5, 3]] as const) {
    const base = new THREE.Vector3(foot + dx, top, shipZ(dz));
    const dir = new THREE.Vector3().subVectors(peak, base);
    const leg = new THREE.CylinderGeometry(0.22, 0.32, dir.length(), 8).translate(0, dir.length() / 2, 0);
    leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize()));
    leg.translate(base.x, base.y, base.z);
    out.push(paint(leg.toNonIndexed(), HAZE_LIGHT));
  }
  out.push(block(foot - 0.15, foot + 0.15, top + 14, top + 14.3, shipZ(-6), shipZ(6), HAZE_LIGHT));
  out.push(block(foot - 1.5, foot + 1.5, top + 18, top + 19.2, shipZ(-0.6), shipZ(0.6), STEEL));
  out.push(block(foot - 0.08, foot + 0.08, top + 19.2, top + 25, shipZ(-0.08), shipZ(0.08), STEEL));
  const F = T.funnel;
  out.push(block(shipX(F.u0) - 0.1, shipX(F.u1) + 0.1, F.top - 1.5, F.top + 0.2, shipZ(-F.v) - 0.1, shipZ(F.v) + 0.1, BLACK));
  return out;
}

/** The lower deck's floor and ceiling over its hollow, and the corridor's lights. */
function lowerDeckShell(): THREE.BufferGeometry[] {
  const S = BATTLESHIP;
  const [i0, i1] = S.interior;
  const hb = S.beam - S.hull;
  return [
    block(shipX(i0), shipX(i1), S.lower - 0.02, S.lower + 0.005, shipZ(-hb), shipZ(hb), FLOOR),
    block(shipX(i0), shipX(i1), S.main - S.slab - 0.005, S.main - S.slab + 0.01, shipZ(-hb), shipZ(hb), CEILING),
  ];
}

/** Strip lights along the corridor's ceiling, one between each pair of bulkheads, and one in each room. */
export function lightParts(): THREE.BufferGeometry[] {
  const S = BATTLESHIP;
  const y = S.main - S.slab - 0.04;
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < BULKHEADS.length; i++) {
    const mid = (BULKHEADS[i]! + BULKHEADS[i + 1]!) / 2;
    out.push(block(shipX(mid - 3), shipX(mid + 3), y - 0.04, y, shipZ(-0.15), shipZ(0.15), 0xffffff));
    for (const side of [-1, 1]) out.push(block(shipX(mid - 2), shipX(mid + 2), y - 0.04, y, shipZ(side * 8 - 0.15), shipZ(side * 8 + 0.15), 0xffffff));
  }
  // Over the superstructure's two levels and the bridge.
  const T = SUPERSTRUCTURE;
  for (const yy of [T.floor2 - S.slab - 0.04, T.roof - S.slab - 0.04]) out.push(block(shipX(-20), shipX(20), yy - 0.04, yy, shipZ(-0.15), shipZ(0.15), 0xffffff));
  return out;
}

/** The bridge's windows: glass panes in the openings between the sill and the head, on all four sides. */
export function bridgeGlass(): THREE.BufferGeometry {
  const T = SUPERSTRUCTURE;
  const H = T.bridge;
  const [y0, y1] = [T.roof + H.sill, T.roof + H.head];
  const ym = (y0 + y1) / 2;
  const hgt = y1 - y0;
  const parts = [
    new THREE.PlaneGeometry(H.u1 - H.u0, hgt).translate(shipX((H.u0 + H.u1) / 2), ym, shipZ(-H.v + 0.15)),
    new THREE.PlaneGeometry(H.u1 - H.u0, hgt).rotateY(Math.PI).translate(shipX((H.u0 + H.u1) / 2), ym, shipZ(H.v - 0.15)),
    new THREE.PlaneGeometry(2 * H.v, hgt).rotateY(Math.PI / 2).translate(shipX(H.u0 + 0.15), ym, shipZ(0)),
  ];
  // The forward windows either side of the door.
  for (const s of [-1, 1]) parts.push(new THREE.PlaneGeometry(H.v - 0.8, hgt).rotateY(-Math.PI / 2).translate(shipX(H.u1 - 0.15), ym, shipZ((s * (H.v + 0.8)) / 2)));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** Portholes: dark discs (squares) along her topsides, and windows along the superstructure's levels. */
function portholeParts(): THREE.BufferGeometry[] {
  const S = BATTLESHIP;
  const T = SUPERSTRUCTURE;
  const out: THREE.BufferGeometry[] = [];
  for (let u = S.interior[0] + 2; u < S.interior[1] - 1; u += 3) {
    for (const side of [-1, 1]) {
      const z = shipZ(side * (S.beam + 0.02));
      out.push(block(shipX(u) - 0.25, shipX(u) + 0.25, S.lower + 1.4, S.lower + 1.9, z - 0.03, z + 0.03, BLACK));
    }
  }
  for (const y of [S.main + 1.4, T.floor2 + 1.4]) {
    for (let u = T.u0 + 2; u < T.u1 - 1; u += 3) {
      if (Math.abs(u) < 1.5) continue;
      for (const side of [-1, 1]) {
        const z = shipZ(side * (T.v + 0.02));
        out.push(block(shipX(u) - 0.5, shipX(u) + 0.5, y, y + 0.9, z - 0.03, z + 0.03, BLACK));
      }
    }
  }
  return out;
}

/** Every opaque part, vertex-coloured. */
export function opaqueParts(): THREE.BufferGeometry[] {
  const p = battleshipParts();
  const S = BATTLESHIP;
  const [i0, i1] = S.interior;
  // Of the hull's boxes, only what shows inside her: the lower deck's shell walls (the faired loft is the outside).
  const shell = p.hull.filter((b) => b.y > S.lower && b.y < S.main - S.slab && b.x > shipX(i0) && b.x < shipX(i1) && b.hz < 1);
  return [
    withUv(hullLoft()),
    ...shell.map((b) => solid(b, INTERIOR)),
    ...lowerDeckShell(),
    ...p.lowerDeck.map((b) => solid(b, INTERIOR)),
    ...p.stairs.map((b) => solid(b, STAIR)),
    ...fittingParts(),
    ...p.hatch.map((b) => solid(b, HAZE)),
    ...p.superstructure.map((b) => solid(b, HAZE_LIGHT)),
    ...p.turrets.map((b) => solid(b, HAZE)),
    ...p.gangway.map((b) => solid(b, STEEL)),
    ...railParts(),
    ...gunParts(),
    ...mastParts(),
    ...portholeParts(),
  ];
}

/** The lower deck's furniture, room by room, in each room's own paint. */
function fittingParts(): THREE.BufferGeometry[] {
  const S = BATTLESHIP;
  return SHIP_ROOMS.flatMap((r) => roomFittings(r).map((f) => block(shipX(f.u0), shipX(f.u1), S.lower, S.lower + f.h, shipZ(f.v0), shipZ(f.v1), FITTING[r.kind] ?? INTERIOR)));
}

/** Her bounds for the draw range: the hull's box (her mast and guns are inside it in plan). */
const REACH = { west: BATTLESHIP_BOUNDS.west - MAIN_GUN.length, east: BATTLESHIP_BOUNDS.east, north: BATTLESHIP_BOUNDS.north, south: BATTLESHIP_BOUNDS.south };

export class BattleshipView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'battleship';
    const add = (g: THREE.BufferGeometry, m: THREE.Material, name: string, cast: boolean) => {
      const mesh = new THREE.Mesh(g, m);
      mesh.name = name;
      mesh.castShadow = cast && shadows;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(m);
    };
    const parts = opaqueParts();
    add(mergeGeometries(parts, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.68, metalness: 0.25 }), 'battleship-hull', true);
    for (const g of parts) g.dispose();
    add(deckGeometry(), new THREE.MeshStandardNodeMaterial({ color: 0x8c7253, roughness: 0.85, metalness: 0 }), 'battleship-deck', false);
    add(bridgeGlass(), new THREE.MeshStandardNodeMaterial({ color: 0x31434d, roughness: 0.1, metalness: 0.2, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), 'battleship-glass', false);
    const lights = lightParts();
    add(mergeGeometries(lights, false)!, new THREE.MeshStandardNodeMaterial({ color: 0xffffff, emissive: 0xfff4dc, emissiveIntensity: 2.2, roughness: 0.5 }), 'battleship-lights', false);
    for (const g of lights) g.dispose();
  }

  update(camera: THREE.Vector3): void {
    const dx = Math.max(REACH.west - camera.x, 0, camera.x - REACH.east);
    const dz = Math.max(REACH.north - camera.z, 0, camera.z - REACH.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
