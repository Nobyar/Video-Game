import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AIRPORT_APRON_Z, AIRPORT_RUNWAY } from '@game/shared';
import { AIRPORT_TAXIWAYS } from './block-view';
import { paint } from './rental-shack-view';

/**
 * The airport's airfield lighting and windsock (the runway's paint is block-view.ts): white edge lights down both sides
 * of the runway, a bar of green threshold lights across each end, blue edge lights along the taxiways, a PAPI (four
 * glide-slope boxes) on the north side of each touchdown zone, and an orange and white windsock on its mast between the
 * runway and the apron. Fixtures are one vertex-coloured mesh and their lenses a second (unlit, so they read as lit by
 * day as at night); two draws, hidden past the draw distance. Scenery only: a fixture is a hand's height, and the
 * windsock's mast is too thin to collide (like the tower's mast).
 */
const R = AIRPORT_RUNWAY;
const NORTH = R.z - R.width / 2;
const SOUTH = R.z + R.width / 2;
/** Runway edge lights: this far out from the paving's edge (m) and this far apart along it. */
const EDGE_OUT = 1.5;
const EDGE_STEP = 60;
/** Threshold lights: this far apart across each end. */
const THRESHOLD_STEP = 3;
/** Taxiway edge lights: this far apart along each side. */
const TAXI_STEP = 6;
/** The PAPIs: this far in from each threshold, and this far north of the runway's edge. */
const PAPI_IN = 300;
const PAPI_OUT = 15;
/** The windsock's mast: where it stands (north of the runway, between the taxiways) and how tall it is. */
export const WINDSOCK = { x: 540, z: NORTH - 12, mast: 6, sock: 3.6 } as const;

const STEEL = 0x6f7377;
const YELLOW = 0xd9b63a;
const WHITE_LENS = 0xfff6e0;
const GREEN_LENS = 0x3cff7a;
const BLUE_LENS = 0x3c7dff;
const RED_LENS = 0xff3b30;
const ORANGE = 0xe8661c;
const SOCK_WHITE = 0xf2f2ec;

export type LightColour = 'white' | 'green' | 'blue' | 'red';
const LENS: Record<LightColour, number> = { white: WHITE_LENS, green: GREEN_LENS, blue: BLUE_LENS, red: RED_LENS };

/** One light on the ground: where it is and what colour it shows. */
export interface AirfieldLight {
  x: number;
  z: number;
  colour: LightColour;
}

/** Every in-ground light, in a fixed order: runway edges, thresholds, taxiway edges. */
export function airfieldLights(): AirfieldLight[] {
  const out: AirfieldLight[] = [];
  for (let x = R.west; x <= R.east + 1e-6; x += (R.east - R.west) / Math.round((R.east - R.west) / EDGE_STEP)) {
    // Not across a taxiway's mouth on the north side (it would stand where aircraft turn on).
    if (AIRPORT_TAXIWAYS.xs.every((t) => Math.abs(x - t) > AIRPORT_TAXIWAYS.width / 2 + 1)) out.push({ x, z: NORTH - EDGE_OUT, colour: 'white' });
    out.push({ x, z: SOUTH + EDGE_OUT, colour: 'white' });
  }
  for (const x of [R.west - EDGE_OUT, R.east + EDGE_OUT]) {
    for (let z = NORTH; z <= SOUTH + 1e-6; z += R.width / Math.round(R.width / THRESHOLD_STEP)) out.push({ x, z, colour: 'green' });
  }
  for (const tx of AIRPORT_TAXIWAYS.xs) {
    // From the apron road's south kerb to the runway's edge lights, either side.
    for (let z = AIRPORT_APRON_Z + 8; z < NORTH - EDGE_OUT - 2; z += TAXI_STEP) {
      for (const side of [-1, 1]) out.push({ x: tx + side * (AIRPORT_TAXIWAYS.width / 2 + 0.8), z, colour: 'blue' });
    }
  }
  return out;
}

/** The PAPI boxes: four in a row across each touchdown zone's north side; seen on the glide slope, two white, two red. */
export function papiLights(): AirfieldLight[] {
  const out: AirfieldLight[] = [];
  for (const x of [R.west + PAPI_IN, R.east - PAPI_IN]) {
    for (let k = 0; k < 4; k++) out.push({ x, z: NORTH - PAPI_OUT - k * 9, colour: k < 2 ? 'white' : 'red' });
  }
  return out;
}

const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);

/** The fixtures and the windsock (vertex-coloured, non-indexed), and the lenses. */
export function airfieldParts(): { fixtures: THREE.BufferGeometry[]; lenses: THREE.BufferGeometry[] } {
  const fixtures: THREE.BufferGeometry[] = [];
  const lenses: THREE.BufferGeometry[] = [];
  for (const l of airfieldLights()) {
    fixtures.push(solid(new THREE.CylinderGeometry(0.09, 0.12, 0.3, 6).translate(l.x, 0.15, l.z), l.colour === 'blue' ? STEEL : YELLOW));
    lenses.push(solid(new THREE.CylinderGeometry(0.1, 0.1, 0.12, 6).translate(l.x, 0.36, l.z), LENS[l.colour]));
  }
  for (const l of papiLights()) {
    // A box on two legs, its lens facing the approach (both ways: a PAPI per end, faced along the runway).
    fixtures.push(solid(new THREE.BoxGeometry(1.2, 0.5, 0.8).translate(l.x, 0.75, l.z), SOCK_WHITE));
    for (const dx of [-0.45, 0.45]) fixtures.push(solid(new THREE.BoxGeometry(0.08, 0.5, 0.08).translate(l.x + dx, 0.25, l.z), STEEL));
    for (const side of [-1, 1]) lenses.push(solid(new THREE.CircleGeometry(0.18, 10).rotateY((side * Math.PI) / 2).translate(l.x + side * 0.61, 0.78, l.z), LENS[l.colour]));
  }
  // The windsock: a mast with a stay ring, and a cone in five orange and white bands streaming east.
  const w = WINDSOCK;
  fixtures.push(solid(new THREE.CylinderGeometry(0.06, 0.09, w.mast, 6).translate(w.x, w.mast / 2, w.z), STEEL));
  fixtures.push(solid(new THREE.TorusGeometry(0.42, 0.03, 4, 10).rotateY(Math.PI / 2).translate(w.x + 0.05, w.mast - 0.2, w.z), STEEL));
  for (let k = 0; k < 5; k++) {
    const [r0, r1] = [0.42 - k * 0.06, 0.42 - (k + 1) * 0.06];
    const len = w.sock / 5;
    // Drooping a little towards the tail, as in a moderate breeze.
    const g = new THREE.CylinderGeometry(r1, r0, len, 10, 1, true).rotateZ(Math.PI / 2 + 0.12).translate(w.x + 0.1 + (k + 0.5) * len, w.mast - 0.2 - (k + 0.5) * len * 0.12, w.z);
    fixtures.push(solid(g, k % 2 ? SOCK_WHITE : ORANGE));
  }
  return { fixtures, lenses };
}

export class AirportLightsView {
  readonly group = new THREE.Group();
  private readonly fixtureMaterial = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide });
  private readonly lensMaterial = new THREE.MeshBasicNodeMaterial({ vertexColors: true });
  private readonly reach: number;
  /** Frames drawn wherever the camera is once built, so it's on the GPU from the start (as tunnel-view.ts). */
  private warm = 3;

  /** Hidden once the camera is `drawDistance` from the runway's plan (with its taxiways). */
  constructor(drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'airport-lights';
    const { fixtures, lenses } = airfieldParts();
    for (const [parts, material, name] of [[fixtures, this.fixtureMaterial, 'airfield-fixtures'], [lenses, this.lensMaterial, 'airfield-lenses']] as const) {
      const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, material);
      for (const p of parts) p.dispose();
      mesh.name = name;
      this.group.add(mesh);
    }
  }

  update(camera: THREE.Vector3): void {
    if (this.warm > 0) {
      this.warm--;
      this.group.visible = true;
      return;
    }
    const dx = Math.max(R.west - EDGE_OUT - camera.x, 0, camera.x - R.east - EDGE_OUT);
    const dz = Math.max(AIRPORT_APRON_Z - camera.z, 0, camera.z - SOUTH - EDGE_OUT);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.fixtureMaterial.dispose();
    this.lensMaterial.dispose();
    this.group.removeFromParent();
  }
}
