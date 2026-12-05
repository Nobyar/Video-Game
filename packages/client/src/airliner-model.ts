import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRLINER_SHAPE as S } from '@game/shared';

/**
 * The airliner's model, built in code (a generic narrow-body twinjet the size of a 737-700, not any maker's or
 * airline's): its fuselage, fin and engine nacelles in one colour (AIRLINER_LIVERIES, by hangar) with no name or marks, grey wings and tailplane, a row of
 * cabin windows each side, the flight deck's windscreen, two engines under the wings, and tricycle gear. In the frame
 * aircraft-view.ts draws it in (metres, nose on -Z, wheels on y = 0), from shared AIRLINER_SHAPE, so it matches the
 * collision hulls. One mesh per material (five draws), about 5,000 triangles; aircraft-view cuts the gear legs out of
 * it by box like any other airframe's.
 */
export const AIRLINER_COLORS = { paint: 0xf6c81a, wing: 0xb9bdc1, glass: 0x18222b, metal: 0x8c9196, tyre: 0x1b1b1b } as const;
/**
 * The fuselage, fin and nacelles in each airline's colour, by hangar (AIRPORT_HANGARS order): Shiett Airlines yellow,
 * Deport Air teal, Divided Airlines purple, Unamerican Airlines olive, as on their hangars.
 */
export const AIRLINER_LIVERIES: readonly number[] = [AIRLINER_COLORS.paint, 0x1f6f86, 0x6b4a9c, 0x75803a];

/** Along the fuselage (z): its radius, nose tip to tail tip. */
const PROFILE: readonly (readonly [z: number, r: number])[] = [
  [S.noseZ, 0.05], [-16.5, 0.55], [-16.0, 0.95], [-15.2, 1.3], [-14.2, 1.58], [-13.0, 1.78], [S.cabinFrontZ, S.radius],
  [S.cabinBackZ, S.radius], [10.5, 1.65], [12.5, 1.25], [14.5, 0.8], [16.0, 0.45], [S.tailZ, 0.2],
];

/** The fuselage's centreline height at z: the nose droops a little, the tail cone sweeps up to the fin. */
export function axisAt(z: number): number {
  if (z < -13) return S.axisY - 0.45 * ((-13 - z) / (-13 - S.noseZ)) ** 1.5;
  if (z > S.cabinBackZ) return S.axisY + 1.0 * ((z - S.cabinBackZ) / (S.tailZ - S.cabinBackZ)) ** 1.3;
  return S.axisY;
}

function fuselage(): THREE.BufferGeometry {
  const pts = PROFILE.map(([z, r]) => new THREE.Vector2(r, z));
  // Revolved about y, then laid along z (+y to +z), then each ring raised to the centreline there.
  const g = new THREE.LatheGeometry(pts, 24).rotateX(Math.PI / 2);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) pos.setY(i, pos.getY(i) + axisAt(pos.getZ(i)));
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

/** The wings (with their winglets) and the tailplane, in grey. */
function wings(): THREE.BufferGeometry[] {
  const W = S.wing;
  const out: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const root = side * S.radius * 0.8;
    const tip = side * W.span;
    const plan: [number, number][] = [[root, W.z0], [tip, W.z0 + W.sweep], [tip, W.z0 + W.sweep + W.tipChord], [root, W.z1]];
    out.push(surface(side > 0 ? plan : plan.reverse(), W.thickness, W.y, W.dihedral, W.span));
    // A blended winglet standing up at the tip, raked back.
    const wl = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(W.tipChord, 0), new THREE.Vector2(W.tipChord + 0.6, 2.2), new THREE.Vector2(1.0, 2.2)]);
    const tipY = W.y + W.thickness + W.dihedral;
    out.push(new THREE.ExtrudeGeometry(wl, { depth: 0.12, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(tip + 0.06, tipY - 0.08, W.z0 + W.sweep));
  }
  const T = S.tailplane;
  const z1 = S.tailZ - 0.6;
  const plan: [number, number][] = [[-T.span, z1 - 1.3], [-0.3, z1 - T.chord - 1.2], [0.3, z1 - T.chord - 1.2], [T.span, z1 - 1.3], [T.span, z1 - 0.3], [-T.span, z1 - 0.3]];
  out.push(surface(plan, 0.22, T.y - 0.11, 0.35, T.span));
  return out;
}

/** The fin, swept back, standing on the tail cone. */
function fin(): THREE.BufferGeometry {
  const F = S.fin;
  const foot = axisAt(F.z0) + 1.2;
  const shape = new THREE.Shape([new THREE.Vector2(F.z0, foot), new THREE.Vector2(F.z1, axisAt(F.z1) + 0.6), new THREE.Vector2(F.z1, F.top), new THREE.Vector2(F.z0 + F.sweep, F.top)]);
  // In the XY plane (x standing for z); turned so x is z and the depth is across.
  return new THREE.ExtrudeGeometry(shape, { depth: 0.4, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(0.2, 0, 0);
}

function engines(): { paint: THREE.BufferGeometry[]; wing: THREE.BufferGeometry[]; metal: THREE.BufferGeometry[] } {
  const E = S.engine;
  const len = E.z1 - E.z0;
  const paint: THREE.BufferGeometry[] = [];
  const wing: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const x = side * E.x;
    const mid = (E.z0 + E.z1) / 2;
    // The nacelle (its flattened bottom, as a 737's, is left round here), the fan face and the exhaust cone.
    paint.push(new THREE.CylinderGeometry(E.radius, E.radius * 0.78, len, 22).rotateX(Math.PI / 2).translate(x, E.y, mid));
    metal.push(new THREE.CylinderGeometry(E.radius * 0.88, E.radius * 0.88, 0.08, 22).rotateX(Math.PI / 2).translate(x, E.y, E.z0 - 0.01));
    metal.push(new THREE.CylinderGeometry(0.08, E.radius * 0.55, 0.9, 14).rotateX(-Math.PI / 2).translate(x, E.y, E.z1 + 0.4));
    // The pylon up into the wing's underside.
    const wingY = S.wing.y + (Math.abs(x) / S.wing.span) * S.wing.dihedral;
    wing.push(new THREE.BoxGeometry(0.35, wingY - E.y - E.radius + 0.6, len * 0.8).translate(x, (E.y + E.radius - 0.3 + wingY) / 2 + 0.15, mid + 0.6));
  }
  return { paint, wing, metal };
}

function glazing(): THREE.BufferGeometry[] {
  const glass: THREE.BufferGeometry[] = [];
  // Cabin windows along both sides, above the wing, from behind the forward door to the aft one.
  for (const side of [-1, 1]) {
    for (let z = -10.2; z <= 8.2; z += 0.9) glass.push(new THREE.BoxGeometry(0.04, 0.36, 0.26).translate(side * (S.radius - 0.005), S.axisY + 0.35, z));
    // The doors' outlines: forward and aft, each side.
    for (const z of [-11.4, 9.4]) glass.push(new THREE.BoxGeometry(0.035, 1.9, 0.05).translate(side * S.radius, S.axisY - 0.1, z), new THREE.BoxGeometry(0.035, 1.9, 0.05).translate(side * S.radius, S.axisY - 0.1, z + 0.85));
  }
  // The flight deck's windscreen: two raked panes either side of the nose's centreline and a side window each side.
  const y = axisAt(-14.6) + 0.95;
  for (const side of [-1, 1]) {
    glass.push(new THREE.BoxGeometry(0.95, 0.05, 0.7).rotateX(0.9).rotateY(side * 0.45).translate(side * 0.5, y, -14.75));
    glass.push(new THREE.BoxGeometry(0.04, 0.45, 0.8).translate(side * 1.62, y - 0.1, -13.85));
  }
  return glass;
}

function gear(): { metal: THREE.BufferGeometry[]; tyre: THREE.BufferGeometry[] } {
  const G = S.gear;
  const metal: THREE.BufferGeometry[] = [];
  const tyre: THREE.BufferGeometry[] = [];
  const leg = (x: number, z: number, top: number, wheels: readonly number[]) => {
    metal.push(new THREE.CylinderGeometry(0.11, 0.11, top - G.wheel, 10).translate(x, (top + G.wheel) / 2, z));
    for (const dx of wheels) tyre.push(new THREE.CylinderGeometry(G.wheel, G.wheel, 0.34, 18).rotateZ(Math.PI / 2).translate(x + dx, G.wheel, z));
  };
  leg(0, G.noseZ, NOSE_BAY, [-0.22, 0.22]);
  for (const side of [-1, 1]) leg(side * G.mainX, G.mainZ, MAIN_BAY, [side * 0.05 - 0.21, side * 0.05 + 0.21]);
  return { metal, tyre };
}

/** The gear legs' tops: up into the nose and into the wing roots. */
export const NOSE_BAY = 1.2;
export const MAIN_BAY = 1.85;

/** The whole airliner, one mesh per material. Its geometries and materials are its own: dispose them with it. */
export function buildAirliner(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'airliner';
  const eng = engines();
  const gr = gear();
  const C = AIRLINER_COLORS;
  const sets: [string, THREE.BufferGeometry[], THREE.Material][] = [
    ['paint', [fuselage(), fin(), ...eng.paint], new THREE.MeshStandardNodeMaterial({ color: C.paint, roughness: 0.35, metalness: 0.1 })],
    ['wing', [...wings(), ...eng.wing], new THREE.MeshStandardNodeMaterial({ color: C.wing, roughness: 0.45, metalness: 0.35 })],
    ['glass', glazing(), new THREE.MeshStandardNodeMaterial({ color: C.glass, roughness: 0.08, metalness: 0.5 })],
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
    mesh.name = `airliner-${name}`;
    material.name = `airliner-${name}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
