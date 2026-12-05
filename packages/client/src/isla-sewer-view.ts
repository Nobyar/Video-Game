import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_SEWER_BOUNDS, SEWER_CEILING, SEWER_CHANNEL, SEWER_CUT, SEWER_FLOOR, SEWER_PARAPET, SEWER_RUNS, SEWER_WALL, sewerParts, sewerSection } from '@game/shared';
import { solid } from './isla-restaurants-view';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's storm drain (shared world/isla-sewer.ts): the mouth's open cut with its stair, parapets and bollards, the
 * headwall over the portal, and the sewer under the ground, its walls, ceiling and floor with a wet channel down the
 * middle, a row of caged lamps on the ceiling and a grated outfall in the end wall.
 *
 * The concrete is one vertex-coloured mesh and the lamps a second (unlit): two draws, hidden past the draw distance.
 * Under the roof the colours are dimmed, as in the Mudshark Tunnel (tunnel-view.ts): no tier lights the inside by itself
 * (the sun has no shadows on Low), so the dimming stands in for the roof's shade. The island's grass is open over the
 * cut (beach-shore.ts isleParts), and drawn over the roof everywhere else.
 */
const CONCRETE = 0xb9b6ad;
const STAIN = 0x8f8b80;
const FLOOR = 0x7d7a72;
const CHANNEL = 0x34423a;
const IRON = 0x2b2b2b;
const BOLLARD = 0xd9b43a;
const LAMP = 0xfff0cf;
/** How much of the daylight is left under the roof. */
const SHADE = 0.45;
/** The ceiling lamps' spacing along the runs. */
const LAMP_EVERY = 6;

const dim = (color: number, shade: number): number => new THREE.Color(color).multiplyScalar(shade).getHex();

/** A box from its two corners, painted. */
function block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): THREE.BufferGeometry {
  return solid(x1 - x0, y1 - y0, z1 - z0, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, color);
}

/** The drain's concrete, iron and water, and its lamps. */
export function sewerGeometry(): { body: THREE.BufferGeometry[]; lamps: THREE.BufferGeometry[] } {
  const body: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const shadeAt = (x: number, z: number): number => (sewerSection(x, z) === 'covered' ? SHADE : 1);
  for (const p of sewerParts()) {
    const [x0, x1, y0, y1, z0, z1] = [p.x - p.hx, p.x + p.hx, p.y - p.hy, p.y + p.hy, p.z - p.hz, p.z + p.hz];
    switch (p.kind) {
      // The roof and aprons are under the grass: only the ceiling (the roof's underside over the runs) shows.
      case 'apron':
        break;
      case 'roof':
        for (const r of SEWER_RUNS) {
          const [w, e, n, s] = [Math.max(x0, r.west), Math.min(x1, r.east), Math.max(z0, r.north), Math.min(z1, r.south)];
          if (e - w > 0.01 && s - n > 0.01) body.push(block(w, e, SEWER_CEILING, SEWER_CEILING + 0.05, n, s, dim(CONCRETE, SHADE * 0.8)));
        }
        break;
      case 'floor':
        body.push(block(x0, x1, y0, y1, z0, z1, dim(FLOOR, shadeAt(p.x, p.z))));
        break;
      case 'bollard':
        body.push(block(x0, x1, y0, y1 - 0.12, z0, z1, BOLLARD), block(x0, x1, y1 - 0.12, y1, z0, z1, IRON));
        break;
      default:
        body.push(block(x0, x1, y0, y1, z0, z1, dim(p.kind === 'step' ? STAIN : CONCRETE, shadeAt(p.x, p.z))));
    }
  }
  // A coping along the cut's parapets, and a dark stain line where water has stood on the walls.
  const C = SEWER_CUT;
  for (const z of [C.north - SEWER_WALL, C.south]) body.push(block(C.west - 0.05, C.east, SEWER_PARAPET, SEWER_PARAPET + 0.08, z - 0.05, z + SEWER_WALL + 0.05, STAIN));
  // The wet channel down the middle of the floor: from the stair's foot along the cut and the first run, then down the second.
  const [A, B] = [SEWER_RUNS[0]!, SEWER_RUNS[1]!];
  const half = SEWER_CHANNEL / 2;
  const [az, bx] = [(A.north + A.south) / 2, (B.west + B.east) / 2];
  const wet = (x0: number, x1: number, z0: number, z1: number): void => void body.push(block(x0, x1, SEWER_FLOOR, SEWER_FLOOR + 0.012, z0, z1, dim(CHANNEL, shadeAt((x0 + x1) / 2, (z0 + z1) / 2))));
  wet(C.east - 3, C.east, az - half, az + half);
  wet(A.west, bx + half, az - half, az + half);
  wet(bx - half, bx + half, az + half, B.south);
  // The tide line along the runs' walls.
  for (const r of SEWER_RUNS) {
    const along = r.east - r.west > r.south - r.north;
    const band = (a0: number, a1: number, b0: number, b1: number): void => void body.push(block(a0, a1, SEWER_FLOOR, SEWER_FLOOR + 0.5, b0, b1, dim(STAIN, SHADE)));
    if (along) for (const z of [r.north, r.south - 0.01]) band(r.west, r.east, z, z + 0.01);
    else for (const x of [r.west, r.east - 0.01]) band(x, x + 0.01, r.north, r.south);
  }
  // The grated outfall in the end wall: a dark mouth behind iron bars.
  const end = B.south;
  body.push(block(bx - 0.9, bx + 0.9, SEWER_FLOOR + 0.05, SEWER_FLOOR + 1.5, end - 0.02, end - 0.01, 0x111311));
  for (let i = 0; i <= 8; i++) {
    const x = bx - 0.9 + (i * 1.8) / 8;
    body.push(block(x - 0.025, x + 0.025, SEWER_FLOOR + 0.05, SEWER_FLOOR + 1.5, end - 0.08, end - 0.03, IRON));
  }
  for (const y of [SEWER_FLOOR + 0.05, SEWER_FLOOR + 0.78, SEWER_FLOOR + 1.5]) body.push(block(bx - 0.95, bx + 0.95, y - 0.04, y + 0.04, end - 0.09, end - 0.02, IRON));
  // A drain pipe along the east wall of the second run, on brackets.
  for (let z = B.north + 2; z < B.south - 1; z += 4) body.push(block(B.east - 0.3, B.east, SEWER_CEILING - 0.75, SEWER_CEILING - 0.65, z - 0.05, z + 0.05, dim(IRON, SHADE)));
  body.push(block(B.east - 0.28, B.east - 0.08, SEWER_CEILING - 0.65, SEWER_CEILING - 0.45, B.north + 0.5, B.south - 0.5, dim(0x5b6b66, SHADE)));
  // The portal: a frame round the opening under the headwall.
  const px = C.east;
  body.push(block(px - 0.15, px, SEWER_CEILING - 0.3, SEWER_CEILING, C.north, C.south, CONCRETE));
  // Caged lamps down the middle of the ceiling.
  const lamp = (x: number, z: number): void => {
    lamps.push(paint(new THREE.BoxGeometry(0.5, 0.08, 0.18).toNonIndexed().translate(x, SEWER_CEILING - 0.05, z), LAMP));
    body.push(block(x - 0.3, x + 0.3, SEWER_CEILING - 0.12, SEWER_CEILING - 0.1, z - 0.12, z + 0.12, dim(IRON, SHADE)));
  };
  for (let x = A.west + 3; x < B.west; x += LAMP_EVERY) lamp(x, az);
  for (let z = az; z < B.south - 1; z += LAMP_EVERY) lamp(bx, z);
  return { body, lamps };
}

export class IslaSewerView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-sewer';
    const { body, lamps } = sewerGeometry();
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-sewer-body', body, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9 }), shadows);
    add('isla-sewer-lamps', lamps, new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_SEWER_BOUNDS;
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
