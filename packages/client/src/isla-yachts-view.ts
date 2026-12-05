import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_YACHTS, ISLA_YACHTS_BOUNDS, WATER_LEVEL, yachtCabinAt, type IslaYacht } from '@game/shared';
import { paint } from './rental-shack-view';
import { solid } from './isla-restaurants-view';

/**
 * Puerto Isla's moored yachts (shared world/isla-yachts.ts), built in code: a white hull drawn from a plan with a
 * pointed bow, flaring from a narrow keel to the deck, with a navy boot stripe at the water line; a teak deck, a
 * stainless rail round the foredeck, a cabin with a raked windscreen and a band of dark glass, and on some a flybridge
 * with its rail and a canvas bimini.
 *
 * Each yacht is built in its own frame (bow +x, starboard +z, the water line at y 0) and turned and set on the water.
 * Three draws for all of them: the hulls and fittings (vertex-coloured), the glass, the canvas. Hidden past the draw
 * distance.
 */

const WHITE = 0xf4f4f1;
const TEAK = 0xa8774a;
const STEEL = 0xd5d8dc;
const STRIPES = [0x1f3550, 0x2c6e8f, 0x6b1f2a, 0x1f3550] as const;
const CANVAS = [0x2b3f57, 0xe8e2d4, 0x2b3f57, 0x7a7f84] as const;

/** The hull's plan: stern square, sides parallel, the last 30% curving in to the bow. */
function hullShape(length: number, beam: number, inset = 0): THREE.Shape {
  const L = length / 2 - inset;
  const B = beam / 2 - inset;
  const bow = length * 0.3;
  const s = new THREE.Shape();
  s.moveTo(-L, -B * 0.92);
  s.lineTo(L - bow, -B);
  s.quadraticCurveTo(L - bow * 0.2, -B * 0.85, L, 0);
  s.quadraticCurveTo(L - bow * 0.2, B * 0.85, L - bow, B);
  s.lineTo(-L, B * 0.92);
  s.closePath();
  return s;
}

/** A solid of the plan from y0 to y1, its bottom drawn in toward the keel by `keel` (1 none, 0 to a line). */
function hullSolid(length: number, beam: number, y0: number, y1: number, keel: number, inset = 0): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(hullShape(length, beam, inset), { depth: y1 - y0, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2).translate(0, y0, 0);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    if (pos.getY(i) < y0 + 1e-4) {
      pos.setZ(i, pos.getZ(i) * keel);
      pos.setX(i, pos.getX(i) * (0.94 + 0.06 * keel));
    }
  }
  const out = g.index ? g.toNonIndexed() : g;
  if (out !== g) g.dispose();
  out.clearGroups();
  out.computeVertexNormals();
  return out;
}

export function yachtParts(y: IslaYacht): { body: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; canvas: THREE.BufferGeometry[] } {
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const canvas: THREE.BufferGeometry[] = [];
  const F = y.freeboard;
  // Hull: from the keel to the deck, and a stripe at the water line standing just proud of it.
  body.push(paint(hullSolid(y.length, y.beam, -y.draft, F, 0.3), WHITE));
  body.push(paint(hullSolid(y.length * 1.004, y.beam * 1.02, -0.05, 0.3, 1), STRIPES[y.colour % STRIPES.length]!));
  // Teak deck inside the gunwale.
  body.push(paint(hullSolid(y.length, y.beam, F, F + 0.04, 1, 0.25), TEAK));
  // The cabin: a white box, its forward top edge raked back, glass round it, its roof a little wider.
  const at = yachtCabinAt(y);
  const cw = y.beam * 0.68;
  const cab = new THREE.BoxGeometry(y.cabin, y.cabinHeight, cw, 1, 1, 1);
  const cp = cab.getAttribute('position');
  for (let i = 0; i < cp.count; i++) if (cp.getX(i) > 0 && cp.getY(i) > 0) cp.setX(i, cp.getX(i) - 1.1);
  body.push(paint(cab.translate(at, F + y.cabinHeight / 2, 0).toNonIndexed(), WHITE));
  body.push(solid(y.cabin - 0.6, 0.08, cw + 0.25, at - 0.4, F + y.cabinHeight + 0.04, 0, WHITE));
  const band = new THREE.BoxGeometry(y.cabin - 0.8, 0.55, cw + 0.04);
  const bp = band.getAttribute('position');
  for (let i = 0; i < bp.count; i++) if (bp.getX(i) > 0 && bp.getY(i) > 0) bp.setX(i, bp.getX(i) - 0.35);
  glass.push(band.translate(at - 0.35, F + y.cabinHeight - 0.55, 0).toNonIndexed());
  // A rail on stanchions round the foredeck and down the side decks.
  const railY = F + 0.75;
  const half = y.beam / 2 - 0.3;
  const from = -y.length / 2 + 1;
  const to = y.length / 2 - 1.6;
  for (const side of [-1, 1]) {
    body.push(solid(to - from, 0.035, 0.035, (from + to) / 2, railY, side * half, STEEL));
    for (let x = from; x <= to + 1e-6; x += 1.5) body.push(solid(0.03, 0.75, 0.03, x, F + 0.375, side * half, STEEL));
  }
  body.push(solid(0.035, 0.035, 2 * half * 0.4, to + 0.9, railY, 0, STEEL));
  // A flybridge over the cabin's after half: a deck, a rail, a helm console and a bimini over it.
  if (y.flybridge) {
    const top = F + y.cabinHeight + 0.08;
    const fx = at - y.cabin * 0.2;
    const fl = y.cabin * 0.6;
    body.push(solid(fl, 0.06, cw, fx, top + 0.03, 0, WHITE));
    body.push(solid(0.5, 0.9, 0.9, fx + fl / 2 - 0.4, top + 0.45, 0, WHITE));
    for (const side of [-1, 1]) body.push(solid(fl, 0.035, 0.035, fx, top + 0.85, side * (cw / 2 - 0.05), STEEL));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.push(solid(0.035, 1.9, 0.035, fx + sx * (fl / 2 - 0.2), top + 0.95, sz * (cw / 2 - 0.1), STEEL));
    canvas.push(paint(new THREE.BoxGeometry(fl - 0.2, 0.06, cw).translate(fx, top + 1.9, 0).toNonIndexed(), CANVAS[y.colour % CANVAS.length]!));
  }
  const place = (g: THREE.BufferGeometry) => g.rotateY(y.yaw).translate(y.x, WATER_LEVEL, y.z);
  body.forEach(place);
  glass.forEach(place);
  canvas.forEach(place);
  return { body, glass, canvas };
}

export class IslaYachtsView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-yachts';
    const parts = ISLA_YACHTS.map(yachtParts);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      if (!list.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-yacht-hulls', parts.flatMap((p) => p.body), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.05 }), shadows);
    add('isla-yacht-glass', parts.flatMap((p) => p.glass), new THREE.MeshStandardNodeMaterial({ color: 0x1b2630, roughness: 0.05, metalness: 0.6 }), false);
    add('isla-yacht-canvas', parts.flatMap((p) => p.canvas), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 }), shadows);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_YACHTS_BOUNDS;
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
