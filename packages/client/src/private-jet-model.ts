import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PRIVATE_JET_SHAPE as S } from '@game/shared';

/**
 * The private jet's model, built in code (no free business-jet model we could fetch and credit): a white fuselage with
 * a navy cheatline and a row of cabin windows, a dark wraparound windscreen, low swept wings with winglets, two engines
 * on the tail, a T-tail, and tricycle gear. In the frame aircraft-view.ts draws it in (metres, nose on -Z, wheels on
 * y = 0), from shared PRIVATE_JET_SHAPE, so it matches the collision hulls. One mesh per material (five draws), about
 * 3,000 triangles; aircraft-view cuts the gear legs out of it by box like any other airframe's.
 */
export const PRIVATE_JET_COLORS = { paint: 0xf3f3f0, stripe: 0x1f2d4d, glass: 0x1a2630, metal: 0x8c9196, tyre: 0x1b1b1b } as const;

/**
 * The jet centre's paint schemes: gloss black with gold, red with white, and white with red. Each jet wears one
 * by its id, so every client paints the same jet the same way with nothing on the wire.
 */
export const PRIVATE_JET_LIVERIES: readonly { name: string; paint: number; stripe: number }[] = [
  { name: 'black', paint: 0x111214, stripe: 0xb8963a },
  { name: 'red', paint: 0xa3121c, stripe: 0xf3f3f0 },
  { name: 'white', paint: 0xf3f3f0, stripe: 0xa3121c },
];

/** The livery a jet wears, by its vehicle id. */
export const privateJetLivery = (id: number): (typeof PRIVATE_JET_LIVERIES)[number] => PRIVATE_JET_LIVERIES[((id % PRIVATE_JET_LIVERIES.length) + PRIVATE_JET_LIVERIES.length) % PRIVATE_JET_LIVERIES.length]!;

/** Along the fuselage (z): its radius, nose tip to tail tip. */
const PROFILE: readonly (readonly [z: number, r: number])[] = [
  [S.noseZ, 0.02], [-7.8, 0.28], [-7.4, 0.52], [-6.8, 0.73], [-6.0, 0.88], [S.cabinFrontZ + 0.4, S.radius],
  [S.cabinBackZ, S.radius], [5.6, 0.8], [6.6, 0.56], [7.5, 0.3], [S.tailZ, 0.08],
];

/** The fuselage's centreline height at z: the nose droops a little, the tail cone sweeps up to the fin. */
export function axisAt(z: number): number {
  if (z < -5.2) return S.axisY - 0.28 * ((-5.2 - z) / (-5.2 - S.noseZ)) ** 1.5;
  if (z > S.cabinBackZ) return S.axisY + 0.55 * ((z - S.cabinBackZ) / (S.tailZ - S.cabinBackZ)) ** 1.3;
  return S.axisY;
}

function fuselage(): THREE.BufferGeometry {
  const pts = PROFILE.map(([z, r]) => new THREE.Vector2(r, z));
  // Revolved about y, then laid along z (+y to +z), then each ring raised to the centreline there.
  const g = new THREE.LatheGeometry(pts, 20).rotateX(Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + axisAt(pos.getZ(i)));
  g.computeVertexNormals();
  return g;
}

/** A flat lifting surface: its planform (x out, z back) extruded `thick` deep, lying at height y, tipped up by `dihedral` at x = `span`. */
function surface(planform: readonly (readonly [number, number])[], thick: number, y: number, dihedral: number, span: number): THREE.BufferGeometry {
  const shape = new THREE.Shape(planform.map(([x, z]) => new THREE.Vector2(x, z)));
  // In the XY plane (y standing for z), turned flat: (x, y, z) to (x, -z, y), so the shape's y is z and the depth is down.
  const g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + thick, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + (Math.abs(pos.getX(i)) / span) * dihedral);
  g.computeVertexNormals();
  return g;
}

function wings(): THREE.BufferGeometry[] {
  const W = S.wing;
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const root = side * S.radius * 0.85;
    const tip = side * W.span;
    const plan: [number, number][] = [[root, W.z0], [tip, W.z0 + W.sweep], [tip, W.z0 + W.sweep + W.tipChord], [root, W.z1]];
    out.push(surface(side > 0 ? plan : plan.reverse(), W.thickness, W.y, W.dihedral, W.span));
    // A winglet standing up at the tip, raked back.
    const wl = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(W.tipChord, 0), new THREE.Vector2(W.tipChord + 0.35, 1.0), new THREE.Vector2(0.75, 1.0)]);
    const tipY = W.y + W.thickness + W.dihedral;
    out.push(new THREE.ExtrudeGeometry(wl, { depth: 0.08, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(tip + 0.04, tipY - 0.05, W.z0 + W.sweep));
  }
  return out;
}

function tail(): THREE.BufferGeometry[] {
  const F = S.fin;
  const foot = axisAt(F.z0) + 0.4;
  const fin = new THREE.Shape([new THREE.Vector2(F.z0, foot), new THREE.Vector2(F.z1, axisAt(F.z1) + 0.3), new THREE.Vector2(F.z1, F.top), new THREE.Vector2(F.z0 + F.sweep, F.top)]);
  // In the XY plane (x standing for z); turned so x is z and the depth is across.
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.22, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.11, 0, 0);
  const T = S.tailplane;
  const z1 = F.z1;
  const plan: [number, number][] = [[-T.span, z1 - 0.55], [-0.1, z1 - T.chord], [0.1, z1 - T.chord], [T.span, z1 - 0.55], [T.span, z1], [-T.span, z1]];
  return [finGeo, surface(plan, 0.14, F.top - 0.14, 0, T.span)];
}

function engines(): { paint: THREE.BufferGeometry[]; metal: THREE.BufferGeometry[] } {
  const E = S.engine;
  const len = E.z1 - E.z0;
  const paint: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * E.x;
    const mid = (E.z0 + E.z1) / 2;
    paint.push(new THREE.CylinderGeometry(E.radius, E.radius * 0.82, len, 18).rotateX(Math.PI / 2).translate(x, E.y, mid));
    // The intake's lip and the dark fan face behind it, and the exhaust cone.
    metal.push(new THREE.CylinderGeometry(E.radius * 0.86, E.radius * 0.86, 0.06, 18).rotateX(Math.PI / 2).translate(x, E.y, E.z0 - 0.01));
    metal.push(new THREE.CylinderGeometry(0.05, E.radius * 0.6, 0.5, 12).rotateX(-Math.PI / 2).translate(x, E.y, E.z1 + 0.2));
    // The pylon from the fuselage's side.
    paint.push(new THREE.BoxGeometry(Math.abs(x) - S.radius * 0.6, 0.18, len * 0.55).translate(side * (S.radius * 0.6 + (Math.abs(x) - S.radius * 0.6) / 2), E.y - 0.05, mid + 0.2));
  }
  return { paint, metal };
}

function trim(): { stripe: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] } {
  const stripe: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const zA = -6.3;
  const zB = S.cabinBackZ + 0.6;
  for (const side of [-1, 1]) {
    // The cheatline along the widest part of the fuselage, just proud of it.
    stripe.push(new THREE.BoxGeometry(0.03, 0.16, zB - zA).translate(side * (S.radius + 0.005), S.axisY - 0.12, (zA + zB) / 2));
    // Cabin windows above it, and the cabin door's outline on the left.
    for (let z = -3.6; z <= 1.6; z += 0.86) glass.push(new THREE.BoxGeometry(0.03, 0.3, 0.42).translate(side * (S.radius - 0.005), S.axisY + 0.22, z));
  }
  stripe.push(new THREE.BoxGeometry(0.035, 1.5, 0.05).translate(-S.radius, S.axisY - 0.05, -4.55), new THREE.BoxGeometry(0.035, 1.5, 0.05).translate(-S.radius, S.axisY - 0.05, -3.85));
  // The windscreen: two raked panes meeting on the nose's centreline, and a side window each side.
  const y = axisAt(-6.2) + 0.42;
  for (const side of [-1, 1]) {
    glass.push(new THREE.BoxGeometry(0.62, 0.04, 0.62).rotateX(0.95).rotateY(side * 0.5).translate(side * 0.3, y, -6.35));
    glass.push(new THREE.BoxGeometry(0.03, 0.28, 0.55).translate(side * (S.radius * 0.93), y - 0.05, -5.55));
  }
  return { stripe, glass };
}

function gear(): { metal: THREE.BufferGeometry[]; tyre: THREE.BufferGeometry[] } {
  const G = S.gear;
  const metal: THREE.BufferGeometry[] = [];
  const tyre: THREE.BufferGeometry[] = [];
  const leg = (x: number, z: number, top: number, wheels: readonly number[]) => {
    metal.push(new THREE.CylinderGeometry(0.06, 0.06, top - G.wheel, 8).translate(x, (top + G.wheel) / 2, z));
    for (const dx of wheels) tyre.push(new THREE.CylinderGeometry(G.wheel, G.wheel, 0.18, 14).rotateZ(Math.PI / 2).translate(x + dx, G.wheel, z));
  };
  leg(0, G.noseZ, NOSE_BAY, [-0.11, 0.11]);
  for (const side of [-1, 1]) leg(side * G.mainX, G.mainZ, MAIN_BAY, [side * 0.12]);
  return { metal, tyre };
}

/** The gear legs' tops: under the nose and under the wings. */
export const NOSE_BAY = 0.78;
export const MAIN_BAY = 1.12;

/** The whole jet, one mesh per material. Its geometries and materials are its own: dispose them with it. */
export function buildPrivateJet(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'private-jet';
  const eng = engines();
  const tr = trim();
  const gr = gear();
  const C = PRIVATE_JET_COLORS;
  const sets: [string, THREE.BufferGeometry[], THREE.Material][] = [
    ['paint', [fuselage(), ...wings(), ...tail(), ...eng.paint], new THREE.MeshStandardNodeMaterial({ color: C.paint, roughness: 0.32, metalness: 0.1 })],
    ['stripe', tr.stripe, new THREE.MeshStandardNodeMaterial({ color: C.stripe, roughness: 0.4, metalness: 0.1 })],
    ['glass', tr.glass, new THREE.MeshStandardNodeMaterial({ color: C.glass, roughness: 0.08, metalness: 0.5 })],
    ['metal', [...eng.metal, ...gr.metal], new THREE.MeshStandardNodeMaterial({ color: C.metal, roughness: 0.35, metalness: 0.8 })],
    ['tyre', gr.tyre, new THREE.MeshStandardNodeMaterial({ color: C.tyre, roughness: 0.9, metalness: 0 })],
  ];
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
    mesh.name = `private-jet-${name}`;
    material.name = `private-jet-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
