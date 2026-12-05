import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SHIPPING_CONTAINER, CONTAINER_STACKS, craneBoxes, NAVAL_PORT, PORT_BLOCKS, PORT_CRANES, PORT_HELIPAD, type PortBlock } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The naval port on Cayo Hierro (shared world/naval-port.ts has the plan and colliders): the warehouses and the
 * headquarters, the two gantry cranes over the battleship's berth, the container yard, the helipad and the bollards
 * along the quays. The island's paving and seawall come with every land (block-view.ts).
 *
 * One draw for the lot (vertex colours on one material) and one for the helipad's paint, hidden past the draw
 * distance so the port costs nothing from the mainland.
 */

const WAREHOUSE = 0x8e9692;
const WAREHOUSE_ROOF = 0x6d7774;
const HQ = 0xc9c5b8;
const GLASS = 0x2d3d48;
const TRIM = 0x3a3f42;
const CRANE = 0xd8b42a;
const CRANE_DARK = 0x40413f;
const BOLLARD = 0x2b2d2e;
/** Container paints, faded the way boxes go in the sun. */
export const CONTAINER_COLOURS: readonly number[] = [0x8a3324, 0x2f5d7c, 0x3e6b3f, 0xb07a2a, 0x6c6f73, 0x7a2f4f, 0x2b4a63, 0xa34d2a];

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/** A warehouse or the headquarters: its walls (the collider), roof trim, and doors or window bands drawn on the faces. */
export function blockParts(b: PortBlock): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const [w, d] = [b.east - b.west, b.south - b.north];
  const [cx, cz] = [(b.west + b.east) / 2, (b.north + b.south) / 2];
  const hq = b.name === 'headquarters';
  out.push(solid(w, b.height, d, cx, b.height / 2, cz, hq ? HQ : WAREHOUSE));
  out.push(solid(w + 0.4, 0.6, d + 0.4, cx, b.height + 0.3, cz, hq ? TRIM : WAREHOUSE_ROOF));
  if (hq) {
    // Window bands round all four faces, one a storey, and a mast on the roof.
    for (let y = 2; y < b.height - 1; y += 3.6) {
      out.push(solid(w + 0.1, 1.5, 0.1, cx, y + 0.9, b.south + 0.02, GLASS), solid(w + 0.1, 1.5, 0.1, cx, y + 0.9, b.north - 0.02, GLASS));
      out.push(solid(0.1, 1.5, d + 0.1, b.west - 0.02, y + 0.9, cz, GLASS), solid(0.1, 1.5, d + 0.1, b.east + 0.02, y + 0.9, cz, GLASS));
    }
    out.push(solid(0.3, 12, 0.3, b.east - 4, b.height + 6, b.north + 4, TRIM));
  } else {
    // Roller doors along the south face, and the roof's ribs.
    for (let x = b.west + 8; x < b.east - 4; x += 16) out.push(solid(8, 6, 0.12, x + 2, 3, b.south + 0.06, TRIM));
    for (let x = b.west + 4; x < b.east; x += 6) out.push(solid(0.2, 0.25, d, x, b.height + 0.7, cz, WAREHOUSE_ROOF));
  }
  return out;
}

/** One gantry crane: its legs and portal beams (the colliders), the boom out over the berth, the cab and the A-frame. */
export function craneParts(x: number): THREE.BufferGeometry[] {
  const C = PORT_CRANES;
  const out = craneBoxes(x).map((b) => solid(b.hx * 2, b.hy * 2, b.hz * 2, b.x, b.y, b.z, CRANE));
  const top = C.height + C.beam;
  // Cross girders between the portal beams, the boom (from behind the landside legs out over the water) and its cab.
  for (const dx of [-C.gauge / 2, C.gauge / 2]) out.push(solid(C.leg, C.beam, C.water - C.land, x + dx, C.height + C.beam / 2, (C.land + C.water) / 2, CRANE));
  const [b0, b1] = [C.land - 12, C.water + C.outreach];
  out.push(solid(4, 2.4, b1 - b0, x, top + 1.2, (b0 + b1) / 2, CRANE));
  out.push(solid(3.2, 3, 3.6, x, top - 1.6, C.water + 6, CRANE_DARK));
  // The A-frame over the waterside legs and the stays down to the boom's tip and tail.
  const apex = top + 16;
  out.push(solid(1, apex - top, 1, x, (top + apex) / 2, C.water, CRANE));
  for (const [z, len] of [[b1, b1 - C.water], [b0, C.water - b0]] as const) {
    const rise = apex - top - 2.4;
    const stay = new THREE.BoxGeometry(0.35, 0.35, Math.hypot(len, rise)).rotateX(Math.atan2(rise, len) * Math.sign(z - C.water)).translate(x, top + 2.4 + rise / 2, (z + C.water) / 2);
    out.push(paint(stay.toNonIndexed(), CRANE_DARK));
  }
  // The counterweight behind the landside legs.
  out.push(solid(5, 4, 6, x, top + 0.4, b0 + 3, CRANE_DARK));
  return out;
}

/** Every container, stack by stack: a box with its door end darker. */
export function containerParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const { length: L, width: W, height: H } = SHIPPING_CONTAINER;
  CONTAINER_STACKS.forEach((s, i) => {
    for (let t = 0; t < s.tiers; t++) {
      const color = CONTAINER_COLOURS[(i * 5 + t * 3) % CONTAINER_COLOURS.length]!;
      out.push(solid(L - 0.04, H - 0.04, W - 0.04, s.x, t * H + H / 2, s.z, color));
      out.push(solid(0.06, H - 0.3, W - 0.3, s.x + L / 2, t * H + H / 2, s.z, TRIM));
    }
  });
  return out;
}

/** Bollards along the south quay (the battleship's lines) and the east quay (the patrol boats'). */
export function bollardParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const P = NAVAL_PORT;
  for (let x = P.west + 10; x < P.east - 5; x += 15) out.push(solid(0.5, 0.7, 0.5, x, 0.35, P.south - 1, BOLLARD));
  for (let z = P.north + 10; z < P.south - 5; z += 12) out.push(solid(0.5, 0.7, 0.5, P.east - 1, 0.35, z, BOLLARD));
  return out;
}

/** The helipad's paint: a white ring and an H, flat on the paving. */
export function helipadPaint(): THREE.BufferGeometry {
  const H = PORT_HELIPAD;
  const y = 0.035;
  const parts = [
    new THREE.RingGeometry(H.r - 0.6, H.r, 48).rotateX(-Math.PI / 2).translate(H.x, y, H.z),
    new THREE.PlaneGeometry(0.9, 6).rotateX(-Math.PI / 2).translate(H.x - 1.8, y, H.z),
    new THREE.PlaneGeometry(0.9, 6).rotateX(-Math.PI / 2).translate(H.x + 1.8, y, H.z),
    new THREE.PlaneGeometry(2.7, 0.9).rotateX(-Math.PI / 2).translate(H.x, y, H.z),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  const merged = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return merged;
}

/** The port's bounds on the ground, for the draw range (the cranes' booms reach out over the berth). */
const REACH_BOUNDS = { west: NAVAL_PORT.west, east: NAVAL_PORT.east, north: NAVAL_PORT.north, south: PORT_CRANES.water + PORT_CRANES.outreach };

export class NavalPortView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` (measured to the port's nearest edge). */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'naval-port';
    const parts = [...PORT_BLOCKS.flatMap(blockParts), ...PORT_CRANES.xs.flatMap(craneParts), ...containerParts(), ...bollardParts()];
    const port = new THREE.Mesh(mergeGeometries(parts, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 }));
    for (const p of parts) p.dispose();
    port.name = 'naval-port-structures';
    port.castShadow = shadows;
    port.receiveShadow = true;
    this.group.add(port);
    this.materials.push(port.material as THREE.Material);
    const paintMaterial = new THREE.MeshStandardNodeMaterial({ color: 0xf0efe8, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
    const pad = new THREE.Mesh(helipadPaint(), paintMaterial);
    pad.name = 'naval-port-helipad';
    pad.receiveShadow = true;
    this.group.add(pad);
    this.materials.push(paintMaterial);
  }

  update(camera: THREE.Vector3): void {
    const B = REACH_BOUNDS;
    const dx = Math.max(B.west - camera.x, 0, camera.x - B.east);
    const dz = Math.max(B.north - camera.z, 0, camera.z - B.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    this.group.removeFromParent();
  }
}
