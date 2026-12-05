import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GUNBOAT, GUNBOAT_GUN, WATER_LEVEL } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The patrol gunboat (shared boat.ts GUNBOAT), built in code: there's no model of one among the assets. An 11 m
 * aluminium patrol craft in navy grey: a deep-vee hull with a fine bow, an open foredeck with the .50 cal on its
 * pintle, a console under a hard-top canopy amidships with the radar mast, rails round the deck, and twin waterjets at
 * the transom.
 *
 * Built in the hull frame marine.ts places hull models in: the keel at y = 0, bow along -Z, +X to starboard. The gun is
 * its own small tree: `deck-gun-yaw` turns about Y at the pintle, `deck-gun-pitch` under it elevates the gun; marine.ts
 * turns them to the gunner's aim. Everything shares one vertex-coloured material.
 */

const GREY = 0x5d676d;
const GREY_LIGHT = 0x7b858a;
const BOTTOM = 0x2a2e30;
const DECK = 0x474f53;
const DARK = 0x1f2224;
const GLASS = 0x1c2a33;
const GUNMETAL = 0x303436;

/** The waterline over the keel, and the deck's height over the keel. */
export const GUNBOAT_WATERLINE = WATER_LEVEL - GUNBOAT.keel;
export const GUNBOAT_DECK = GUNBOAT_WATERLINE + 0.45;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** The hull's half-beam at the deck at `z` (bow at -halfLength). */
export function gunboatBeam(z: number): number {
  const L = GUNBOAT.halfLength;
  const B = GUNBOAT.halfWidth;
  const t = (z + L) / 3.6;
  return t >= 1 ? B : Math.max(0.08, B * Math.sin((Math.max(0, t) * Math.PI) / 2));
}

/** The hull's sides and bottom, lofted through sections from the transom to the stem. */
function hullGeometry(): THREE.BufferGeometry {
  const L = GUNBOAT.halfLength;
  const zs: number[] = [];
  for (let z = -L; z < L; z += 0.4) zs.push(z);
  zs.push(L);
  // Each row: share of the deck's half-beam, height over the keel, paint.
  const W = GUNBOAT_WATERLINE;
  const rows: [number, number, number][] = [
    [1, GUNBOAT_DECK + 0.05, GREY],
    [0.97, W + 0.05, GREY],
    [0.97, W + 0.05, BOTTOM],
    [0.82, W * 0.45, BOTTOM],
    [0, 0, BOTTOM],
  ];
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  for (const side of [-1, 1]) {
    const base = pos.length / 3;
    for (const z of zs) {
      const b = gunboatBeam(z);
      // The bow's forefoot rises: the keel comes up toward the stem.
      const lift = Math.max(0, (-z - (L - 2)) / 2) * W * 0.8;
      for (const [k, y, color] of rows) {
        pos.push(side * b * k, k === 0 ? lift : Math.max(y, lift * (1 - k) + y * k), z);
        c.setHex(color, THREE.SRGBColorSpace);
        col.push(c.r, c.g, c.b);
      }
    }
    const R = rows.length;
    for (let i = 0; i + 1 < zs.length; i++) {
      for (let r = 0; r + 1 < R; r++) {
        if (rows[r]![1] === rows[r + 1]![1] && rows[r]![0] === rows[r + 1]![0]) continue;
        const a = base + i * R + r;
        const b = a + R;
        if (side > 0) idx.push(a, b, a + 1, b, b + 1, a + 1);
        else idx.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  flat.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(flat.getAttribute('position').count * 2), 2));
  return flat;
}

/** The deck: the hull's outline at deck height, and the transom closing the stern. */
function deckParts(): THREE.BufferGeometry[] {
  const L = GUNBOAT.halfLength;
  const zs: number[] = [];
  for (let z = -L; z <= L + 1e-6; z += 0.4) zs.push(Math.min(z, L));
  const outline = [...zs.map((z) => new THREE.Vector2(gunboatBeam(z), z)), ...[...zs].reverse().map((z) => new THREE.Vector2(-gunboatBeam(z), z))];
  // Shape in (x, z), turned flat facing up (rotateX(+90°) sends shape y to world z, facing down; so mirror z first).
  const shape = new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.y)));
  const deck = new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, GUNBOAT_DECK, 0);
  const flat = paint(deck.toNonIndexed(), DECK);
  deck.dispose();
  const B = GUNBOAT.halfWidth;
  return [flat, solid(B * 2, GUNBOAT_DECK + 0.05, 0.08, 0, (GUNBOAT_DECK + 0.05) / 2, L, GREY)];
}

/** Rails along both sides from the bow to the stern, on stanchions. */
function railParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const L = GUNBOAT.halfLength;
  const top = GUNBOAT_DECK + 0.85;
  for (const side of [-1, 1]) {
    for (let z = -L + 0.6; z < L - 0.2; z += 0.8) {
      const z1 = Math.min(z + 0.8, L - 0.2);
      const [x0, x1] = [side * (gunboatBeam(z) - 0.06), side * (gunboatBeam(z1) - 0.06)];
      const len = Math.hypot(x1 - x0, z1 - z);
      out.push(paint(new THREE.BoxGeometry(0.035, 0.035, len).rotateY(Math.atan2(x1 - x0, z1 - z)).translate((x0 + x1) / 2, top, (z + z1) / 2).toNonIndexed(), GREY_LIGHT));
      out.push(solid(0.035, 0.85, 0.035, x0, GUNBOAT_DECK + 0.425, z, GREY_LIGHT));
    }
  }
  return out;
}

/** The console under its hard-top canopy, the windscreen, the radar mast and the waterjets. */
function cabinParts(): THREE.BufferGeometry[] {
  const D = GUNBOAT_DECK;
  const L = GUNBOAT.halfLength;
  const out: THREE.BufferGeometry[] = [
    // The console, the wheel and the windscreen over it.
    solid(1.6, 1.05, 0.7, 0, D + 0.525, -0.35, GREY_LIGHT),
    solid(1.6, 0.55, 0.06, 0, D + 1.35, -0.68, GLASS),
    solid(0.36, 0.36, 0.05, 0, D + 1.2, 0.05, DARK),
    // The canopy on four posts.
    solid(2.3, 0.08, 2.6, 0, D + 2.35, 0.4, GREY),
  ];
  for (const [x, z] of [[-1.05, -0.8], [1.05, -0.8], [-1.05, 1.6], [1.05, 1.6]] as const) out.push(solid(0.07, 2.3, 0.07, x, D + 1.15, z, GREY_LIGHT));
  // The radar mast on the canopy, its scanner and a light on top.
  out.push(solid(0.1, 1.2, 0.1, 0, D + 2.95, 0.9, GREY_LIGHT), solid(1.1, 0.12, 0.25, 0, D + 3.4, 0.9, DARK), solid(0.12, 0.12, 0.12, 0, D + 3.6, 0.9, 0xe8e2c8));
  // Life raft canister and the engine hatch aft, and the twin waterjets under the transom.
  out.push(paint(new THREE.CylinderGeometry(0.28, 0.28, 1.1, 10).rotateZ(Math.PI / 2).translate(0, D + 0.3, 2.7).toNonIndexed(), 0xd6d2c4));
  out.push(solid(1.8, 0.12, 1.4, 0, D + 0.06, 4.1, DECK));
  for (const x of [-0.6, 0.6]) out.push(paint(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 10).rotateX(Math.PI / 2).translate(x, GUNBOAT_WATERLINE - 0.1, L + 0.2).toNonIndexed(), DARK));
  return out;
}

/** The .50 cal's pedestal on the foredeck (fixed), up to the pintle. */
function pedestalParts(): THREE.BufferGeometry[] {
  const P = GUNBOAT_GUN.pivot;
  const pivotY = P.up + GUNBOAT_WATERLINE;
  return [paint(new THREE.CylinderGeometry(0.09, 0.14, pivotY - GUNBOAT_DECK - 0.1, 10).translate(0, (pivotY + GUNBOAT_DECK - 0.1) / 2, -P.forward).toNonIndexed(), GUNMETAL)];
}

/** The gun itself about its pintle (the origin): receiver, barrel with its flash hider, ammo can, spade grips, shield. */
export function gunParts(): THREE.BufferGeometry[] {
  const len = GUNBOAT_GUN.barrel;
  return [
    solid(0.2, 0.24, 0.85, 0, 0.05, 0.12, GUNMETAL),
    paint(new THREE.CylinderGeometry(0.035, 0.035, len - 0.3, 8).rotateX(Math.PI / 2).translate(0, 0.08, -(len - 0.3) / 2 - 0.3).toNonIndexed(), DARK),
    paint(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0.08, -len + 0.08).toNonIndexed(), DARK),
    solid(0.18, 0.2, 0.32, -0.21, -0.02, 0.1, 0x4f5a3c),
    solid(0.26, 0.06, 0.05, 0, 0.0, 0.58, DARK),
    solid(0.04, 0.14, 0.04, -0.12, -0.05, 0.6, DARK),
    solid(0.04, 0.14, 0.04, 0.12, -0.05, 0.6, DARK),
    // The gun shield, a curved plate approximated flat, ahead of the receiver.
    solid(0.85, 0.55, 0.03, 0, 0.12, -0.35, GREY),
  ];
}

/** The whole gunboat as a hull model: the static hull in one mesh, the gun's yaw and pitch nodes under the pintle. */
export function buildGunboatModel(material: THREE.Material): THREE.Group {
  const root = new THREE.Group();
  root.name = 'gunboat';
  const parts = [hullGeometry(), ...deckParts(), ...railParts(), ...cabinParts(), ...pedestalParts()];
  const hull = new THREE.Mesh(mergeGeometries(parts, false)!, material);
  for (const p of parts) p.dispose();
  hull.name = 'gunboat-hull';
  root.add(hull);
  const yaw = new THREE.Group();
  yaw.name = 'deck-gun-yaw';
  yaw.position.set(GUNBOAT_GUN.pivot.right, GUNBOAT_GUN.pivot.up + GUNBOAT_WATERLINE, -GUNBOAT_GUN.pivot.forward);
  const pitch = new THREE.Group();
  pitch.name = 'deck-gun-pitch';
  yaw.add(pitch);
  const g = gunParts();
  const gun = new THREE.Mesh(mergeGeometries(g, false)!, material);
  for (const p of g) p.dispose();
  gun.name = 'deck-gun';
  pitch.add(gun);
  root.add(yaw);
  return root;
}

/** The gunboat's material: vertex colours, a painted metal finish. */
export const gunboatMaterial = (): THREE.Material => new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.3 });

/** Turns a gunboat model's deck gun to `aim` (relative yaw, left positive; pitch up positive), or dead ahead. */
export function aimGunboatGun(model: THREE.Object3D, aim: { yaw: number; pitch: number } | null): void {
  const yaw = model.getObjectByName('deck-gun-yaw');
  const pitch = model.getObjectByName('deck-gun-pitch');
  if (!yaw || !pitch) return;
  yaw.rotation.y = aim?.yaw ?? 0;
  pitch.rotation.x = aim?.pitch ?? 0;
}
