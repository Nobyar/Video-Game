import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PILAR_CANALS, PILAR_VILLA, PILAR_VILLAS, PILAR_VILLAS_BOUNDS, type Bounds, type PilarVilla, type VillaSide } from '@game/shared';
import type { AssetLibrary } from './assets';
import { FoliageView } from './foliage';
import { solid } from './isla-restaurants-view';

/**
 * Las Villas (shared world/pilar-villas.ts): the canal quarter's luxury homes. Each is a white rendered ground floor
 * under a thin overhanging slab, an upper floor clad in timber, travertine or dark grey and pushed out over the terrace,
 * floor-to-ceiling glass on the water side (bronze mullions), a dark timber front door and a pale drive, and, where the
 * lot has room, a raised plunge pool on a teak deck with two loungers. A clipped hedge runs down one side of each lot. The
 * palms are the street palms' props (shared trees.ts), drawn with them.
 *
 * Draws: the walls, slabs, decks and loungers (vertex-coloured), the glass, the pools' water, and the hedges (a
 * FoliageView). Hidden past the draw distance.
 */
const RENDER = 0xf3f1ea;
const SLAB = 0xe2ded5;
const CLADDING = [0x8a5a3a, 0xd9ccb2, 0x3b3e42] as const;
const MULLION = 0x5a4a3a;
const DOOR = 0x3a2a1e;
const TEAK = 0x9a6a44;
const COPING = 0xe8dfca;
const TILE = 0x3aa6c0;
const DRIVE = 0xd2ccbf;
const LOUNGER = 0xf7f6f2;

/** How far the glass stands proud of the wall, and its thickness. */
const GLASS_OUT = 0.03;
const GLASS_T = 0.05;

const span = (r: Bounds): { cx: number; cz: number; w: number; d: number } => ({ cx: (r.west + r.east) / 2, cz: (r.north + r.south) / 2, w: r.east - r.west, d: r.south - r.north });

/** A box spanning `r` from y0 to y1, `grow` wider each way. */
const slab = (r: Bounds, y0: number, y1: number, color: number, grow = 0): THREE.BufferGeometry => {
  const s = span(r);
  return solid(s.w + grow * 2, y1 - y0, s.d + grow * 2, s.cx, (y0 + y1) / 2, s.cz, color);
};

/** One face of a box: its outward normal (as a side), the run along it and its line. */
function face(r: Bounds, side: VillaSide): { along: 'x' | 'z'; at: number; lo: number; hi: number; out: 1 | -1 } {
  return side === 'n' ? { along: 'x', at: r.north, lo: r.west, hi: r.east, out: -1 }
    : side === 's' ? { along: 'x', at: r.south, lo: r.west, hi: r.east, out: 1 }
    : side === 'w' ? { along: 'z', at: r.west, lo: r.north, hi: r.south, out: -1 }
    : { along: 'z', at: r.east, lo: r.north, hi: r.south, out: 1 };
}

/** A thin box on a face: `a`..`b` along it, y0..y1 up, standing `out` proud of it and `t` thick. */
function onFace(f: ReturnType<typeof face>, a: number, b: number, y0: number, y1: number, out: number, t: number, color: number): THREE.BufferGeometry {
  const c = f.at + f.out * (out + t / 2);
  const mid = (a + b) / 2;
  return f.along === 'x' ? solid(b - a, y1 - y0, t, mid, (y0 + y1) / 2, c, color) : solid(t, y1 - y0, b - a, c, (y0 + y1) / 2, mid, color);
}

/** A wall of glass: panes between bronze mullions about every 2.2 m, `share` of the face, centred. */
function glazing(r: Bounds, side: VillaSide, y0: number, y1: number, share: number): { glass: THREE.BufferGeometry[]; frame: THREE.BufferGeometry[] } {
  const f = face(r, side);
  const len = (f.hi - f.lo) * share;
  const a = (f.lo + f.hi - len) / 2;
  const panes = Math.max(1, Math.round(len / 2.2));
  const glass = [onFace(f, a, a + len, y0, y1, GLASS_OUT, GLASS_T, 0xffffff)];
  const frame: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= panes; i++) {
    const at = a + (len * i) / panes;
    frame.push(onFace(f, at - 0.04, at + 0.04, y0, y1, GLASS_OUT, GLASS_T + 0.04, MULLION));
  }
  // Sill and head.
  frame.push(onFace(f, a, a + len, y0 - 0.06, y0, GLASS_OUT, GLASS_T + 0.04, MULLION), onFace(f, a, a + len, y1, y1 + 0.06, GLASS_OUT, GLASS_T + 0.04, MULLION));
  return { glass, frame };
}

/** The opposite side. */
const across = (s: VillaSide): VillaSide => (s === 'n' ? 's' : s === 's' ? 'n' : s === 'e' ? 'w' : 'e');

/** One villa's parts: solid (vertex-coloured), glass, and its pool's water. */
export function villaParts(v: PilarVilla): { solid: THREE.BufferGeometry[]; glass: THREE.BufferGeometry[]; water: THREE.BufferGeometry[] } {
  const { ground, upper, slab: t, overhang, poolWall, poolWater } = PILAR_VILLA;
  const out: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const water: THREE.BufferGeometry[] = [];
  const top = ground + upper;
  // The ground floor and its slab, the upper floor and the roof slab.
  out.push(slab(v.ground, 0, ground, RENDER), slab(v.ground, ground, ground + t, SLAB, overhang));
  out.push(slab(v.upper, ground + t, top, CLADDING[v.cladding]), slab(v.upper, top, top + t, SLAB, overhang));
  // The water side: glass nearly wall to wall on both floors. The ends get a narrower window.
  for (const [r, y0, y1, share] of [[v.ground, 0.15, ground - 0.25, 0.86], [v.upper, ground + t + 0.2, top - 0.25, 0.82]] as const) {
    const g = glazing(r, v.water, y0, y1, share);
    glass.push(...g.glass);
    out.push(...g.frame);
    for (const side of v.water === 'n' || v.water === 's' ? (['e', 'w'] as const) : (['n', 's'] as const)) {
      const e = glazing(r, side, y0 + 0.4, y1 - 0.3, 0.3);
      glass.push(...e.glass);
      out.push(...e.frame);
    }
  }
  // The street side: a tall slot window upstairs and the front door under a canopy.
  const front = face(v.ground, v.front);
  const door = (front.lo + front.hi) / 2 + (v.id % 2 === 0 ? 1 : -1) * (front.hi - front.lo) * 0.18;
  out.push(onFace(front, door - 0.8, door + 0.8, 0, 2.5, 0, 0.08, DOOR));
  out.push(onFace(front, door - 1.6, door + 1.6, 2.7, 2.9, 0, 1.4, SLAB));
  const g = glazing(v.ground, v.front, 0.9, 3.1, 0.12);
  const slit = g.glass.map((q) => q.translate(front.along === 'x' ? -(front.hi - front.lo) * 0.25 * (v.id % 2 === 0 ? 1 : -1) : 0, 0, front.along === 'z' ? -(front.hi - front.lo) * 0.25 * (v.id % 2 === 0 ? 1 : -1) : 0));
  glass.push(...slit);
  for (const q of g.frame) q.dispose();
  const up = face(v.upper, across(v.water));
  glass.push(onFace(up, up.lo + 0.8, up.lo + 1.6, ground + t + 0.4, top - 0.3, GLASS_OUT, GLASS_T, 0xffffff));
  // The drive: from the lot's street edge to the front wall, by the door's other side (only the north bank's lots are on a street).
  const lotFace = face(v.lot, v.front);
  const driveAt = (front.lo + front.hi) / 2 - (v.id % 2 === 0 ? 1 : -1) * (front.hi - front.lo) * 0.2;
  const [n0, n1] = [Math.min(lotFace.at, front.at), Math.max(lotFace.at, front.at)];
  if (v.front === 'n' && n1 - n0 > 0.5) {
    out.push(front.along === 'x' ? solid(3.4, 0.05, n1 - n0, driveAt, 0.025, (n0 + n1) / 2, DRIVE) : solid(n1 - n0, 0.05, 3.4, (n0 + n1) / 2, 0.025, driveAt, DRIVE));
  }
  if (v.pool) {
    const p = v.pool;
    const s = span(p);
    const rim = 0.3;
    // The teak deck round it, the coping's four sides, the tiled basin, and the water.
    out.push(slab(p, 0, 0.06, TEAK, 1));
    out.push(
      solid(s.w, poolWall, rim, s.cx, poolWall / 2, p.north + rim / 2, COPING),
      solid(s.w, poolWall, rim, s.cx, poolWall / 2, p.south - rim / 2, COPING),
      solid(rim, poolWall, s.d - rim * 2, p.west + rim / 2, poolWall / 2, s.cz, COPING),
      solid(rim, poolWall, s.d - rim * 2, p.east - rim / 2, poolWall / 2, s.cz, COPING),
      solid(s.w - rim * 2, 0.1, s.d - rim * 2, s.cx, 0.05, s.cz, TILE),
    );
    water.push(new THREE.PlaneGeometry(s.w - rim * 2, s.d - rim * 2).rotateX(-Math.PI / 2).translate(s.cx, poolWater, s.cz).toNonIndexed());
    // Two loungers on the deck, beside the pool's long side away from the water.
    const long = s.w >= s.d;
    for (const k of [-0.6, 0.6]) {
      const [lx, lz] = long ? [s.cx + k * 1.4, (v.water === 'n' ? p.south + 0.55 : p.north - 0.55)] : [(v.water === 'w' ? p.east + 0.55 : p.west - 0.55), s.cz + k * 1.4];
      out.push(long ? solid(0.65, 0.3, 1.9, lx, 0.21, lz + (v.water === 'n' ? 0.5 : -0.5), LOUNGER) : solid(1.9, 0.3, 0.65, lx + (v.water === 'w' ? 0.5 : -0.5), 0.21, lz, LOUNGER));
    }
  }
  return { solid: out, glass, water };
}

/** The hedge down one of a lot's sides (not on the islet, whose garden is a ring the footbridges land on). */
export function villaHedges(v: PilarVilla): { x: number; z: number; hx: number; hz: number }[] {
  if (PILAR_CANALS.islets.some((i) => i.west === v.lot.west && i.north === v.lot.north)) return [];
  const half = 0.3;
  const ns = v.front === 'n' || v.front === 's';
  const s = span(v.lot);
  // Short of the water's edge by a metre, and of the street edge by the same.
  // One side only, the far side from the upper floor's end (a hedge on every side cost 180k triangles on Medium).
  const far = (ns ? v.upper.west - v.ground.west : v.upper.north - v.ground.north) < 0.01;
  return ns
    ? [far ? v.lot.east - half - 0.2 : v.lot.west + half + 0.2].map((x) => ({ x, z: s.cz, hx: half, hz: s.d / 2 - 1 }))
    : [far ? v.lot.south - half - 0.2 : v.lot.north + half + 0.2].map((z) => ({ x: s.cx, z, hx: s.w / 2 - 1, hz: half }));
}

export class PilarVillasView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly hedges: FoliageView;

  constructor(shadows: boolean, private readonly reach: number, assets: AssetLibrary | null = null, lod = 1) {
    this.group.name = 'pilar-villas';
    const solids: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    const water: THREE.BufferGeometry[] = [];
    for (const v of PILAR_VILLAS) {
      const p = villaParts(v);
      solids.push(...p.solid);
      glass.push(...p.glass);
      water.push(...p.water);
    }
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      if (list.length === 0) return;
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('pilar-villas-walls', solids, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }), shadows);
    add('pilar-villas-glass', glass, new THREE.MeshStandardNodeMaterial({ color: 0x1d2a33, roughness: 0.06, metalness: 0.7 }), false);
    add('pilar-villas-pools', water, new THREE.MeshStandardNodeMaterial({ color: 0x38b4cf, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }), false);
    this.hedges = new FoliageView('pilar-villas-hedges', { shadows, lod, assets }, 0x7a11);
    for (const v of PILAR_VILLAS) for (const h of villaHedges(v)) this.hedges.hedge(h.x, h.z, h.hx, h.hz, 0, 1.3);
    this.hedges.build();
    this.group.add(this.hedges.group);
  }

  /** Shows the villas within the draw distance of their bounds. */
  update(camera: THREE.Vector3): void {
    const b = PILAR_VILLAS_BOUNDS;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.hedges.dispose();
    this.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && o.parent === this.group) m.geometry.dispose();
    });
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
