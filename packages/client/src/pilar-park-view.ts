import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  PILAR_COLONNADE_COLUMNS,
  createRng,
  PILAR_OBELISK_RING,
  PILAR_ANCHOR,
  PILAR_ARMILLARY,
  PILAR_PARK_BENCH,
  PILAR_PARK_BENCHES,
  PILAR_COLONNADE,
  PILAR_FOUNTAIN,
  PILAR_OBELISK,
  PILAR_PLAZA,
  PILAR_PARK_TREES,
  PILAR_PARK_WALKS,
  PILAR_PARK,
  parkWalkDistance,
  type PilarParkTree,
} from '@game/shared';
import type { AssetLibrary } from './assets';
import { FoliageView } from './foliage';
import { disposeInstances, instanceModel, type Placement } from './interior-kit';
import { paint } from './rental-shack-view';
import { disc, solid } from './isla-restaurants-view';

/**
 * Parque Pilar (shared world/pilar-park.ts): pale stone walks and a round plaza on the island's grass, a two-tier
 * fountain, a white coral-stone obelisk with a bronze plaque on the point, a curved white colonnade round a bronze
 * armillary sphere, a bronze anchor on a plinth, teak benches, iron lamp posts, flower beds and the shade trees (bark
 * trunks under leafy crowns: sea grapes low and spreading, mahoganies round and tall, royal poincianas wide and flat).
 * The palms are the street palms' props (shared trees.ts), drawn with them.
 *
 * Draws: the stone and furniture (vertex-coloured), the bronze, the water, the trunks, the crowns (a FoliageView: body
 * and leaf cards), and the bed plants (one instanced draw per kind, from the asset library). Hidden past the draw
 * distance; the plants also cull by distance with the other planting (main.ts).
 */

const PAVING = 0xe9dfcc;
const PLAZA = 0xf3ead8;
const CORAL = 0xeee6d4;
const WHITE = 0xf5f2ea;
const TEAK = 0x8f6a4c;
const IRON = 0x26282a;
const SOIL = 0x3b2a1c;
const BARK = [0x3e3128, 0x34271c, 0x453a2f] as const;
const LAMP_GLASS = 0xfff4dc;

/** Heights of the layered ground over the grass: walks, plaza and rings, beds. */
const Y_WALK = 0.04;
const Y_PLAZA = 0.05;
const Y_BED = 0.06;

/** A walk as a flat ribbon: a quad per leg and a disc at each bend, so the joins stay round. */
function ribbon(points: readonly (readonly [number, number])[], width: number, y: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az] = points[i]!;
    const [bx, bz] = points[i + 1]!;
    const len = Math.hypot(bx - ax, bz - az);
    out.push(new THREE.PlaneGeometry(width, len).rotateX(-Math.PI / 2).rotateY(Math.atan2(bx - ax, bz - az)).translate((ax + bx) / 2, y, (az + bz) / 2).toNonIndexed());
    if (i > 0) out.push(new THREE.CircleGeometry(width / 2, 16).rotateX(-Math.PI / 2).translate(ax, y + 0.002, az).toNonIndexed());
  }
  return out;
}

/** A shade tree's crown, as balls of foliage: its species sets the shape. Returns the balls (x, y, z, rx, ry, rz). */
export function crownOf(t: PilarParkTree): [number, number, number, number, number, number][] {
  const rng = createRng(Math.round(t.x * 31 + t.z * 17) >>> 0);
  const h = t.height;
  const out: [number, number, number, number, number, number][] = [];
  const lobes = t.species === 0 ? 4 : t.species === 1 ? 3 : 5;
  // Sea grape: low and spreading; mahogany: a tall round crown; poinciana: a wide flat umbrella.
  const [spread, base, rx, ry] = t.species === 0 ? [2.2, h * 0.45, 2.2, 1.6] : t.species === 1 ? [1.4, h * 0.62, 2.4, 2.2] : [3, h * 0.78, 2.6, 1.1];
  out.push([t.x, base + ry * 0.6, t.z, rx * 1.1, ry, rx * 1.1]);
  for (let k = 0; k < lobes; k++) {
    const a = t.yaw + (k / lobes) * Math.PI * 2 + rng.next() * 0.5;
    const r = spread * (0.8 + rng.next() * 0.4);
    const s = 0.75 + rng.next() * 0.3;
    out.push([t.x + Math.cos(a) * r, base + ry * (0.3 + rng.next() * 0.5), t.z + Math.sin(a) * r, rx * s, ry * s, rx * s]);
  }
  return out;
}

/** The park's built parts as geometry lists, by material. */
export function parkParts(): { stone: THREE.BufferGeometry[]; bronze: THREE.BufferGeometry[]; water: THREE.BufferGeometry[]; trunks: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[] } {
  const stone: THREE.BufferGeometry[] = [];
  const bronze: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const trunks: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const P = PILAR_PLAZA;
  const F = PILAR_FOUNTAIN;
  const O = PILAR_OBELISK;
  const C = PILAR_COLONNADE;

  // Walks, the plaza, the obelisk's ring and the colonnade's floor.
  for (const w of PILAR_PARK_WALKS) for (const g of ribbon(w.points, w.width, Y_WALK)) stone.push(paint(g, PAVING));
  stone.push(paint(new THREE.CircleGeometry(P.radius, 48).rotateX(-Math.PI / 2).translate(P.x, Y_PLAZA, P.z).toNonIndexed(), PLAZA));
  stone.push(paint(new THREE.RingGeometry(P.radius - 0.6, P.radius, 48).rotateX(-Math.PI / 2).translate(P.x, Y_PLAZA + 0.003, P.z).toNonIndexed(), 0xcfc3aa));
  stone.push(paint(new THREE.CircleGeometry(PILAR_OBELISK_RING, 40).rotateX(-Math.PI / 2).translate(O.x, Y_PLAZA, O.z).toNonIndexed(), PLAZA));
  stone.push(paint(new THREE.CircleGeometry(C.radius + 1.2, 40, 0, Math.PI).rotateX(-Math.PI / 2).translate(C.x, Y_PLAZA, C.z).toNonIndexed(), PLAZA));

  // The fountain: a basin turned from a profile, two tiers on a pedestal, water in the basin and each tier.
  const basin = new THREE.LatheGeometry(
    [new THREE.Vector2(F.radius - F.rimThick, 0.12), new THREE.Vector2(F.radius - F.rimThick, F.rim), new THREE.Vector2(F.radius + 0.06, F.rim), new THREE.Vector2(F.radius, 0)],
    40,
  );
  stone.push(paint(basin.translate(P.x, 0, P.z).toNonIndexed(), CORAL));
  stone.push(disc(0.32, F.top, P.x, F.top / 2, P.z, CORAL, 12));
  for (const t of F.tiers) {
    const bowl = new THREE.LatheGeometry([new THREE.Vector2(0.25, -0.3), new THREE.Vector2(t.r, -0.06), new THREE.Vector2(t.r + 0.07, 0.06), new THREE.Vector2(t.r - 0.1, 0.06)], 28);
    stone.push(paint(bowl.translate(P.x, t.y, P.z).toNonIndexed(), CORAL));
    water.push(new THREE.CircleGeometry(t.r - 0.1, 28).rotateX(-Math.PI / 2).translate(P.x, t.y + 0.03, P.z).toNonIndexed());
  }
  stone.push(paint(new THREE.SphereGeometry(0.26, 12, 8).translate(P.x, F.top + 0.12, P.z).toNonIndexed(), CORAL));
  water.push(new THREE.CircleGeometry(F.radius - F.rimThick, 40).rotateX(-Math.PI / 2).translate(P.x, F.rim - 0.14, P.z).toNonIndexed());

  // The obelisk: three steps, a pedestal with a cornice, the tapering shaft and its pyramidion, a bronze plaque each side.
  for (const s of O.steps) stone.push(solid(s.half * 2, 0.4, s.half * 2, O.x, s.top - 0.2, O.z, CORAL));
  const ped = O.pedestal;
  const pedBottom = O.steps[O.steps.length - 1]!.top;
  stone.push(solid(ped.half * 2, ped.top - pedBottom, ped.half * 2, O.x, (ped.top + pedBottom) / 2, O.z, CORAL));
  stone.push(solid(ped.half * 2 + 0.3, 0.18, ped.half * 2 + 0.3, O.x, ped.top - 0.09, O.z, WHITE));
  const shaftTop = O.tip - 1.4;
  // A square frustum: a four-sided cylinder turned 45 degrees, its radii the half widths over cos 45.
  const shaft = new THREE.CylinderGeometry(O.shaft.top * Math.SQRT2, O.shaft.foot * Math.SQRT2, shaftTop - ped.top, 4, 1).rotateY(Math.PI / 4).translate(O.x, (shaftTop + ped.top) / 2, O.z);
  stone.push(paint(shaft.toNonIndexed(), WHITE));
  stone.push(paint(new THREE.ConeGeometry(O.shaft.top * Math.SQRT2, O.tip - shaftTop, 4).rotateY(Math.PI / 4).translate(O.x, (O.tip + shaftTop) / 2, O.z).toNonIndexed(), WHITE));
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const plaque = new THREE.BoxGeometry(nx ? 0.04 : 1.6, 1, nz ? 0.04 : 1.6).translate(O.x + nx * (ped.half + 0.02), (ped.top + pedBottom) / 2 + 0.2, O.z + nz * (ped.half + 0.02));
    bronze.push(plaque);
  }

  // The colonnade: columns with a base and a capital, and a beam from each column to the next.
  for (const c of PILAR_COLONNADE_COLUMNS) {
    stone.push(solid(C.column * 2 + 0.25, 0.3, C.column * 2 + 0.25, c.x, 0.15, c.z, WHITE));
    stone.push(disc(C.column * 0.85, C.height - 0.6, c.x, 0.3 + (C.height - 0.6) / 2, c.z, WHITE, 14));
    stone.push(solid(C.column * 2 + 0.25, 0.3, C.column * 2 + 0.25, c.x, C.height - 0.15, c.z, WHITE));
  }
  for (let i = 0; i + 1 < PILAR_COLONNADE_COLUMNS.length; i++) {
    const a = PILAR_COLONNADE_COLUMNS[i]!;
    const b = PILAR_COLONNADE_COLUMNS[i + 1]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) + C.column * 2 + 0.25;
    const beam = new THREE.BoxGeometry(len, C.beam, C.column * 2 + 0.35).rotateY(-Math.atan2(b.z - a.z, b.x - a.x)).translate((a.x + b.x) / 2, C.height + C.beam / 2, (a.z + b.z) / 2);
    stone.push(paint(beam.toNonIndexed(), WHITE));
  }
  // The armillary sphere: a pedestal, and three bronze rings (the meridian, the equator tilted, the ecliptic) on a rod.
  const A = PILAR_ARMILLARY;
  stone.push(solid(A.pedestal, A.top, A.pedestal, C.x, A.top / 2, C.z, CORAL));
  const centreY = A.top + A.radius + 0.15;
  bronze.push(new THREE.CylinderGeometry(0.04, 0.04, A.radius * 2.5, 6).rotateZ(0.41).translate(C.x, centreY, C.z));
  for (const [rx, rz] of [[0, 0], [Math.PI / 2, 0], [Math.PI / 2 - 0.41, 0.3]] as const) {
    bronze.push(new THREE.TorusGeometry(A.radius, 0.045, 6, 40).rotateX(rx).rotateZ(rz).translate(C.x, centreY, C.z));
  }
  bronze.push(new THREE.SphereGeometry(0.16, 12, 8).translate(C.x, centreY, C.z));

  // The anchor: a plinth, and a fisherman's anchor standing on its crown: shank, stock, curved arms with flukes, ring.
  const N = PILAR_ANCHOR;
  stone.push(solid(N.plinth * 2, N.top, N.plinth * 2, N.x, N.top / 2, N.z, CORAL));
  const ay = N.top;
  bronze.push(new THREE.CylinderGeometry(0.1, 0.12, N.height, 10).translate(N.x, ay + N.height / 2 + 0.15, N.z));
  bronze.push(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 8).rotateX(Math.PI / 2).translate(N.x, ay + N.height - 0.35, N.z));
  bronze.push(new THREE.TorusGeometry(0.24, 0.05, 8, 20).translate(N.x, ay + N.height + 0.28, N.z));
  bronze.push(new THREE.TorusGeometry(0.95, 0.09, 8, 24, Math.PI).rotateX(Math.PI).translate(N.x, ay + 1.1, N.z));
  for (const s of [-1, 1]) bronze.push(new THREE.ConeGeometry(0.22, 0.5, 4).rotateZ(s * 0.6).translate(N.x + s * 0.95, ay + 1.35, N.z));

  // Benches: teak slats on iron ends, a back on the side away from what they face.
  const B = PILAR_PARK_BENCH;
  for (const b of PILAR_PARK_BENCHES) {
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) parts.push(solid(B.length, 0.04, 0.12, 0, B.height, -B.depth / 2 + 0.08 + i * 0.14, TEAK));
    for (let i = 0; i < 2; i++) parts.push(solid(B.length, 0.1, 0.035, 0, B.height + 0.2 + i * 0.16, -B.depth / 2, TEAK));
    for (const sx of [-1, 1]) parts.push(solid(0.06, B.height, B.depth, sx * (B.length / 2 - 0.15), B.height / 2, 0, IRON), solid(0.05, 0.45, 0.05, sx * (B.length / 2 - 0.15), B.height + 0.22, -B.depth / 2, IRON));
    for (const p of parts) stone.push(p.rotateY(b.yaw).translate(b.x, 0, b.z));
  }

  // Lamp posts along the walks, every 18 m or so, to one side.
  for (const w of PILAR_PARK_WALKS) {
    for (let i = 0; i + 1 < w.points.length; i++) {
      const [ax, az] = w.points[i]!;
      const [bx, bz] = w.points[i + 1]!;
      const len = Math.hypot(bx - ax, bz - az);
      for (let s = 6; s < len - 3; s += 18) {
        const x = ax + ((bx - ax) / len) * s - ((bz - az) / len) * (w.width / 2 + 0.6);
        const z = az + ((bz - az) / len) * s + ((bx - ax) / len) * (w.width / 2 + 0.6);
        stone.push(disc(0.14, 0.4, x, 0.2, z, IRON, 8), disc(0.06, 3.6, x, 2.2, z, IRON, 8));
        glass.push(paint(new THREE.SphereGeometry(0.24, 12, 8).translate(x, 4.2, z).toNonIndexed(), LAMP_GLASS));
      }
    }
  }

  // Beds: a ring of soil round the obelisk's steps and half rings inside the colonnade's ends.
  stone.push(paint(new THREE.RingGeometry(O.steps[0]!.half * Math.SQRT2 + 0.2, O.steps[0]!.half * Math.SQRT2 + 1.6, 40).rotateX(-Math.PI / 2).translate(O.x, Y_BED, O.z).toNonIndexed(), SOIL));

  // Shade trees' trunks: a tapering bole and two or three limbs up into the crown.
  for (const t of PILAR_PARK_TREES) {
    if (t.kind !== 'shade') continue;
    const colour = BARK[t.species]!;
    const fork = t.height * (t.species === 0 ? 0.35 : t.species === 1 ? 0.5 : 0.6);
    trunks.push(paint(new THREE.CylinderGeometry(0.22, 0.34, fork, 8).translate(t.x, fork / 2, t.z).toNonIndexed(), colour));
    for (const crown of crownOf(t).slice(1, 4)) {
      const [cx, cy, cz] = crown;
      const dir = new THREE.Vector3(cx - t.x, cy - fork, cz - t.z);
      const len = dir.length();
      const limb = new THREE.CylinderGeometry(0.1, 0.18, len, 6).translate(0, len / 2, 0);
      limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
      trunks.push(paint(limb.translate(t.x, fork - 0.2, t.z).toNonIndexed(), colour));
    }
  }
  return { stone, bronze, water, trunks, glass };
}

/** The beds' plants: bromeliads and ixora round the obelisk, hibiscus and sagos in the colonnade's ends and by the anchor. */
export function pilarParkPlanting(thin: boolean): [string, Placement[], number][] {
  const rng = createRng(0x9a_7d);
  const O = PILAR_OBELISK;
  const C = PILAR_COLONNADE;
  const ixora: Placement[] = [];
  const bromeliad: Placement[] = [];
  const hibiscus: Placement[] = [];
  const sago: Placement[] = [];
  const r0 = O.steps[0]!.half * Math.SQRT2 + 0.9;
  for (let k = 0; k < 36; k++) {
    const a = (k / 36) * Math.PI * 2;
    const x = O.x + Math.cos(a) * r0;
    const z = O.z + Math.sin(a) * r0;
    if (PILAR_PARK_WALKS.some((w) => parkWalkDistance(w, x, z) < w.width / 2 + 0.3)) continue;
    (k % 2 ? bromeliad : ixora).push({ x, z, yaw: rng.next() * 6.28, scale: 0.9 + rng.next() * 0.3 });
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {
      const x = C.x + s * (C.radius + 2.2);
      const z = C.z - 3 + k * 1.4;
      (k === 2 ? sago : hibiscus).push({ x, z, yaw: rng.next() * 6.28, scale: 1 + rng.next() * 0.3 });
    }
  }
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    bromeliad.push({ x: PILAR_ANCHOR.x + Math.cos(a) * (PILAR_ANCHOR.plinth + 0.7), z: PILAR_ANCHOR.z + Math.sin(a) * (PILAR_ANCHOR.plinth + 0.7), yaw: a, scale: 1 });
  }
  const t = (list: Placement[]): Placement[] => (thin ? list.filter((_, i) => i % 2 === 0).map((p) => ({ ...p, scale: (p.scale ?? 1) * 1.2 })) : list);
  return [
    ['props/park/ixora', t(ixora), 1.15],
    ['props/park/bromeliad', t(bromeliad), 0.55],
    ['props/park/hibiscus', t(hibiscus), 1.8],
    ['props/park/sago', sago, 1.6],
  ];
}

export class PilarParkView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly crowns: FoliageView;
  private readonly plants: THREE.Object3D[] = [];
  private pendingPlants: (() => void) | null = null;
  private disposed = false;

  constructor(
    shadows: boolean,
    private readonly reach: number,
    assets: AssetLibrary | null = null,
    lod = 1,
    /** Fewer, larger plants (the Low tier). */
    thin = false,
  ) {
    this.group.name = 'pilar-park';
    const parts = parkParts();
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('pilar-park-stone', parts.stone, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.02 }), shadows);
    add('pilar-park-bronze', parts.bronze, new THREE.MeshStandardNodeMaterial({ color: 0x6b4a2b, roughness: 0.35, metalness: 1 }), shadows);
    add('pilar-park-water', parts.water, new THREE.MeshStandardNodeMaterial({ color: 0x3f8fae, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.82 }), false);
    add('pilar-park-trunks', parts.trunks, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95 }), shadows);
    add('pilar-park-lamps', parts.glass, new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);

    // The crowns: lumpy masses of foliage under loose leaf clumps.
    this.crowns = new FoliageView('pilar-park-crowns', { shadows, lod, assets, canopy: true }, 0x9a7e);
    for (const t of PILAR_PARK_TREES) if (t.kind === 'shade') for (const [x, y, z, rx, ry, rz] of crownOf(t)) this.crowns.ball(x, y, z, rx, ry, rz);
    this.crowns.build();
    this.group.add(this.crowns.group);
    if (assets) this.pendingPlants = () => void this.addPlants(assets, lod, thin);
  }

  private async addPlants(assets: AssetLibrary, lod: number, thin: boolean): Promise<void> {
    await Promise.all(
      pilarParkPlanting(thin).map(async ([id, places, height]) => {
        const group = await instanceModel(assets, id, places, { height }, lod).catch(() => null);
        if (!group) return;
        if (this.disposed) {
          disposeInstances(group);
          return;
        }
        group.traverse((o) => {
          o.castShadow = false;
          o.receiveShadow = true;
        });
        this.plants.push(group);
        this.group.add(group);
      }),
    );
  }

  /** Shows the park within the draw distance of its box; starts the plants' download on the first approach. */
  update(camera: THREE.Vector3): void {
    const b = PILAR_PARK;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    const d = Math.hypot(dx, dz);
    this.group.visible = d < this.reach;
    if (this.pendingPlants && d < this.reach + 100) {
      const load = this.pendingPlants;
      this.pendingPlants = null;
      load();
    }
  }

  dispose(): void {
    this.disposed = true;
    for (const p of this.plants) disposeInstances(p);
    this.crowns.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && o.parent === this.group) m.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
