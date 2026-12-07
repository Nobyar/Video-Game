import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BEACH_UMBRELLA, ISLA_BEACH_BOUNDS, ISLA_BEACH_SETS, knockableProps, LIFEGUARD_STAND, LIFEGUARD_STANDS, PropKind, type BlockLayout, type KnockableProp, type LifeguardStand, type PropPose } from '@game/shared';
import { CANOPIES, canopy, lounger, WHITE } from './beach-view';
import { PropMeshes } from './props-mesh';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's beach furniture (shared world/isla-beach.ts): the umbrella sets along the east and south beaches, drawn
 * as Harbor Key's are (knockable props on a PropMeshes, so a car sends them flying), and the three lifeguard stands:
 * a red hut with a white rail on four timber legs, a ramp up its back and a flag on a pole.
 *
 * Three draws (sunbed frames, sunbed fabric, the stands), hidden past the draw distance.
 */

const HUT = 0xd2402f;
const TIMBER = 0xb89a72;
const RAIL = 0xf4f2ec;
const ROOF = 0xe9e4d8;
const FLAG = 0xf2c230;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** One stand, built facing local +x (the sea) round its centre, then turned and placed. */
export function standParts(s: LifeguardStand): THREE.BufferGeometry[] {
  const { width: W, depth: D, deck, hut, legs, ramp } = LIFEGUARD_STAND;
  const out: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) out.push(solid(legs, deck, legs, sx * (D / 2 - 0.1), deck / 2, sz * (W / 2 - 0.1), TIMBER));
  // A deck wider than the hut out front, with a rail round it.
  out.push(solid(D + 1.2, 0.12, W + 0.4, 0.5, deck, 0, TIMBER));
  out.push(solid(0.06, 0.9, W + 0.4, D / 2 + 1.1, deck + 0.5, 0, RAIL));
  for (const sz of [-1, 1]) out.push(solid(1.2, 0.9, 0.06, D / 2 + 0.5, deck + 0.5, sz * (W / 2 + 0.17), RAIL));
  // The hut, its dark window band looking out to sea, and its roof.
  out.push(solid(D, hut, W, 0, deck + hut / 2, 0, HUT));
  out.push(solid(0.06, 0.8, W - 0.5, D / 2 + 0.03, deck + 1.6, 0, 0x22303a));
  out.push(solid(D + 0.6, 0.15, W + 0.6, 0, deck + hut + 0.08, 0, ROOF));
  // The ramp up from the sand behind it, and a flag pole at the deck's corner.
  const slope = Math.atan2(deck, ramp);
  const r = new THREE.BoxGeometry(Math.hypot(ramp, deck), 0.1, 1).rotateZ(slope).translate(-D / 2 - ramp / 2, deck / 2 + 0.05, 0);
  out.push(paint(r.toNonIndexed(), TIMBER));
  out.push(solid(0.05, 3.2, 0.05, D / 2 + 1, deck + 1.6, W / 2 + 0.15, RAIL), solid(0.02, 0.5, 0.8, D / 2 + 1, deck + 2.95, W / 2 + 0.6, FLAG));
  const m = new THREE.Matrix4().makeRotationY(s.yaw).setPosition(s.x, 0, s.z);
  for (const g of out) g.applyMatrix4(m);
  return out;
}

export class IslaBeachView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;
  private readonly sunbeds: PropMeshes;
  private readonly ids: Set<number>;

  /** The layout's Isla sunbeds are the knockable props on Isla's beaches (props.ts puts them after Harbor Key's). */
  constructor(layout: BlockLayout, shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-beach';
    const props = islaSunbeds(layout);
    this.ids = new Set(props.map((p) => p.id));
    const first = props[0]?.id ?? 0;
    const tintOf = (prop: KnockableProp) => new THREE.Color(CANOPIES[ISLA_BEACH_SETS[Math.floor((prop.id - first) / 3)]!.colour % CANOPIES.length]!);
    const parts = (prop: KnockableProp): THREE.BufferGeometry[][] => {
      const tint = tintOf(prop);
      const frames: THREE.BufferGeometry[] = [];
      const fabric: THREE.BufferGeometry[] = [];
      if (prop.kind === PropKind.Lounger) {
        const l = lounger();
        for (const f of l.frame) frames.push(paint(f.toNonIndexed(), WHITE.getHex()));
        for (const c of l.cushion) fabric.push(paint(c.toNonIndexed(), tint.getHex()));
        for (const g of [...l.frame, ...l.cushion]) g.dispose();
      } else {
        const pole = new THREE.CylinderGeometry(0.025, 0.025, BEACH_UMBRELLA.height, 6, 1, true).translate(0, BEACH_UMBRELLA.height / 2, 0);
        frames.push(paint(pole.toNonIndexed(), 0xd9d4c7));
        pole.dispose();
        fabric.push(canopy(tint));
      }
      for (const g of [...frames, ...fabric]) if (g.getAttribute('uv')) g.deleteAttribute('uv');
      return [frames, fabric];
    };
    const frameMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.2 });
    const fabricMat = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    this.materials.push(frameMat, fabricMat);
    this.sunbeds = new PropMeshes(props, [frameMat, fabricMat], parts, ['isla-sunbed-frames', 'isla-sunbed-fabric']);
    for (const mesh of this.sunbeds.meshes) {
      mesh.castShadow = shadows;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    const standGeo = LIFEGUARD_STANDS.flatMap(standParts);
    const stands = new THREE.Mesh(mergeGeometries(standGeo, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.75, metalness: 0 }));
    for (const g of standGeo) g.dispose();
    stands.name = 'isla-lifeguard-stands';
    stands.castShadow = shadows;
    stands.receiveShadow = true;
    this.group.add(stands);
    this.materials.push(stands.material as THREE.Material);
  }

  /** Whether a knockable prop's id is one of Isla's sunbeds or umbrellas. */
  owns(id: number): boolean {
    return this.ids.has(id);
  }

  placeProp(id: number, pose: PropPose | null): void {
    this.sunbeds.place(id, pose);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_BEACH_BOUNDS;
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

/** The knockable props that are Isla's sunbeds and umbrellas: loungers and umbrellas inside the island's bounds. */
export function islaSunbeds(layout: BlockLayout): KnockableProp[] {
  const b = ISLA_BEACH_BOUNDS;
  return knockableProps(layout).filter((p) => (p.kind === PropKind.Lounger || p.kind === PropKind.Umbrella) && p.x >= b.west && p.x <= b.east && p.z >= b.north && p.z <= b.south);
}
