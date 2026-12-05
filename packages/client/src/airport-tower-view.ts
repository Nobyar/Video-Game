import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRPORT_TOWER, airportTowerStatics } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The airport's control tower (shared world/airport-tower.ts has the plan and colliders): a concrete shaft on a base
 * building, an eight-sided glazed cab leaning out over a walkway ring, and a roof with a radar dome, a mast and its
 * red obstruction light. One mesh with vertex colours (one draw), hidden past the draw distance.
 */
const CONCRETE = 0xcfd0cb;
const CONCRETE_DARK = 0xa9aba6;
const GLASS = 0x1e3a44;
const FRAME = 0x2a2e31;
const WHITE = 0xf0f0ec;
const RED = 0xd23a2e;

const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);
const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => solid(new THREE.BoxGeometry(w, h, d).translate(x, y, z), color);

/** The tower's drawn parts (non-indexed, vertex-coloured), to merge into one mesh. */
export function towerParts(): THREE.BufferGeometry[] {
  const t = AIRPORT_TOWER;
  const out: THREE.BufferGeometry[] = [];
  const [base, shaft] = airportTowerStatics();
  // The base building: concrete, a dark window band round it, a parapet and a door on the south side.
  out.push(box(base!.hx * 2, base!.hy * 2, base!.hz * 2, base!.x, base!.y, base!.z, CONCRETE));
  out.push(box(base!.hx * 2 + 0.08, 1.3, base!.hz * 2 + 0.08, t.x, 2.6, t.z, GLASS));
  out.push(box(base!.hx * 2 + 0.3, 0.4, base!.hz * 2 + 0.3, t.x, t.baseTop + 0.2, t.z, CONCRETE_DARK));
  out.push(box(1.8, 2.3, 0.1, t.x - 6, 1.15, t.z + t.baseZ + 0.05, FRAME));
  // The shaft: board-marked concrete, a rib down each corner and a slit window up the south face.
  out.push(box(shaft!.hx * 2, shaft!.hy * 2, shaft!.hz * 2, shaft!.x, shaft!.y, shaft!.z, CONCRETE));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(box(0.9, shaft!.hy * 2, 0.9, t.x + sx * (t.shaft - 0.3), shaft!.y, t.z + sz * (t.shaft - 0.3), CONCRETE_DARK));
  out.push(box(1.0, shaft!.hy * 2 - 4, 0.08, t.x, shaft!.y, t.z + t.shaft + 0.04, GLASS));
  for (let y = t.baseTop + 5; y < t.shaftTop - 2; y += 5) out.push(box(t.shaft * 2 + 0.1, 0.25, t.shaft * 2 + 0.1, t.x, y, t.z, CONCRETE_DARK));
  // The cab: a walkway ring with a rail, eight leaning panes between frames, and a roof oversailing them.
  const ring = t.cab + 0.9;
  const eight = (r: number) => r / Math.cos(Math.PI / 8);
  out.push(solid(new THREE.CylinderGeometry(eight(ring), eight(t.shaft + 1), 1.2, 8).rotateY(Math.PI / 8).translate(t.x, t.shaftTop - 0.6, t.z), CONCRETE_DARK));
  out.push(solid(new THREE.TorusGeometry(eight(ring) - 0.1, 0.05, 6, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(t.x, t.shaftTop + 1.05, t.z), FRAME));
  const glassH = t.cabTop - 0.6 - (t.shaftTop + 0.9);
  out.push(solid(new THREE.CylinderGeometry(eight(t.cab), eight(t.cab - 1.1), 0.9, 8).rotateY(Math.PI / 8).translate(t.x, t.shaftTop + 0.45, t.z), WHITE));
  out.push(solid(new THREE.CylinderGeometry(eight(t.cab + 0.5), eight(t.cab - 1.1), glassH, 8, 1, true).rotateY(Math.PI / 8).translate(t.x, t.shaftTop + 0.9 + glassH / 2, t.z), GLASS));
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const lean = Math.atan2(1.6, glassH);
    const post = new THREE.BoxGeometry(0.22, Math.hypot(glassH, 1.6) + 0.1, 0.22).rotateZ(-lean).translate(eight(t.cab - 0.3), t.shaftTop + 0.9 + glassH / 2, 0).rotateY(-a).translate(t.x, 0, t.z);
    out.push(solid(post, WHITE));
  }
  out.push(solid(new THREE.CylinderGeometry(eight(t.cab + 0.9), eight(t.cab + 0.9), 0.6, 8).rotateY(Math.PI / 8).translate(t.x, t.cabTop - 0.3, t.z), WHITE));
  // On the roof: a radar dome, the mast in red and white bands, and its obstruction light.
  out.push(solid(new THREE.SphereGeometry(1.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(t.x - 2.6, t.cabTop, t.z - 1.5), WHITE));
  const mast = t.mastTop - t.cabTop;
  for (let i = 0; i < 4; i++) out.push(solid(new THREE.CylinderGeometry(0.12, 0.16, mast / 4, 8).translate(t.x + 2, t.cabTop + (i + 0.5) * (mast / 4), t.z + 1), i % 2 ? WHITE : RED));
  out.push(solid(new THREE.SphereGeometry(0.28, 8, 6).translate(t.x + 2, t.mastTop + 0.2, t.z + 1), RED));
  return out;
}

export class AirportTowerView {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide });
  private readonly reach: number;

  /** Hidden past `drawDistance` (plus its own height, as it stands over everything round it). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance + AIRPORT_TOWER.mastTop;
    this.group.name = 'airport-tower';
    const parts = towerParts();
    const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, this.material);
    for (const p of parts) p.dispose();
    mesh.name = 'control-tower';
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  update(camera: THREE.Vector3): void {
    this.group.visible = Math.hypot(camera.x - AIRPORT_TOWER.x, camera.z - AIRPORT_TOWER.z) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
    this.group.removeFromParent();
  }
}
