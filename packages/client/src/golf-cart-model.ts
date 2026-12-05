import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GOLF_CART } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The golf cart, built in code (no download): a white body on four small wheels, a tan bench seat for two, a dash
 * and steering wheel, a white canopy on four posts and a bag rack behind. Body frame as the other vehicles': ground at
 * the wheels' feet (y 0), nose -Z, left -X. The wheels are groups named as the split models' hubs (Wh_FL ...), so
 * ArmorView turns and rolls them the same way.
 */
export const CART_TYRE = 0.23;
/** The axles along the body (front first) and the wheels' track, m. */
export const CART_AXLES: readonly [number, number] = [-0.82, 0.82];
export const CART_TRACK = 0.52;

const WHITE = 0xf1efe8;
const TRIM = 0x9ea3a6;
const SEAT = 0xc9a77a;
const DARK = 0x222426;
const CANOPY = 0xf4f2ec;

const box = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);
const merge = (parts: THREE.BufferGeometry[]): THREE.BufferGeometry => {
  for (const p of parts) p.deleteAttribute('uv');
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
};

/** The cart's fixed parts (all but the wheels), vertex-coloured. */
export function cartBody(): THREE.BufferGeometry {
  const hl = GOLF_CART.halfLength;
  const hw = GOLF_CART.halfWidth;
  const p: THREE.BufferGeometry[] = [];
  // Chassis floor and sills, the front cowl over the front wheels, and the rear body over the back ones.
  p.push(box(hw * 2 - 0.1, 0.12, hl * 2 - 0.3, 0, 0.3, 0.05, TRIM));
  p.push(box(hw * 2, 0.55, 0.62, 0, 0.55, -hl + 0.31, WHITE));
  p.push(paint(new THREE.CylinderGeometry(hw, hw, 0.3, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.4, 1).translate(0, 0.82, -hl + 0.45).toNonIndexed(), WHITE));
  p.push(box(hw * 2, 0.45, 0.85, 0, 0.55, hl - 0.43, WHITE));
  // Bumpers, front and back.
  p.push(box(hw * 2 + 0.04, 0.1, 0.08, 0, 0.32, -hl + 0.02, DARK));
  p.push(box(hw * 2 + 0.04, 0.1, 0.08, 0, 0.32, hl - 0.02, DARK));
  // The dash panel and the steering column with its wheel (a ring tipped back toward the driver).
  p.push(box(hw * 2 - 0.08, 0.32, 0.1, 0, 0.98, -0.58, TRIM));
  p.push(paint(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6).rotateX(0.55).translate(-0.3, 0.86, -0.5).toNonIndexed(), DARK));
  p.push(paint(new THREE.TorusGeometry(0.16, 0.018, 6, 18).rotateX(-0.55).translate(-0.3, 1.05, -0.37).toNonIndexed(), DARK));
  // The bench: a cushion and a back, both upholstered tan, on a white seat box.
  p.push(box(hw * 2 - 0.1, 0.35, 0.55, 0, 0.5, 0.26, WHITE));
  p.push(box(hw * 2 - 0.12, 0.1, 0.52, 0, 0.72, 0.24, SEAT));
  p.push(box(hw * 2 - 0.12, 0.42, 0.09, 0, 0.98, 0.52, SEAT));
  // The canopy: four posts and a roof with a lip.
  for (const sx of [-1, 1]) {
    p.push(box(0.05, 1.12, 0.05, sx * (hw - 0.06), 1.3, -0.52, TRIM));
    p.push(box(0.05, 1.3, 0.05, sx * (hw - 0.06), 1.2, 0.62, TRIM));
  }
  p.push(box(hw * 2 + 0.06, 0.06, 1.55, 0, 1.88, 0.03, CANOPY));
  p.push(box(hw * 2 + 0.1, 0.1, 1.6, 0, 1.83, 0.03, CANOPY));
  // The bag rack behind the seat back.
  p.push(box(hw * 2 - 0.3, 0.05, 0.4, 0, 0.82, hl - 0.25, DARK));
  p.push(box(0.04, 0.5, 0.04, -0.4, 1.05, hl - 0.1, DARK));
  p.push(box(0.04, 0.5, 0.04, 0.4, 1.05, hl - 0.1, DARK));
  // Headlights in the cowl.
  for (const sx of [-1, 1]) p.push(box(0.14, 0.08, 0.02, sx * 0.38, 0.68, -hl - 0.005, 0xfffbe6));
  return merge(p);
}

/** One wheel at its hub's origin: a black tyre and a pale hub cap, rolling about x. */
export function cartWheel(): THREE.BufferGeometry {
  const tyre = paint(new THREE.CylinderGeometry(CART_TYRE, CART_TYRE, 0.18, 18).rotateZ(Math.PI / 2).toNonIndexed(), DARK);
  const hub = paint(new THREE.CylinderGeometry(0.1, 0.1, 0.19, 10).rotateZ(Math.PI / 2).toNonIndexed(), TRIM);
  return merge([tyre, hub]);
}

/** The whole cart: the body mesh and four wheel groups on their hubs, sharing one vertex-coloured material. */
export function buildGolfCartModel(material: THREE.Material): THREE.Group {
  const root = new THREE.Group();
  root.name = 'golf-cart';
  root.add(new THREE.Mesh(cartBody(), material));
  const wheel = cartWheel();
  for (const [name, x, z] of [['Wh_FL', -CART_TRACK, CART_AXLES[0]], ['Wh_FR', CART_TRACK, CART_AXLES[0]], ['Wh_RL', -CART_TRACK, CART_AXLES[1]], ['Wh_RR', CART_TRACK, CART_AXLES[1]]] as const) {
    const hub = new THREE.Group();
    hub.name = name;
    hub.position.set(x, CART_TYRE, z);
    hub.add(new THREE.Mesh(wheel, material));
    root.add(hub);
  }
  return root;
}
