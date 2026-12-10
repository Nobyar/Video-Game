import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mix, positionWorld, sin, time, vec3 } from 'three/tsl';
import { FOOTBRIDGE, footbridgeBounds, PILAR_CANAL_DISTRICT, PILAR_CANALS, PILAR_FOOTBRIDGES, PILAR_SEAWALLS, SEAWALL, type CanalRect } from '@game/shared';
import { paint } from './rental-shack-view';
import { solid } from './isla-restaurants-view';

/**
 * Cayo Pilar's canals (shared world/cayo-pilar.ts cuts them, world/pilar-canals.ts has the walls and bridges): the
 * water, green-blue and rippling; the silt floor under it; pale concrete seawalls with a coping along the banks;
 * slipways down at the main and south canals' ends; and white arched footbridges with steel railings.
 *
 * Draws: the concrete and bridges (vertex-coloured), the water, the floor. The grass round them is the island's own
 * (block-view.ts cuts the canals out of it). Hidden past the draw distance.
 */

const CONCRETE = 0xd8d2c4;
const COPING = 0xe9e4d8;
const WHITE = 0xf4f1ea;
const STEEL = 0x9aa1a8;
const SILT = 0x2e3426;
const SLIP = 0xb9b2a2;

/** A canal rectangle's slipways as sloping slabs from the floor up to the bank. */
function slipways(r: CanalRect): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const floor = PILAR_CANALS.floor;
  for (const ramp of r.ramps ?? []) {
    const w = ramp.side === 'w' || ramp.side === 'e' ? r.south - r.north : r.east - r.west;
    const len = Math.hypot(ramp.length, floor);
    const tilt = Math.atan2(-floor, ramp.length);
    const g = new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2);
    // Tilted to rise toward its side, then turned to face it.
    g.rotateX(ramp.side === 'n' || ramp.side === 'w' ? -tilt : tilt);
    if (ramp.side === 'w' || ramp.side === 'e') g.rotateY(Math.PI / 2);
    const cx = ramp.side === 'w' ? r.west + ramp.length / 2 : ramp.side === 'e' ? r.east - ramp.length / 2 : (r.west + r.east) / 2;
    const cz = ramp.side === 'n' ? r.north + ramp.length / 2 : ramp.side === 's' ? r.south - ramp.length / 2 : (r.north + r.south) / 2;
    out.push(paint(g.translate(cx, floor / 2 + 0.03, cz).toNonIndexed(), SLIP));
  }
  return out;
}

export function canalParts(): { stone: THREE.BufferGeometry[]; water: THREE.BufferGeometry[]; floor: THREE.BufferGeometry[] } {
  const stone: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const floor: THREE.BufferGeometry[] = [];
  const C = PILAR_CANALS;
  for (const r of C.rects) {
    const [w, d] = [r.east - r.west, r.south - r.north];
    const [cx, cz] = [(r.west + r.east) / 2, (r.north + r.south) / 2];
    water.push(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, C.surface, cz));
    floor.push(paint(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(cx, C.floor + 0.02, cz).toNonIndexed(), SILT));
    stone.push(...slipways(r));
  }
  // The seawalls: a concrete face from the floor to the bank on the water side, and a coping along the bank's edge.
  const T = SEAWALL.thickness;
  for (const w of PILAR_SEAWALLS) {
    const len = w.to - w.from;
    const mid = (w.from + w.to) / 2;
    const h = -C.floor + 0.1;
    const face = w.at + w.water * (T / 2);
    stone.push(w.axis === 'ew' ? solid(len, h, T, mid, C.floor + h / 2 - 0.05, face, CONCRETE) : solid(T, h, len, face, C.floor + h / 2 - 0.05, mid, CONCRETE));
    const cap = w.at + w.water * (T / 2 - 0.1);
    stone.push(w.axis === 'ew' ? solid(len, 0.12, T + 0.25, mid, 0.04, cap, COPING) : solid(T + 0.25, 0.12, len, cap, 0.04, mid, COPING));
  }
  // The footbridges: a deck, two arched white girders under its edges (springing from the banks), steel railings, and
  // a pier block on each bank.
  const F = FOOTBRIDGE;
  for (const fb of PILAR_FOOTBRIDGES) {
    const r = footbridgeBounds(fb);
    const along = fb.axis === 'ns';
    const len = fb.length;
    const parts: THREE.BufferGeometry[] = [];
    parts.push(solid(F.width, 0.14, len, 0, F.deck - 0.07, 0, WHITE));
    // The arch: a curved girder each side, its crown under the deck's middle, its feet at the canal's walls.
    const span = len - 2 * F.landing;
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.5, -span / 2), new THREE.Vector3(0, F.deck + F.rise, 0), new THREE.Vector3(0, -0.5, span / 2));
    for (const sx of [-1, 1]) {
      const tube = new THREE.TubeGeometry(curve, 16, 0.14, 6, false).translate(sx * (F.width / 2 - 0.12), 0, 0);
      parts.push(paint(tube.toNonIndexed(), WHITE));
      // Hangers from the arch up to the deck... where the arch rises above it, and posts down to it where it is below.
      for (let k = 1; k < 8; k++) {
        const t = k / 8;
        const p = curve.getPoint(t);
        const top = Math.max(p.y, F.deck);
        const bottom = Math.min(p.y, F.deck);
        if (top - bottom > 0.05) parts.push(solid(0.05, top - bottom, 0.05, sx * (F.width / 2 - 0.12), (top + bottom) / 2, p.z, WHITE));
      }
    }
    // Railings: posts every 1.2 m and two rails.
    for (const sx of [-1, 1]) {
      const x = sx * (F.width / 2 - 0.04);
      for (let z = -len / 2 + F.landing * 0.5; z <= len / 2 - F.landing * 0.5 + 1e-6; z += 1.2) parts.push(solid(0.05, F.rail, 0.05, x, F.deck + F.rail / 2, z, STEEL));
      for (const y of [F.deck + F.rail, F.deck + F.rail * 0.5]) parts.push(solid(0.06, 0.05, len - F.landing, x, y, 0, STEEL));
    }
    // A pier block on each bank under the deck's ends.
    for (const sz of [-1, 1]) parts.push(solid(F.width + 0.3, 0.5, F.landing, 0, -0.2, sz * (len / 2 - F.landing / 2), CONCRETE));
    const cx = (r.west + r.east) / 2;
    const cz = (r.north + r.south) / 2;
    for (const p of parts) stone.push(p.rotateY(along ? 0 : Math.PI / 2).translate(cx, 0, cz));
  }
  return { stone, water, floor };
}

export class PilarCanalsView {
  readonly group = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];

  constructor(shadows: boolean, private readonly reach: number) {
    this.group.name = 'pilar-canals';
    const parts = canalParts();
    const water = new THREE.MeshStandardNodeMaterial({ roughness: 0.06, metalness: 0.05, transparent: true, opacity: 0.94 });
    // Slow ripples: two crossing swells shade the water between a deep canal green and a lighter blue.
    const p = positionWorld.xz;
    const ripple = sin(p.x.mul(1.3).add(time.mul(0.9))).mul(sin(p.y.mul(1.7).sub(time.mul(0.7)))).mul(0.5).add(0.5);
    water.colorNode = mix(vec3(0.02, 0.09, 0.09), vec3(0.06, 0.19, 0.2), ripple);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const geo = mergeGeometries(list, false)!;
      for (const g of list) g.dispose();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.owned.push(geo, material);
    };
    add('pilar-canals-stone', parts.stone, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 }), shadows);
    add('pilar-canals-floor', parts.floor, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 1 }), false);
    add('pilar-canals-water', parts.water, water, false);
  }

  /** Shows the canals within the draw distance of their quarter. */
  update(camera: THREE.Vector3): void {
    const b = PILAR_CANAL_DISTRICT;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }
}
