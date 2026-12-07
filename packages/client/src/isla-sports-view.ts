import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  ISLA_FLOODLIGHT_HEIGHT,
  ISLA_FLOODLIGHTS,
  ISLA_GOAL,
  hoopsOf,
  HOOP_REACH,
  ISLA_CLUBHOUSE,
  ISLA_COURTS,
  ISLA_GOALS,
  ISLA_PITCH,
  ISLA_SPORTS_BOUNDS,
  ISLA_STAND,
  ISLA_TENNIS,
  standColumns,
  TENNIS_FENCE,
  TENNIS_GATE_X,
  type Area,
} from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's sports park (shared world/isla-sports.ts has the plan and colliders): a striped football pitch with
 * its markings, goals and nets, a covered stand of blue seats, four floodlight masts, two basketball courts with
 * hoops, a fenced tennis court with its net, and the clubhouse.
 *
 * Three draws: the paint on the ground, the structures (one vertex-coloured mesh), and the chain-link fence (see-through).
 * Hidden past the draw distance.
 */

const GRASS = [0x4f8a3a, 0x5c9744] as const;
const LINE = 0xf4f4ef;
const COURT_BLUE = 0x2f5f8f;
const COURT_EDGE = 0x3f7a55;
const TENNIS_IN = 0x3a6fa0;
const TENNIS_OUT = 0x3d7b5a;
const WHITE = 0xf3f3ef;
const STEEL = 0x8e9497;
const CONCRETE = 0xb9b4aa;
const SEAT = 0x2b62b5;
const RIM = 0xe0601d;
const CLUB = 0xefe6d2;
const CLUB_TRIM = 0x2d6a4f;
const DARK = 0x22303a;

/** Heights of the paint over the ground: surfaces, then the lines on them (clear of the sidewalks' 0.018). */
export const PAINT_Y = { surface: 0.026, line: 0.034 } as const;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** A flat quad on the ground (x0..x1, z0..z1) at height y. */
function flat(x0: number, x1: number, z0: number, z1: number, y: number, color: number): THREE.BufferGeometry {
  return paint(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, y, (z0 + z1) / 2).toNonIndexed(), color);
}

/** A painted line from (x0, z0) to (x1, z1), `w` wide. */
function line(x0: number, z0: number, x1: number, z1: number, w = 0.12, y: number = PAINT_Y.line, color: number = LINE): THREE.BufferGeometry {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const g = new THREE.PlaneGeometry(len, w).rotateX(-Math.PI / 2).rotateY(-Math.atan2(z1 - z0, x1 - x0)).translate((x0 + x1) / 2, y, (z0 + z1) / 2);
  return paint(g.toNonIndexed(), color);
}

/** An arc of painted line round (cx, cz), radius r, from angle a0 to a1 (radians, x toward z), in segments. */
function arc(cx: number, cz: number, r: number, a0: number, a1: number, w = 0.12, color = LINE): THREE.BufferGeometry[] {
  const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * r) / 1.2));
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const [p, q] = [a0 + ((a1 - a0) * i) / n, a0 + ((a1 - a0) * (i + 1)) / n];
    out.push(line(cx + Math.cos(p) * r, cz + Math.sin(p) * r, cx + Math.cos(q) * r, cz + Math.sin(q) * r, w, PAINT_Y.line, color));
  }
  return out;
}

/** The outline of a box of painted line. */
const outline = (a: Area, w = 0.12, color = LINE): THREE.BufferGeometry[] => [
  line(a.west, a.north, a.east, a.north, w, PAINT_Y.line, color),
  line(a.west, a.south, a.east, a.south, w, PAINT_Y.line, color),
  line(a.west, a.north, a.west, a.south, w, PAINT_Y.line, color),
  line(a.east, a.north, a.east, a.south, w, PAINT_Y.line, color),
];

/** Everything painted on the ground: the pitch's stripes and markings, the courts' surfaces and lines. */
export function groundPaint(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const P = ISLA_PITCH;
  const [cx, cz] = [(P.west + P.east) / 2, (P.north + P.south) / 2];
  // Mowing stripes across the pitch and its run-off.
  const stripes = 12;
  const [x0, x1] = [P.west - 3, P.east + 3];
  for (let i = 0; i < stripes; i++) out.push(flat(x0 + ((x1 - x0) * i) / stripes, x0 + ((x1 - x0) * (i + 1)) / stripes, P.north - 3, P.south + 3, PAINT_Y.surface, GRASS[i % 2]!));
  // Touchlines, goal lines, the halfway line, centre circle and spot, and each end's boxes, spot and arc.
  out.push(...outline(P), line(cx, P.north, cx, P.south));
  out.push(...arc(cx, cz, 9.15, 0, Math.PI * 2), flat(cx - 0.15, cx + 0.15, cz - 0.15, cz + 0.15, PAINT_Y.line, LINE));
  for (const side of [-1, 1]) {
    const goalX = side < 0 ? P.west : P.east;
    const inward = -side;
    const box = (depth: number, half: number): Area => ({ west: Math.min(goalX, goalX + inward * depth), east: Math.max(goalX, goalX + inward * depth), north: cz - half, south: cz + half });
    out.push(...outline(box(16.5, 20.15)), ...outline(box(5.5, 9.15)));
    const spot = goalX + inward * 11;
    out.push(flat(spot - 0.15, spot + 0.15, cz - 0.15, cz + 0.15, PAINT_Y.line, LINE));
    // The arc outside the penalty area: the part of a 9.15 m circle round the spot beyond the box's edge.
    const a = Math.acos(5.5 / 9.15);
    out.push(...(inward > 0 ? arc(spot, cz, 9.15, -a, a) : arc(spot, cz, 9.15, Math.PI - a, Math.PI + a)));
  }
  // The basketball courts: a green surround, a blue playing surface, and the lines.
  for (const c of ISLA_COURTS) {
    out.push(flat(c.west - 1.5, c.east + 1.5, c.north - 1.5, c.south + 1.5, PAINT_Y.surface, COURT_EDGE));
    out.push(flat(c.west, c.east, c.north, c.south, PAINT_Y.surface + 0.003, COURT_BLUE));
    const mid = (c.west + c.east) / 2;
    const half = (c.north + c.south) / 2;
    out.push(...outline(c, 0.08), line(c.west, half, c.east, half, 0.08), ...arc(mid, half, 1.8, 0, Math.PI * 2, 0.08));
    for (const end of [c.north, c.south]) {
      const dir = end === c.north ? 1 : -1;
      out.push(...outline({ west: mid - 2.45, east: mid + 2.45, north: Math.min(end, end + dir * 5.8), south: Math.max(end, end + dir * 5.8) }, 0.08));
      // The three-point arc round the rim, 1.575 out from the baseline.
      const rim = end + dir * 1.575;
      out.push(...(dir > 0 ? arc(mid, rim, 6.75, 0.15, Math.PI - 0.15, 0.08) : arc(mid, rim, 6.75, Math.PI + 0.15, Math.PI * 2 - 0.15, 0.08)));
    }
  }
  // The tennis court: green run-off, blue court, lines (doubles 10.97 by 23.77, singles 8.23, service 6.40 from the net).
  const T = ISLA_TENNIS;
  out.push(flat(T.west, T.east, T.north, T.south, PAINT_Y.surface, TENNIS_OUT));
  const [tx, tz] = [(T.west + T.east) / 2, (T.north + T.south) / 2];
  const court: Area = { west: tx - 5.485, east: tx + 5.485, north: tz - 11.885, south: tz + 11.885 };
  out.push(flat(court.west, court.east, court.north, court.south, PAINT_Y.surface + 0.003, TENNIS_IN));
  out.push(...outline(court, 0.05));
  for (const s of [-1, 1]) out.push(line(tx + s * 4.115, court.north, tx + s * 4.115, court.south, 0.05));
  for (const s of [-1, 1]) out.push(line(tx - 4.115, tz + s * 6.4, tx + 4.115, tz + s * 6.4, 0.05));
  out.push(line(tx, tz - 6.4, tx, tz + 6.4, 0.05));
  return out;
}

/** The structures: goals and nets, the stand, the masts, the hoops, the tennis net and fence posts, the clubhouse. */
export function structures(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const { width, height, depth, post } = ISLA_GOAL;
  for (const g of ISLA_GOALS) {
    const fx = g.x + (g.back * post) / 2;
    for (const s of [-1, 1]) out.push(solid(post, height, post, fx, height / 2, g.z + s * (width / 2 + post / 2), WHITE));
    out.push(solid(post, post, width + post * 2, fx, height + post / 2, g.z, WHITE));
    // The net's frame (back bar and stanchions) and a mesh of thin cords on its back and roof.
    const bx = g.x + g.back * depth;
    out.push(solid(0.05, 0.05, width, bx, 0.03, g.z, STEEL));
    for (const s of [-1, 1]) out.push(line(g.x, g.z + s * width / 2, bx, g.z + s * width / 2, 0.05, 0.03, STEEL));
    for (let i = 0; i <= 12; i++) {
      const z = g.z - width / 2 + (width * i) / 12;
      const back = new THREE.BoxGeometry(0.02, Math.hypot(height, depth), 0.02).rotateZ(g.back * Math.atan2(depth, height)).translate(g.x + (g.back * depth) / 2, height / 2, z);
      out.push(paint(back.toNonIndexed(), 0xe8e8e8));
    }
    for (let k = 1; k < 5; k++) {
      const t = k / 5;
      out.push(solid(0.02, 0.02, width, g.x + g.back * depth * t, height * (1 - t), g.z, 0xe8e8e8));
    }
  }
  // The stand: concrete steps with a row of seats on each, the back wall, the roof and its columns.
  const S = ISLA_STAND;
  for (let r = 0; r < S.rows; r++) {
    const [e, w] = [S.east - r * S.tread, S.east - (r + 1) * S.tread];
    const top = (r + 1) * S.rise;
    out.push(solid(e - w, top, S.south - S.north, (e + w) / 2, top / 2, (S.north + S.south) / 2, CONCRETE));
    out.push(solid(0.42, 0.42, S.south - S.north - 0.6, w + 0.35, top + 0.21, (S.north + S.south) / 2, SEAT));
  }
  const back = S.east - S.rows * S.tread;
  out.push(solid(back - S.west, S.roof, S.south - S.north, (S.west + back) / 2, S.roof / 2, (S.north + S.south) / 2, CONCRETE));
  out.push(solid(S.east + 1.2 - S.west, 0.3, S.south - S.north, (S.west + S.east + 1.2) / 2, S.roof + 0.15, (S.north + S.south) / 2, WHITE));
  for (const z of standColumns()) out.push(solid(0.2, S.roof, 0.2, S.east + 0.85, S.roof / 2, z, STEEL));
  // Floodlight masts, each a tapering steel pole with a frame of lamps facing the pitch's centre.
  const [cx, cz] = [(ISLA_PITCH.west + ISLA_PITCH.east) / 2, (ISLA_PITCH.north + ISLA_PITCH.south) / 2];
  for (const f of ISLA_FLOODLIGHTS) {
    const pole = new THREE.CylinderGeometry(0.22, 0.38, ISLA_FLOODLIGHT_HEIGHT, 8).translate(f.x, ISLA_FLOODLIGHT_HEIGHT / 2, f.z);
    out.push(paint(pole.toNonIndexed(), STEEL));
    const yaw = Math.atan2(cx - f.x, cz - f.z);
    const frame = paint(new THREE.BoxGeometry(4, 2.4, 0.3).toNonIndexed(), STEEL);
    const lamps = paint(new THREE.BoxGeometry(3.6, 2, 0.1).translate(0, 0, 0.18).toNonIndexed(), 0xfdfbe8);
    const m = new THREE.Matrix4().compose(new THREE.Vector3(f.x, ISLA_FLOODLIGHT_HEIGHT + 1, f.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.35, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
    out.push(frame.applyMatrix4(m), lamps.applyMatrix4(m));
  }
  // The hoops: a pole behind each baseline, an arm out, a white board and an orange rim.
  for (const c of ISLA_COURTS) {
    for (const h of hoopsOf(c)) {
      out.push(solid(0.2, 3.4, 0.2, h.x, 1.7, h.z, DARK));
      out.push(solid(0.12, 0.12, HOOP_REACH, h.x, 3.3, h.z + (h.facing * HOOP_REACH) / 2, DARK));
      out.push(solid(1.8, 1.05, 0.05, h.x, 3.4, h.z + h.facing * HOOP_REACH, WHITE));
      out.push(solid(0.6, 0.45, 0.06, h.x, 3.25, h.z + h.facing * (HOOP_REACH + 0.02), RIM));
      // The rim's centre, 1.575 m in from the baseline (where the key and the arc are drawn from).
      const rim = new THREE.TorusGeometry(0.229, 0.012, 4, 14).rotateX(Math.PI / 2).translate(h.x, 3.05, h.z + h.facing * (HOOP_REACH + 0.375));
      out.push(paint(rim.toNonIndexed(), RIM));
    }
  }
  // The tennis net and its posts, and the fence's posts and top rail.
  const T = ISLA_TENNIS;
  const [tx, tz] = [(T.west + T.east) / 2, (T.north + T.south) / 2];
  for (const s of [-1, 1]) out.push(solid(0.1, 1.07, 0.1, tx + s * 6.4, 0.535, tz, DARK));
  out.push(solid(12.8, 0.9, 0.02, tx, 0.5, tz, 0x1e1e1e), solid(12.8, 0.07, 0.04, tx, 0.95, tz, WHITE));
  const posts: [number, number][] = [];
  for (let x = T.west; x <= T.east + 0.01; x += 3) posts.push([x, T.north], [x, T.south]);
  for (let z = T.north + 3; z < T.south - 0.01; z += 3) posts.push([T.west, z], [T.east, z]);
  posts.push([TENNIS_GATE_X, T.north], [TENNIS_GATE_X + 2, T.north]);
  for (const [x, z] of posts) out.push(solid(0.08, TENNIS_FENCE, 0.08, x, TENNIS_FENCE / 2, z, DARK));
  // The clubhouse: rendered walls, a band of dark windows, a green fascia and a door facing the court.
  const C = ISLA_CLUBHOUSE;
  const [mx, mz] = [(C.west + C.east) / 2, (C.north + C.south) / 2];
  out.push(solid(C.east - C.west, C.height, C.south - C.north, mx, C.height / 2, mz, CLUB));
  out.push(solid(C.east - C.west + 0.3, 0.6, C.south - C.north + 0.3, mx, C.height - 0.1, mz, CLUB_TRIM));
  for (const s of [-1, 1]) out.push(solid(C.east - C.west - 4, 1.3, 0.06, mx, 2, s < 0 ? C.north - 0.03 : C.south + 0.03, DARK));
  out.push(solid(1.4, 2.3, 0.08, mx + 6, 1.15, C.north - 0.05, CLUB_TRIM));
  out.push(solid(C.east - C.west + 0.4, 0.15, C.south - C.north + 0.4, mx, C.height + 0.28, mz, WHITE));
  return out;
}

/** The chain-link panels between the tennis fence's posts (the gate's gap left open). */
export function fencePanels(): THREE.BufferGeometry[] {
  const T = ISLA_TENNIS;
  const h = TENNIS_FENCE;
  const runs: [number, number, number, number][] = [
    [T.west, T.north, TENNIS_GATE_X, T.north],
    [TENNIS_GATE_X + 2, T.north, T.east, T.north],
    [T.west, T.south, T.east, T.south],
    [T.west, T.north, T.west, T.south],
    [T.east, T.north, T.east, T.south],
  ];
  return runs.map(([x0, z0, x1, z1]) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const g = new THREE.PlaneGeometry(len, h).rotateY(x0 === x1 ? Math.PI / 2 : 0).translate((x0 + x1) / 2, h / 2, (z0 + z1) / 2);
    return paint(g.toNonIndexed(), 0x4a4f52);
  });
}

export class IslaSportsView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-sports';
    const add = (name: string, parts: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, material);
      for (const p of parts) p.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-sports-paint', groundPaint(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }), false);
    add('isla-sports-structures', structures(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 }), shadows);
    add('isla-sports-fence', fencePanels(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.3, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }), false);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_SPORTS_BOUNDS;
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
