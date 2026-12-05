import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRPORT_GROUND_VEHICLES, GROUND_VEHICLE_SIZE, type GroundVehicle } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The airport's parked ground service vehicles (shared world/airport-ground-vehicles.ts has where they stand and their
 * colliders): boarding stairs on a truck, a fuel truck, a baggage tug with its carts, and a pushback tug. Each is built
 * in code from boxes and cylinders along x, its cab at the `facing` end. One mesh with vertex colours (one draw),
 * hidden past the draw distance.
 */
const SAFETY = 0xe8c21e;
const WHITE = 0xeeeeea;
const GREY = 0x8a8d8f;
const DARK = 0x2a2c2e;
const TYRE = 0x161616;
const GLASS = 0x1e3a44;
const TANK = 0xd9dcdc;
const CANVAS = 0x2d5a8c;
const WARN = 0xd0402e;

/** Warm-up frames drawn before the distance check, so the soak's GPU count sees the mesh uploaded. */
const WARM_FRAMES = 3;

const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);

/** One vehicle's parts. `at(u)` is the x a distance `u` back from its front. */
function vehicleParts(v: GroundVehicle): THREE.BufferGeometry[] {
  const { width: w, height: h } = GROUND_VEHICLE_SIZE[v.kind];
  const len = v.x1 - v.x0;
  const front = v.facing === 1 ? v.x1 : v.x0;
  const at = (u: number) => front - v.facing * u;
  const out: THREE.BufferGeometry[] = [];
  // A box from u0 to u1 back from the front, y0..y1 high, `d` wide (centred).
  const box = (u0: number, u1: number, y0: number, y1: number, d: number, color: number, dz = 0) => {
    out.push(solid(new THREE.BoxGeometry(u1 - u0, y1 - y0, d).translate((at(u0) + at(u1)) / 2, (y0 + y1) / 2, v.z + dz), color));
  };
  const wheels = (r: number, us: number[]) => {
    for (const u of us) for (const s of [-1, 1]) {
      out.push(solid(new THREE.CylinderGeometry(r, r, 0.3, 10).rotateX(Math.PI / 2).translate(at(u), r, v.z + s * (w / 2 - 0.12)), TYRE));
    }
  };
  switch (v.kind) {
    case 'stairs': {
      // A truck chassis with a short cab, and a flight of stairs rising from the back to a railed platform over the cab.
      box(0, len, 0.45, 1.0, w, SAFETY);
      box(0.1, 1.7, 1.0, 2.3, w - 0.1, WHITE);
      box(0.12, 0.2, 1.5, 2.1, w - 0.4, GLASS);
      const top = h - 1.1;
      box(0.3, 1.9, top - 0.15, top, 1.5, GREY);
      const run = len - 1.9;
      const rise = top - 1.0;
      const flight = new THREE.BoxGeometry(Math.hypot(run, rise), 0.18, 1.3).rotateZ(v.facing * Math.atan2(rise, run)).translate((at(1.9) + at(len)) / 2, 1.0 + rise / 2, v.z);
      out.push(solid(flight, GREY));
      for (let k = 1; k < 10; k++) box(1.9 + (run * k) / 10 - 0.06, 1.9 + (run * k) / 10 + 0.06, 1.0 + rise * (1 - k / 10) + 0.08, 1.0 + rise * (1 - k / 10) + 0.14, 1.3, DARK);
      for (const s of [-1, 1]) {
        const rail = new THREE.BoxGeometry(Math.hypot(run, rise), 0.06, 0.06).rotateZ(v.facing * Math.atan2(rise, run)).translate((at(1.9) + at(len)) / 2, 2.0 + rise / 2, v.z + s * 0.7);
        out.push(solid(rail, WHITE));
        box(0.3, 1.9, top + 1.0, top + 1.06, 0.06, WHITE, s * 0.72);
        box(0.3, 0.36, top, top + 1.06, 0.06, WHITE, s * 0.72);
      }
      wheels(0.45, [0.9, len - 1.0]);
      break;
    }
    case 'fuel': {
      // A cab, and a tank on the chassis behind it with a hose reel at the back.
      box(0, len, 0.5, 1.1, w - 0.2, DARK);
      box(0, 2.1, 1.1, h - 0.5, w, WHITE);
      box(-0.02, 0.05, 1.7, h - 0.8, w - 0.3, GLASS);
      const r = (h - 1.1) / 2;
      out.push(solid(new THREE.CylinderGeometry(r, r, len - 2.6, 16).rotateZ(Math.PI / 2).translate((at(2.4) + at(len - 0.2)) / 2, 1.1 + r, v.z), TANK));
      box(2.3, len - 0.1, 1.05, 1.25, w - 0.1, WARN);
      box(len - 0.9, len - 0.1, 0.4, 1.0, w - 0.6, GREY);
      wheels(0.5, [1.1, len - 2.2, len - 1.0]);
      break;
    }
    case 'tug': {
      // A low body, a seat under a canopy on four posts.
      box(0, len, 0.3, 0.95, w, SAFETY);
      box(1.2, 2.0, 0.95, 1.35, w - 0.4, DARK);
      for (const u of [0.9, 2.3]) for (const s of [-1, 1]) box(u - 0.04, u + 0.04, 0.95, h + 0.4, 0.08, DARK, s * (w / 2 - 0.1));
      box(0.8, 2.4, h + 0.4, h + 0.48, w, SAFETY);
      wheels(0.3, [0.5, len - 0.5]);
      break;
    }
    case 'cart': {
      // A flatbed with a drawbar, a frame and a canvas cover over its bags.
      box(0, len, 0.45, 0.6, w, GREY);
      box(-0.6, 0, 0.45, 0.52, 0.12, DARK);
      box(0.1, len - 0.1, 0.6, 1.3, w - 0.3, 0x6e4a2c);
      box(0.05, len - 0.05, h - 0.1, h, w, CANVAS);
      for (const s of [-1, 1]) box(0.05, len - 0.05, 0.9, h - 0.1, 0.04, CANVAS, s * (w / 2 - 0.02));
      wheels(0.22, [0.35, len - 0.35]);
      break;
    }
    case 'pushback': {
      // A long, low slab with a sunken cab at one end and push bars at the other.
      box(0, len, 0.3, h - 0.2, w, SAFETY);
      box(0.4, 1.5, h - 0.2, h + 0.5, 1.4, DARK, -0.4);
      box(0.42, 0.48, h, h + 0.4, 1.3, GLASS, -0.4);
      box(len, len + 0.25, 0.4, 0.8, w - 0.4, DARK);
      wheels(0.4, [0.8, len - 0.8]);
      break;
    }
  }
  return out;
}

/** All the vehicles' parts (non-indexed, vertex-coloured), to merge into one mesh. */
export function groundVehicleParts(): THREE.BufferGeometry[] {
  return AIRPORT_GROUND_VEHICLES.flatMap(vehicleParts);
}

/** The ground the vehicles stand on, for the distance check: one box round each group (the stand, the hangar apron). */
export function groundVehicleSpots(): { x0: number; x1: number; z0: number; z1: number }[] {
  const spots: { x0: number; x1: number; z0: number; z1: number }[] = [];
  for (const v of AIRPORT_GROUND_VEHICLES) {
    const near = spots.find((s) => v.x0 < s.x1 + 40 && v.x1 > s.x0 - 40 && Math.abs(v.z - (s.z0 + s.z1) / 2) < 40);
    const w = GROUND_VEHICLE_SIZE[v.kind].width / 2;
    if (near) {
      near.x0 = Math.min(near.x0, v.x0); near.x1 = Math.max(near.x1, v.x1);
      near.z0 = Math.min(near.z0, v.z - w); near.z1 = Math.max(near.z1, v.z + w);
    } else spots.push({ x0: v.x0, x1: v.x1, z0: v.z - w, z1: v.z + w });
  }
  return spots;
}

export class AirportGroundVehiclesView {
  readonly group = new THREE.Group();
  private readonly material = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 });
  private readonly spots = groundVehicleSpots();
  private warm = WARM_FRAMES;

  constructor(shadows: boolean, private readonly drawDistance: number) {
    this.group.name = 'airport-ground-vehicles';
    const parts = groundVehicleParts();
    const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, this.material);
    for (const p of parts) p.dispose();
    mesh.name = 'ground-vehicles';
    mesh.castShadow = shadows;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  update(camera: THREE.Vector3): void {
    if (this.warm > 0) {
      this.warm--;
      this.group.visible = true;
      return;
    }
    this.group.visible = this.spots.some((s) => Math.hypot(Math.max(s.x0 - camera.x, 0, camera.x - s.x1), Math.max(s.z0 - camera.z, 0, camera.z - s.z1)) < this.drawDistance);
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.material.dispose();
    this.group.removeFromParent();
  }
}
