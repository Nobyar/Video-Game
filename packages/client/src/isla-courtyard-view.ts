import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COURTYARD_BENCH, COURTYARD_BENCHES, COURTYARD_CENTRE, COURTYARD_FOUNTAIN, COURTYARD_PLANTER, COURTYARD_PLANTERS, COURTYARD_TABLES, ISLA_COURTYARD } from '@game/shared';
import { paint } from './rental-shack-view';
import { chair, disc, solid, table } from './isla-restaurants-view';

/**
 * Plaza del Sol, Isla Larga's courtyard (shared world/isla-courtyard.ts): terracotta paving with a pale stone border
 * and a ring round a two-tier fountain, hedged planters in the corners, timber benches facing the fountain, café
 * tables under umbrellas along the long sides, and strings of bulbs hung from poles at the planters.
 *
 * Four draws: the solids (vertex-coloured), the water, the fabric (umbrellas) and the bulbs (unlit). Hidden past the
 * draw distance.
 */

const TERRACOTTA = 0xb8714f;
const STONE = 0xe3dccd;
const HEDGE = 0x3f6b35;
const TIMBER = 0x9b6c45;
const IRON = 0x2a2a2a;
const WHITE = 0xf3f0e8;
const BULB = 0xffe2a6;
const UMBRELLAS = [0xc8553d, 0x2c6e8f, 0xe0b23c, 0x3f9a70] as const;
/** The poles the light strings hang from: their height, and how low a string sags at its middle. */
export const COURTYARD_LIGHTS = { pole: 4.6, sag: 0.9, bulbStep: 1.1 } as const;

export function courtyardParts(): { body: THREE.BufferGeometry[]; water: THREE.BufferGeometry[]; fabric: THREE.BufferGeometry[]; bulbs: THREE.BufferGeometry[] } {
  const c = ISLA_COURTYARD;
  const m = COURTYARD_CENTRE;
  const F = COURTYARD_FOUNTAIN;
  const body: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const fabric: THREE.BufferGeometry[] = [];
  const bulbs: THREE.BufferGeometry[] = [];
  const w = c.east - c.west;
  const d = c.south - c.north;

  // Paving: a stone border, terracotta inside it, a stone ring round the fountain.
  body.push(solid(w, 0.04, d, m.x, 0.02, m.z, STONE));
  body.push(solid(w - 1.2, 0.04, d - 1.2, m.x, 0.025, m.z, TERRACOTTA));
  body.push(paint(new THREE.CylinderGeometry(F.radius + 1.2, F.radius + 1.2, 0.04, 32).translate(m.x, 0.03, m.z).toNonIndexed(), STONE));
  // Joint lines across the terracotta, every 2 m, so it reads as tiles rather than a sheet.
  for (let x = c.west + 0.6 + 2; x < c.east - 0.6; x += 2) body.push(solid(0.04, 0.045, d - 1.2, x, 0.026, m.z, 0x9a5c40));

  // The fountain: a basin turned from a profile, two tiers on a pedestal, water in the basin and each tier.
  const basin = new THREE.LatheGeometry(
    [
      new THREE.Vector2(F.radius - F.rimThick, 0.12),
      new THREE.Vector2(F.radius - F.rimThick, F.rim),
      new THREE.Vector2(F.radius + 0.05, F.rim),
      new THREE.Vector2(F.radius, 0),
    ],
    32,
  );
  body.push(paint(basin.translate(m.x, 0, m.z).toNonIndexed(), STONE));
  body.push(disc(0.28, F.top, m.x, F.top / 2, m.z, STONE, 12));
  for (const t of F.tiers) {
    const bowl = new THREE.LatheGeometry([new THREE.Vector2(0.2, -0.25), new THREE.Vector2(t.r, -0.05), new THREE.Vector2(t.r + 0.06, 0.05), new THREE.Vector2(t.r - 0.08, 0.05)], 24);
    body.push(paint(bowl.translate(m.x, t.y, m.z).toNonIndexed(), STONE));
    water.push(new THREE.CircleGeometry(t.r - 0.08, 24).rotateX(-Math.PI / 2).translate(m.x, t.y + 0.02, m.z).toNonIndexed());
  }
  body.push(paint(new THREE.SphereGeometry(0.22, 12, 8).translate(m.x, F.top + 0.1, m.z).toNonIndexed(), STONE));
  water.push(new THREE.CircleGeometry(F.radius - F.rimThick, 32).rotateX(-Math.PI / 2).translate(m.x, F.rim - 0.12, m.z).toNonIndexed());

  // Planters: a stone box, a clipped hedge, and a light pole at each one's inner corner.
  const P = COURTYARD_PLANTER;
  const poles: { x: number; z: number }[] = [];
  for (const p of COURTYARD_PLANTERS) {
    body.push(solid(P.size, P.height, P.size, p.x, P.height / 2, p.z, STONE));
    body.push(solid(P.size - 0.5, 0.9, P.size - 0.5, p.x, P.height + 0.45, p.z, HEDGE));
    body.push(paint(new THREE.SphereGeometry(0.9, 10, 7).scale(1, 0.7, 1).translate(p.x, P.height + 1.1, p.z).toNonIndexed(), HEDGE));
    const px = p.x + Math.sign(m.x - p.x) * (P.size / 2 + 0.3);
    const pz = p.z + Math.sign(m.z - p.z) * (P.size / 2 + 0.3);
    poles.push({ x: px, z: pz });
    body.push(disc(0.06, COURTYARD_LIGHTS.pole, px, COURTYARD_LIGHTS.pole / 2, pz, IRON, 8));
  }

  // Benches: slats on iron ends, a back on the side away from the fountain.
  const B = COURTYARD_BENCH;
  for (const b of COURTYARD_BENCHES) {
    const g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 3; i++) g.push(solid(B.length, 0.04, 0.14, 0, B.height, -B.depth / 2 + 0.1 + i * 0.17, TIMBER));
    g.push(solid(B.length, 0.32, 0.04, 0, B.height + 0.25, -B.depth / 2, TIMBER));
    for (const sx of [-1, 1]) g.push(solid(0.06, B.height, B.depth, sx * (B.length / 2 - 0.15), B.height / 2, 0, IRON));
    for (const part of g) {
      part.rotateY(b.yaw).translate(b.x, 0, b.z);
      body.push(part);
    }
  }

  // Café tables with two chairs each (east and west of the table) and an umbrella.
  COURTYARD_TABLES.forEach((t, i) => {
    body.push(...table(t.x, t.z, WHITE), ...chair(t.x - 0.75, t.z, 1, IRON), ...chair(t.x + 0.75, t.z, -1, IRON));
    body.push(disc(0.025, 2.3, t.x, 1.15, t.z, WHITE, 6));
    fabric.push(paint(new THREE.ConeGeometry(1.25, 0.45, 8, 1, true).translate(t.x, 2.3, t.z).toNonIndexed(), UMBRELLAS[i % UMBRELLAS.length]!));
  });

  // Light strings: along each long side and corner to corner across, sagging, with a bulb every bulbStep.
  const L = COURTYARD_LIGHTS;
  const [nw, ne, sw, se] = poles as [{ x: number; z: number }, { x: number; z: number }, { x: number; z: number }, { x: number; z: number }];
  const strings: [{ x: number; z: number }, { x: number; z: number }][] = [[nw, ne], [sw, se], [nw, se], [ne, sw]];
  for (const [a, b] of strings) {
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const n = Math.max(2, Math.round(len / L.bulbStep));
    const at = (k: number): THREE.Vector3 => {
      const s = k / n;
      return new THREE.Vector3(a.x + (b.x - a.x) * s, L.pole - 0.1 - L.sag * 4 * s * (1 - s), a.z + (b.z - a.z) * s);
    };
    for (let k = 0; k < n; k++) {
      const p = at(k);
      const q = at(k + 1);
      const seg = q.clone().sub(p);
      const wire = new THREE.CylinderGeometry(0.012, 0.012, seg.length(), 3, 1, true);
      wire.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), seg.clone().normalize()));
      body.push(paint(wire.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2).toNonIndexed(), IRON));
      if (k > 0) bulbs.push(paint(new THREE.SphereGeometry(0.06, 6, 4).translate(p.x, p.y - 0.08, p.z).toNonIndexed(), BULB));
    }
  }
  return { body, water, fabric, bulbs };
}

export class IslaCourtyardView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-courtyard';
    const parts = courtyardParts();
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-courtyard-stone', parts.body, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 }), shadows);
    add('isla-courtyard-water', parts.water, new THREE.MeshStandardNodeMaterial({ color: 0x3f8fae, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.8 }), false);
    add('isla-courtyard-fabric', parts.fabric, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), shadows);
    add('isla-courtyard-bulbs', parts.bulbs, new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_COURTYARD;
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
