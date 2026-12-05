import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { abs, float, floor, fract, fwidth, hash, max, min, mix, smoothstep, uv, vec2, vec3 } from 'three/tsl';
import {
  CAUSEWAY_WIDTH,
  FORT_APOTHEM,
  FORT_CENTRE,
  FORT_GATE,
  FORT_GATE_SIDE,
  FORT_HALF_SIDE,
  FORT_HEIGHT,
  FORT_MOAT,
  FORT_PARAPET,
  FORT_SIDES,
  FORT_WALKWAY,
  FORT_WALL,
  FORT_ROAD_Z,
  fortPoint,
  fortSide,
  type Basin,
} from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Fort Boomer (shared world/fort-boomer.ts has the plan, the moat and the colliders): five brick walls in a pentagon
 * with granite trim, gun ports and a parapet, an arched gate in the south wall with its doors swung open, casemate
 * arches round the parade ground, guns on the walkway and a flagstaff; and round it the moat's brick-lined banks and
 * water, with the causeway over it to the gate. Three meshes (brick, the vertex-coloured trim, the water): three draws,
 * hidden past the draw distance.
 */

const GRANITE = 0xb9b4a8;
const GRANITE_DARK = 0x8f8a80;
const SHADOW = 0x1c1714;
const WALKWAY = 0x8d8577;
const PAVING = 0xa29a8c;
const TIMBER = 0x5a3e2a;
const IRON = 0x24262a;
const POLE = 0xe9e6de;
const FLAG = 0x2c4f86;
const FLAG_STRIPE = 0xf1ede2;
const MUD = 0x3a3a2c;

/** A brick in the pattern (m): a little larger than life, so the courses still read from across the bay. */
const BRICK_W = 0.46;
const BRICK_H = 0.16;
/** Half a mortar joint's width (m). */
const JOINT = 0.012;

/** Non-indexed and vertex-coloured, to merge with the trim. */
const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);

/**
 * World-metre UVs for brick: along each face and up it (u across a face, v its height), or x and z on a face that
 * looks up. Non-indexed geometry in world space.
 */
function brickUVs(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  geo.computeVertexNormals();
  const p = geo.getAttribute('position');
  const n = geo.getAttribute('normal');
  const out = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const [nx, ny, nz] = [n.getX(i), n.getY(i), n.getZ(i)];
    const flat = Math.hypot(nx, nz);
    if (Math.abs(ny) > 0.7 || flat < 1e-6) {
      out[i * 2] = x;
      out[i * 2 + 1] = z;
    } else {
      // Along the face: the horizontal direction square to its normal.
      out[i * 2] = (x * -nz + z * nx) / flat;
      out[i * 2 + 1] = y;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  if (geo.getAttribute('color')) geo.deleteAttribute('color');
  return geo;
}

/** A box of the given size, turned to face side k's normal (its x along the side, z out), at a point in side k's frame. */
function sideBox(k: number, w: number, h: number, d: number, along: number, out: number, y: number): THREE.BufferGeometry {
  const c = fortPoint(k, along, out);
  return new THREE.BoxGeometry(w, h, d).rotateY(-fortSide(k)).translate(c.x, y, c.z);
}

/** A flat shape (x across, y up) standing square to side k's normal, `out` from the middle, facing outward (or inward). */
function sideShape(k: number, shape: THREE.Shape, along: number, out: number, y: number, inward: boolean): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(shape, 6);
  // (Turned onto the side below, +z faces in toward the parade ground: half a turn first to face out.)
  if (!inward) g.rotateY(Math.PI);
  const c = fortPoint(k, along, out);
  // ShapeGeometry faces +z: turned so +z is the side's normal (as sideBox's z).
  return g.translate(0, y, 0).rotateY(-fortSide(k)).translate(c.x, 0, c.z);
}

/** An arch: a rectangle `w` wide and `h` to its springing, under a half circle. */
function archShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.absarc(0, h, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
}

/** The moat's cross-section: where its banks break (out from the middle) and the ground there. */
function moatSection(b: Basin): [number, number][] {
  const drop = -b.floor / b.bank;
  return [[b.inner, 0], [b.inner + drop, b.floor], [b.outer - drop, b.floor], [b.outer, 0]];
}

/**
 * The moat's banks in side k, between `from` and `to` along it at the moat's middle (scaled to each station's reach,
 * so a side's strip meets its neighbours' at the corners' mitres), as a strip of quads across the section.
 */
function bankStrip(k: number, section: [number, number][], from: number, to: number): THREE.BufferGeometry[] {
  const tan = Math.tan(Math.PI / FORT_SIDES);
  const pos: number[] = [];
  const at = (u: number, s: number, y: number): [number, number, number] => {
    // u in [-1, 1] runs along the side between its mitres.
    const along = u * s * tan;
    const p = fortPoint(k, along, s);
    return [p.x, y, p.z];
  };
  for (let i = 0; i + 1 < section.length; i++) {
    const [s0, y0] = section[i]!;
    const [s1, y1] = section[i + 1]!;
    const [a0, a1] = [from, to];
    const q = [at(a0, s0, y0), at(a1, s0, y0), at(a1, s1, y1), at(a0, s1, y1)];
    pos.push(...q[0]!, ...q[2]!, ...q[1]!, ...q[0]!, ...q[3]!, ...q[2]!);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return [g];
}

/** The fort's brick (walls, parapets, the moat's lining, the causeway's sides), with world-metre UVs. */
export function fortBrick(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const body = FORT_APOTHEM - FORT_WALL / 2;
  for (let k = 0; k < FORT_SIDES; k++) {
    if (k === FORT_GATE_SIDE) {
      const g = FORT_GATE.width / 2;
      const half = (FORT_HALF_SIDE - g) / 2;
      out.push(sideBox(k, FORT_HALF_SIDE - g, FORT_WALKWAY, FORT_WALL, -g - half, body, FORT_WALKWAY / 2));
      out.push(sideBox(k, FORT_HALF_SIDE - g, FORT_WALKWAY, FORT_WALL, g + half, body, FORT_WALKWAY / 2));
      out.push(sideBox(k, 2 * g, FORT_WALKWAY - FORT_GATE.height, FORT_WALL, 0, body, (FORT_WALKWAY + FORT_GATE.height) / 2));
    } else out.push(sideBox(k, 2 * FORT_HALF_SIDE, FORT_WALKWAY, FORT_WALL, 0, body, FORT_WALKWAY / 2));
    // The parapet along the outer edge, cut by an embrasure over each gun.
    const parapet = FORT_HEIGHT - FORT_WALKWAY;
    const gaps = [-FORT_HALF_SIDE * 0.45, FORT_HALF_SIDE * 0.45];
    const stops = [-FORT_HALF_SIDE, ...gaps.flatMap((a) => [a - 0.6, a + 0.6]), FORT_HALF_SIDE];
    for (let i = 0; i + 1 < stops.length; i += 2) {
      const [a, b] = [stops[i]!, stops[i + 1]!];
      out.push(sideBox(k, b - a, parapet, FORT_PARAPET, (a + b) / 2, FORT_APOTHEM - FORT_PARAPET / 2, FORT_WALKWAY + parapet / 2));
    }
    // The embrasures' sills, a little lower than the parapet.
    for (const a of gaps) out.push(sideBox(k, 1.2, parapet * 0.45, FORT_PARAPET, a, FORT_APOTHEM - FORT_PARAPET / 2, FORT_WALKWAY + parapet * 0.225));
  }
  // The moat's lining: brick banks down to the floor, side by side; on the gate's side, either side of the causeway.
  const section = moatSection(FORT_MOAT);
  for (let k = 0; k < FORT_SIDES; k++) {
    if (k !== FORT_GATE_SIDE) out.push(...bankStrip(k, section, -1, 1));
    else {
      // In side k's frame the causeway is |along| <= its half-width (the side faces south, along runs west).
      const c = CAUSEWAY_WIDTH / 2;
      const tan = Math.tan(Math.PI / FORT_SIDES);
      for (const [from, to] of [[-1, -c], [c, 1]] as const) {
        // Mitred end at the corner (u = +-1 scaled per station), square end at the causeway: built station by station.
        const pos: number[] = [];
        for (let i = 0; i + 1 < section.length; i++) {
          const [s0, y0] = section[i]!;
          const [s1, y1] = section[i + 1]!;
          const end = (s: number, y: number, u: number) => {
            const along = Math.abs(u) === 1 ? u * s * tan : u;
            const p = fortPoint(k, along, s);
            return [p.x, y, p.z];
          };
          const q = [end(s0, y0, from), end(s0, y0, to), end(s1, y1, to), end(s1, y1, from)];
          pos.push(...q[0]!, ...q[2]!, ...q[1]!, ...q[0]!, ...q[3]!, ...q[2]!);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        out.push(g);
      }
      // The causeway's sides: brick from its paving down to the banks, each side of it.
      for (const along of [-c, c]) {
        const pos: number[] = [];
        for (let i = 0; i + 1 < section.length; i++) {
          const [s0, y0] = section[i]!;
          const [s1, y1] = section[i + 1]!;
          const [p0, p1] = [fortPoint(k, along, s0), fortPoint(k, along, s1)];
          pos.push(p0.x, 0, p0.z, p1.x, y1, p1.z, p1.x, 0, p1.z, p0.x, 0, p0.z, p0.x, y0, p0.z, p1.x, y1, p1.z);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        out.push(g);
      }
    }
  }
  return out.map(brickUVs);
}

/** The granite, timber, iron and shadows: coping, plinth, gun ports, casemate arches, the gate, the guns and the flag. */
export function fortTrim(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let k = 0; k < FORT_SIDES; k++) {
    const gate = k === FORT_GATE_SIDE;
    // The walkway's flags along the top, the coping on the parapet, and a granite plinth course at the foot.
    out.push(solid(sideBox(k, 2 * FORT_HALF_SIDE, 0.12, FORT_WALL - FORT_PARAPET, 0, FORT_APOTHEM - FORT_PARAPET - (FORT_WALL - FORT_PARAPET) / 2, FORT_WALKWAY + 0.06), WALKWAY));
    out.push(solid(sideBox(k, 2 * FORT_HALF_SIDE + 0.3, 0.18, FORT_PARAPET + 0.2, 0, FORT_APOTHEM - FORT_PARAPET / 2 + 0.05, FORT_HEIGHT + 0.09), GRANITE));
    out.push(solid(sideBox(k, 2 * FORT_HALF_SIDE + 0.2, 0.25, 0.3, 0, FORT_APOTHEM + 0.1, FORT_WALKWAY - 0.6), GRANITE));
    for (const [a, b] of gate ? [[-FORT_HALF_SIDE, -FORT_GATE.width / 2 - 0.6], [FORT_GATE.width / 2 + 0.6, FORT_HALF_SIDE]] : [[-FORT_HALF_SIDE, FORT_HALF_SIDE]]) {
      out.push(solid(sideBox(k, b! - a! + 0.2, 0.7, 0.24, (a! + b!) / 2, FORT_APOTHEM + 0.1, 0.35), GRANITE_DARK));
    }
    // Gun ports in the outer face: a row of narrow, dark openings with granite sills.
    for (const along of [-0.75, -0.4, 0.4, 0.75].map((f) => f * FORT_HALF_SIDE)) {
      out.push(solid(sideBox(k, 0.8, 1.1, 0.06, along, FORT_APOTHEM + 0.02, 3.4), SHADOW));
      out.push(solid(sideBox(k, 1.2, 0.18, 0.3, along, FORT_APOTHEM + 0.1, 2.78), GRANITE));
    }
    // Casemate arches round the parade ground, on the walls' inner faces.
    const inner = FORT_APOTHEM - FORT_WALL;
    const innerHalf = inner * Math.tan(Math.PI / FORT_SIDES);
    for (const f of [-0.62, -0.21, 0.21, 0.62]) {
      if (gate && Math.abs(f) < 0.3) continue;
      out.push(solid(sideShape(k, archShape(2.6, 2.4), f * innerHalf, inner - 0.02, 0, true), SHADOW));
      out.push(solid(sideShape(k, archShape(3.2, 2.4), f * innerHalf, inner - 0.01, -0.01, true), GRANITE_DARK));
    }
    // A gun on the walkway behind each embrasure, its barrel run out over the parapet.
    for (const a of [-FORT_HALF_SIDE * 0.45, FORT_HALF_SIDE * 0.45]) {
      const along = a;
      out.push(solid(sideBox(k, 1.1, 0.5, 1.6, along, FORT_APOTHEM - 2.2, FORT_WALKWAY + 0.37), TIMBER));
      for (const s of [-0.5, 0.5]) {
        const wheel = new THREE.CylinderGeometry(0.38, 0.38, 0.1, 12).rotateZ(Math.PI / 2);
        const c = fortPoint(k, along + s * 1.15, FORT_APOTHEM - 2.2);
        out.push(solid(wheel.rotateY(-fortSide(k)).translate(c.x, FORT_WALKWAY + 0.38, c.z), IRON));
      }
      const barrel = new THREE.CylinderGeometry(0.14, 0.24, 2.6, 12).rotateX(Math.PI / 2 - 0.05);
      const c = fortPoint(k, along, FORT_APOTHEM - 1.3);
      out.push(solid(barrel.rotateY(-fortSide(k) + Math.PI).translate(c.x, FORT_WALKWAY + 0.85, c.z), IRON));
    }
  }
  // The gate: granite pilasters and an arched head over the opening, and its oak doors swung back against the passage.
  const g = FORT_GATE.width / 2;
  const k = FORT_GATE_SIDE;
  for (const s of [-1, 1]) out.push(solid(sideBox(k, 0.7, FORT_GATE.height + 0.4, 0.4, s * (g + 0.35), FORT_APOTHEM + 0.15, (FORT_GATE.height + 0.4) / 2), GRANITE));
  out.push(solid(sideBox(k, FORT_GATE.width + 1.4, 0.9, 0.4, 0, FORT_APOTHEM + 0.15, FORT_GATE.height + 0.85), GRANITE));
  // A blank tablet over the gate (where a fort carries its name and year).
  out.push(solid(sideBox(k, 3.4, 1.1, 0.12, 0, FORT_APOTHEM + 0.06, FORT_GATE.height + 2.1), GRANITE_DARK));
  for (const s of [-1, 1]) out.push(solid(sideBox(k, 0.12, FORT_GATE.height - 0.1, 1.9, s * (g - 0.08), FORT_APOTHEM - 1.1, (FORT_GATE.height - 0.1) / 2), TIMBER));
  // The passage's floor, the causeway's paving and the path on from it to the road's turning circle.
  const c = CAUSEWAY_WIDTH / 2;
  out.push(solid(sideBox(k, FORT_GATE.width, 0.04, FORT_WALL, 0, FORT_APOTHEM - FORT_WALL / 2, 0.02), PAVING));
  const pathEnd = FORT_ROAD_Z - (FORT_CENTRE.z) - 9;
  out.push(solid(sideBox(k, 2 * c, 0.04, pathEnd - FORT_APOTHEM, 0, (FORT_APOTHEM + pathEnd) / 2, 0.025), PAVING));
  // Granite kerbs along the causeway's edges over the water.
  for (const s of [-1, 1]) out.push(solid(sideBox(k, 0.35, 0.45, FORT_MOAT.outer - FORT_MOAT.inner + 0.6, s * (c - 0.175), (FORT_MOAT.inner + FORT_MOAT.outer) / 2, 0.225), GRANITE));
  // The moat's floor, dark under the water.
  const section = moatSection(FORT_MOAT);
  for (let s = 0; s < FORT_SIDES; s++) {
    const tan = Math.tan(Math.PI / FORT_SIDES);
    const [s0, s1] = [section[1]![0], section[2]![0]];
    const q = [fortPoint(s, -s0 * tan, s0), fortPoint(s, s0 * tan, s0), fortPoint(s, s1 * tan, s1), fortPoint(s, -s1 * tan, s1)];
    const y = FORT_MOAT.floor + 0.01;
    const pos = [q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!].flatMap((p) => [p.x, y, p.z]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    out.push(solid(geo, MUD));
  }
  // The flagstaff in the parade ground, and its flag.
  const C = FORT_CENTRE;
  out.push(solid(new THREE.CylinderGeometry(0.09, 0.16, 15, 10).translate(C.x, 7.5, C.z + 4), POLE));
  out.push(solid(new THREE.SphereGeometry(0.22, 10, 6).translate(C.x, 15.1, C.z + 4), GRANITE));
  out.push(solid(new THREE.BoxGeometry(3.2, 2, 0.04).translate(C.x + 1.7, 13.6, C.z + 4), FLAG));
  out.push(solid(new THREE.BoxGeometry(3.2, 0.36, 0.06).translate(C.x + 1.7, 13.6, C.z + 4), FLAG_STRIPE));
  return out.map((geo) => {
    const n = geo.index ? geo.toNonIndexed() : geo;
    if (!n.getAttribute('normal')) n.computeVertexNormals();
    // Vertex colour carries the trim: no UVs, so every part merges alike.
    if (n.getAttribute('uv')) n.deleteAttribute('uv');
    return n;
  });
}

/** The moat's water: the ring at its level, less the causeway. */
export function moatWater(): THREE.BufferGeometry {
  const tan = Math.tan(Math.PI / FORT_SIDES);
  const [s0, s1] = [FORT_MOAT.inner, FORT_MOAT.outer];
  const y = FORT_MOAT.surface;
  const pos: number[] = [];
  const quad = (q: { x: number; z: number }[]) => pos.push(...[q[0]!, q[2]!, q[1]!, q[0]!, q[3]!, q[2]!].flatMap((p) => [p.x, y, p.z]));
  const c = CAUSEWAY_WIDTH / 2;
  for (let k = 0; k < FORT_SIDES; k++) {
    if (k !== FORT_GATE_SIDE) quad([fortPoint(k, -s0 * tan, s0), fortPoint(k, s0 * tan, s0), fortPoint(k, s1 * tan, s1), fortPoint(k, -s1 * tan, s1)]);
    else {
      quad([fortPoint(k, -s0 * tan, s0), fortPoint(k, -c, s0), fortPoint(k, -c, s1), fortPoint(k, -s1 * tan, s1)]);
      quad([fortPoint(k, c, s0), fortPoint(k, s0 * tan, s0), fortPoint(k, s1 * tan, s1), fortPoint(k, c, s1)]);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Old red brick in running bond: each brick its own shade, the mortar's joints antialiased. */
function brickMaterial(): THREE.MeshStandardNodeMaterial {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0, side: THREE.DoubleSide });
  const p = uv().div(vec2(BRICK_W, BRICK_H));
  const row = floor(p.y);
  const shifted = vec2(p.x.add(row.mod(2).mul(0.5)), p.y);
  const cell = floor(shifted);
  const f = fract(shifted);
  // Metres to the nearest joint's middle, against how far a pixel spans: the joints soften into the brick far off.
  const toJoint = min(float(0.5).sub(abs(f.x.sub(0.5))).mul(BRICK_W), float(0.5).sub(abs(f.y.sub(0.5))).mul(BRICK_H));
  const w = max(fwidth(p.x).mul(BRICK_W), fwidth(p.y).mul(BRICK_H));
  const mortar = float(1).sub(smoothstep(float(JOINT).sub(w), float(JOINT).add(w), toJoint));
  const shade = hash(cell.x.add(cell.y.mul(131.7)));
  const brick = mix(vec3(0.42, 0.17, 0.11), vec3(0.58, 0.27, 0.17), shade);
  m.colorNode = mix(brick, vec3(0.62, 0.58, 0.52), mortar);
  m.name = 'fort-brick';
  return m;
}

export class FortView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` (plus the flagstaff's height). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance + 16;
    this.group.name = 'fort-boomer';
    const brick = brickMaterial();
    const trim = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05, side: THREE.DoubleSide });
    const water = new THREE.MeshStandardNodeMaterial({ color: 0x2b463f, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.9 });
    this.materials.push(brick, trim, water);
    const add = (parts: THREE.BufferGeometry[], material: THREE.Material, name: string, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, material);
      for (const p of parts) p.dispose();
      mesh.name = name;
      mesh.castShadow = cast && shadows;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    };
    add(fortBrick(), brick, 'fort-brick', true);
    add(fortTrim(), trim, 'fort-trim', true);
    add([moatWater()], water, 'fort-moat', false);
  }

  update(camera: THREE.Vector3): void {
    this.group.visible = Math.hypot(camera.x - FORT_CENTRE.x, camera.z - FORT_CENTRE.z) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
