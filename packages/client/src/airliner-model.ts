import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRPORT_HANGARS, airlinerAxisAt, wingYAt, type AirlinerEngine, type AirlinerShape, type AirlinerType } from '@game/shared';
import { drawAirlineMark, LIVERIES } from './airline-marks';

/**
 * The airliners' models, built in code from each type's shared shape (shared airliner.ts AIRLINER_TYPES, the game's
 * own designs, not any maker's): the fuselage, fin and nacelles in the airline's colour, grey wings and tailplane, a
 * row of cabin windows each side, the flight deck's windscreen, the engines (under the wings, on the tail, or in it; a
 * turboprop's propellers, which aircraft-view spins), and tricycle gear. The airline's mark is painted on both sides
 * of the fin and its name along the cabin, from the hangars' own artwork (airline-marks.ts).
 *
 * In the frame aircraft-view.ts draws it in (metres, nose on -Z, wheels on y = 0), matching the collision hulls. One
 * mesh per material (six draws with the decals), at most about 6,000 triangles; aircraft-view cuts the gear legs out
 * by box like any other airframe's.
 */
export const AIRLINER_COLORS = { wing: 0xb9bdc1, glass: 0x18222b, metal: 0x8c9196, tyre: 0x1b1b1b } as const;
/**
 * Each airline's paint, in hangar order (AIRPORT_HANGARS): Shiett Airlines yellow, Deport Air teal, Divided Airlines
 * purple, Unamerican Airlines olive, as on their hangars.
 */
export const AIRLINE_PAINT: readonly number[] = [0xf6c81a, 0x1f6f86, 0x6b4a9c, 0x75803a];

/** The fuselage's radius at z: round down the cabin, the nose and the tail cone tapering from it. */
export function radiusAt(s: AirlinerShape, z: number): number {
  const R = s.radius;
  if (z <= s.cabinFrontZ) {
    const t = (z - s.noseZ) / (s.cabinFrontZ - s.noseZ);
    return Math.max(0.05, R * Math.sqrt(Math.max(0, 1 - (1 - t) ** 2.2)));
  }
  if (z >= s.cabinBackZ) {
    const t = (z - s.cabinBackZ) / (s.tailZ - s.cabinBackZ);
    return Math.max(0.2, R * (1 - 0.88 * t ** 1.35));
  }
  return R;
}

function fuselage(s: AirlinerShape): THREE.BufferGeometry {
  const zs: number[] = [];
  for (let k = 0; k <= 10; k++) zs.push(s.noseZ + ((s.cabinFrontZ - s.noseZ) * k) / 10);
  zs.push(s.cabinBackZ);
  for (let k = 1; k <= 8; k++) zs.push(s.cabinBackZ + ((s.tailZ - s.cabinBackZ) * k) / 8);
  const pts = zs.map((z, k) => new THREE.Vector2(k === 0 ? 0.03 : radiusAt(s, z), z));
  // Revolved about y, then laid along z (+y to +z), then each ring raised to the centreline there.
  const g = new THREE.LatheGeometry(pts, 24).rotateX(Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + airlinerAxisAt(s, pos.getZ(i)));
  g.computeVertexNormals();
  return g;
}

/** A flat lifting surface: its planform (x out, z back) extruded `thick` deep, lying at height y, tipped up by `dihedral` at x = `span`. */
function surface(planform: readonly (readonly [number, number])[], thick: number, y: number, dihedral: number, span: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(planform.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + thick, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (Math.abs(pos.getX(i)) / span) * dihedral);
  g.computeVertexNormals();
  return g;
}

/** The wings (with winglets, where it has them) and the tailplane, in grey. */
function wings(s: AirlinerShape): THREE.BufferGeometry[] {
  const W = s.wing;
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const root = side * W.root;
    const tip = side * W.span;
    const plan: [number, number][] = [[root, W.z0], [tip, W.z0 + W.sweep], [tip, W.z0 + W.sweep + W.tipChord], [root, W.z1]];
    out.push(surface(side > 0 ? plan : plan.reverse(), W.thickness, W.y, W.dihedral, W.span));
    if (W.winglets) {
      // A blended winglet standing up at the tip, raked back.
      const wl = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(W.tipChord, 0), new THREE.Vector2(W.tipChord + 0.6, 2.2), new THREE.Vector2(1.0, 2.2)]);
      const tipY = W.y + W.thickness + W.dihedral;
      out.push(new THREE.ExtrudeGeometry(wl, { depth: 0.12, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(tip + 0.06, tipY - 0.08, W.z0 + W.sweep));
    }
  }
  const T = s.tailplane;
  const z1 = T.z1;
  const plan: [number, number][] = [[-T.span, z1 - 0.7], [-0.3, z1 - T.chord], [0.3, z1 - T.chord], [T.span, z1 - 0.7], [T.span, z1 + 0.25 - 0.3], [-T.span, z1 + 0.25 - 0.3]];
  out.push(surface(plan, 0.22, T.y - 0.11, T.y > s.axisY + s.radius + 1 ? 0.1 : 0.35, T.span));
  return out;
}

/** The fin's foot on the tail cone (its height at z). */
const finFoot = (s: AirlinerShape, z: number): number => airlinerAxisAt(s, z) + radiusAt(s, z) * 0.6;

/** The fin, swept back, standing on the tail cone (or on the tail engine). */
function fin(s: AirlinerShape): THREE.BufferGeometry {
  const F = s.fin;
  const shape = new THREE.Shape([
    new THREE.Vector2(F.z0, finFoot(s, F.z0)),
    new THREE.Vector2(F.z1, finFoot(s, F.z1)),
    new THREE.Vector2(F.z1, F.top),
    new THREE.Vector2(F.z0 + F.sweep, F.top),
  ]);
  // In the XY plane (x standing for z); turned so x is z and the depth is across.
  return new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.2, 0, 0);
}

/** A propeller's hub and blades: its disc just ahead of the nacelle (aircraft-view spins this as a rotor). */
export const propHub = (e: AirlinerEngine): [number, number, number] => [e.x, e.y, e.z0 - 0.35];
const PROP_BLADES = 6;

interface Parts {
  paint: THREE.BufferGeometry[];
  wing: THREE.BufferGeometry[];
  metal: THREE.BufferGeometry[];
  tyre: THREE.BufferGeometry[];
}

function engines(s: AirlinerShape): Parts {
  const out: Parts = { paint: [], wing: [], metal: [], tyre: [] };
  for (const e of s.engines) {
    const len = e.z1 - e.z0;
    const mid = (e.z0 + e.z1) / 2;
    const side = Math.sign(e.x);
    // The nacelle, narrowing to the exhaust.
    out.paint.push(new THREE.CylinderGeometry(e.radius, e.radius * 0.78, len, 22).rotateX(Math.PI / 2).translate(e.x, e.y, mid));
    out.metal.push(new THREE.CylinderGeometry(0.08, e.radius * 0.55, 0.9, 14).rotateX(-Math.PI / 2).translate(e.x, e.y, e.z1 + 0.4));
    if (e.prop) {
      // A pointed spinner and the blades, inside the rotor's band.
      const [hx, hy, hz] = propHub(e);
      out.metal.push(new THREE.ConeGeometry(e.radius * 0.45, 0.5, 14).rotateX(-Math.PI / 2).translate(hx, hy, hz));
      for (let b = 0; b < PROP_BLADES; b++) {
        out.tyre.push(new THREE.BoxGeometry(0.22, e.prop - 0.2, 0.06).translate(0, (e.prop - 0.2) / 2 + 0.2, 0).rotateZ((b / PROP_BLADES) * Math.PI * 2 + 0.2).translate(hx, hy, hz));
      }
    } else {
      // The fan face.
      out.metal.push(new THREE.CylinderGeometry(e.radius * 0.88, e.radius * 0.88, 0.08, 22).rotateX(Math.PI / 2).translate(e.x, e.y, e.z0 - 0.01));
    }
    if (e.mount === 'wing') {
      // A pylon between the nacelle and the wing (up into its underside, or the nacelle hung from a high wing).
      const wingY = wingYAt(s, e.x);
      const [y0, y1] = [Math.min(e.y + e.radius - 0.3, wingY), Math.max(e.y + e.radius - 0.3, wingY) + 0.3];
      out.wing.push(new THREE.BoxGeometry(0.35, y1 - y0, len * 0.8).translate(e.x, (y0 + y1) / 2, mid + 0.6));
    } else if (e.mount === 'fuselage') {
      // A short stub out from the tail cone's side.
      const inner = radiusAt(s, mid) * 0.7;
      const outer = Math.abs(e.x) - e.radius * 0.6;
      out.wing.push(new THREE.BoxGeometry(outer - inner, 0.28, len * 0.6).translate(side * (inner + outer) / 2, e.y - 0.1, mid + 0.2));
    } else {
      // In the tail: an intake ring at its mouth on top of the fuselage, the fin rising from its cowling.
      out.metal.push(new THREE.TorusGeometry(e.radius * 0.85, 0.09, 8, 22).translate(e.x, e.y, e.z0 + 0.05));
    }
  }
  return out;
}

function glazing(s: AirlinerShape): THREE.BufferGeometry[] {
  const glass: THREE.BufferGeometry[] = [];
  const R = s.radius;
  // Cabin windows along both sides, from behind the forward door to the aft one.
  for (const side of [-1, 1]) {
    for (let z = s.cabinFrontZ + 1.3; z <= s.cabinBackZ - 0.3; z += 0.9) glass.push(new THREE.BoxGeometry(0.04, 0.36, 0.26).translate(side * (R - 0.005), s.axisY + 0.35, z));
    // The doors' outlines: forward and aft, each side.
    for (const z of [s.cabinFrontZ + 0.1, s.cabinBackZ + 0.9]) {
      const r = radiusAt(s, z + 0.4);
      glass.push(new THREE.BoxGeometry(0.035, 1.9, 0.05).translate(side * r, s.axisY - 0.1, z), new THREE.BoxGeometry(0.035, 1.9, 0.05).translate(side * r, s.axisY - 0.1, z + 0.85));
    }
  }
  // The flight deck's windscreen: two raked panes either side of the nose's centreline and a side window each side.
  const zw = s.deckZ - 0.85;
  const y = airlinerAxisAt(s, zw) + radiusAt(s, zw) * 0.55;
  for (const side of [-1, 1]) {
    glass.push(new THREE.BoxGeometry(0.95, 0.05, 0.7).rotateX(0.9).rotateY(side * 0.45).translate(side * 0.5, y, zw));
    glass.push(new THREE.BoxGeometry(0.04, 0.45, 0.8).translate(side * (radiusAt(s, s.deckZ) - 0.02), y - 0.1, s.deckZ + 0.05));
  }
  return glass;
}

function gear(s: AirlinerShape): { metal: THREE.BufferGeometry[]; tyre: THREE.BufferGeometry[]; paint: THREE.BufferGeometry[] } {
  const G = s.gear;
  const metal: THREE.BufferGeometry[] = [];
  const tyre: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];
  const leg = (x: number, z: number, top: number, wheels: readonly number[]) => {
    metal.push(new THREE.CylinderGeometry(0.11, 0.11, top - G.wheel, 10).translate(x, (top + G.wheel) / 2, z));
    for (const dx of wheels) tyre.push(new THREE.CylinderGeometry(G.wheel, G.wheel, 0.34, 18).rotateZ(Math.PI / 2).translate(x + dx, G.wheel, z));
  };
  leg(0, G.noseZ, G.noseBay, [-0.22, 0.22]);
  for (const side of [-1, 1]) leg(side * G.mainX, G.mainZ, G.mainBay, [side * 0.05 - 0.21, side * 0.05 + 0.21]);
  // A high-winged airliner's main legs fold into fairings on the fuselage's sides.
  if (s.wing.y > s.axisY) {
    for (const side of [-1, 1]) paint.push(new THREE.BoxGeometry(0.9, 0.9, 4.2).translate(side * (s.radius - 0.15), s.axisY - s.radius + 0.75, G.mainZ));
  }
  return { metal, tyre, paint };
}

/** The decal sheet's layout: the mark's square at the left, the airline's name across the rest. */
const DECAL = { width: 1024, height: 256 } as const;
const MARK_U = DECAL.height / DECAL.width;

/** The airline's mark (on a disc of its sign's ground colour) and its name, on a transparent sheet; null without a DOM. */
function decalSheet(hangar: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = DECAL.width;
  c.height = DECAL.height;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  const l = LIVERIES[hangar % LIVERIES.length]!;
  g.save();
  g.translate(DECAL.height / 2, DECAL.height / 2);
  g.fillStyle = l.ground;
  g.beginPath();
  g.arc(0, 0, DECAL.height * 0.48, 0, Math.PI * 2);
  g.fill();
  g.scale(2.2, 2.2);
  drawAirlineMark(g, hangar, l.ink, l.accent);
  g.restore();
  // The name in the sign's dark ground colour on a light paint (Shiett's yellow), in white on the darker ones.
  const paint = new THREE.Color(AIRLINE_PAINT[hangar % AIRLINE_PAINT.length]!);
  g.fillStyle = paint.r * 0.3 + paint.g * 0.59 + paint.b * 0.11 > 0.5 ? l.ground : '#f4f4f0';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const room = DECAL.width - DECAL.height - 40;
  let size = 150;
  const font = (px: number) => `900 ${px}px "Arial Black", Impact, Arial, sans-serif`;
  g.font = font(size);
  const text = AIRPORT_HANGARS[hangar]?.airline.toUpperCase() ?? '';
  const wide = g.measureText(text).width;
  if (wide > room) size = Math.floor((size * room) / wide);
  g.font = font(size);
  g.fillText(text, DECAL.height + 20 + room / 2, DECAL.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** A plane facing out of side `side` (x), w along z by h tall, centred at (x, y, z), showing u0..u1 of the decal sheet. */
function sidePlane(side: number, w: number, h: number, x: number, y: number, z: number, u0: number, u1: number, tilt = 0): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h).rotateZ(0).rotateY(side * (Math.PI / 2));
  const uv = g.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * (u1 - u0));
  if (tilt) g.rotateZ(side * tilt);
  return g.translate(x, y, z);
}

/** The decals: the airline's mark on both faces of the fin, its name along the top of the cabin each side. */
function decals(s: AirlinerShape): THREE.BufferGeometry[] {
  const F = s.fin;
  const out: THREE.BufferGeometry[] = [];
  // The mark centred on the fin, as big as its chord and height allow.
  const foot = finFoot(s, (F.z0 + F.z1) / 2);
  const chord = F.z1 - (F.z0 + F.sweep / 2);
  const size = Math.min((F.top - foot) * 0.6, chord * 0.75);
  const [my, mz] = [foot + (F.top - foot) * 0.48, F.z1 - chord / 2];
  // The name above the windows, on a strip laid tangent to the fuselage there.
  const dy = s.radius * 0.55;
  const tilt = Math.asin(dy / s.radius);
  const nx = Math.sqrt(s.radius ** 2 - dy ** 2) + 0.02;
  const nameW = Math.min(s.cabinBackZ - s.cabinFrontZ - 3, 12);
  const nz = (s.cabinFrontZ + s.cabinBackZ) / 2 - 1;
  for (const side of [-1, 1]) {
    out.push(sidePlane(side, size, size, side * 0.215, my, mz, 0, MARK_U));
    out.push(sidePlane(side, nameW, nameW * ((DECAL.height / (DECAL.width - DECAL.height)) * 0.9), side * nx, s.axisY + dy, nz, MARK_U, 1, tilt));
  }
  return out;
}

/** The whole airliner of type `t`, one mesh per material. Its geometries, materials and texture are its own: dispose them with it. */
export function buildAirliner(t: AirlinerType): THREE.Group {
  const s = t.shape;
  const group = new THREE.Group();
  group.name = `airliner-${t.model}`;
  const eng = engines(s);
  const gr = gear(s);
  const C = AIRLINER_COLORS;
  const paint = AIRLINE_PAINT[t.hangar % AIRLINE_PAINT.length]!;
  const sets: [string, THREE.BufferGeometry[], THREE.Material][] = [
    ['paint', [fuselage(s), fin(s), ...eng.paint, ...gr.paint], new THREE.MeshStandardNodeMaterial({ color: paint, roughness: 0.35, metalness: 0.1 })],
    ['wing', [...wings(s), ...eng.wing], new THREE.MeshStandardNodeMaterial({ color: C.wing, roughness: 0.45, metalness: 0.35 })],
    ['glass', glazing(s), new THREE.MeshStandardNodeMaterial({ color: C.glass, roughness: 0.08, metalness: 0.5 })],
    ['metal', [...eng.metal, ...gr.metal], new THREE.MeshStandardNodeMaterial({ color: C.metal, roughness: 0.35, metalness: 0.8 })],
    ['tyre', [...gr.tyre, ...eng.tyre], new THREE.MeshStandardNodeMaterial({ color: C.tyre, roughness: 0.9, metalness: 0 })],
  ];
  const sheet = decalSheet(t.hangar);
  if (sheet) sets.push(['decal', decals(s), new THREE.MeshStandardNodeMaterial({ map: sheet, alphaTest: 0.5, roughness: 0.4, metalness: 0.05 })]);
  for (const [name, parts, material] of sets) {
    // Every part as plain position, normal and uv, so they merge.
    const flat = parts.map((p) => {
      const g = p.index ? p.toNonIndexed() : p;
      if (g !== p) p.dispose();
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      return g;
    });
    const merged = mergeGeometries(flat, false)!;
    for (const g of flat) g.dispose();
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `airliner-${name}`;
    material.name = `airliner-${name}`;
    mesh.castShadow = name !== 'decal';
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
