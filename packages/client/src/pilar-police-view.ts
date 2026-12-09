import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PILAR_POLICE_LOT, POLICE_BAY, POLICE_FLAG_HEIGHT, POLICE_FLAGS, POLICE_LOBBY, POLICE_SIGN, POLICE_STATION, POLICE_YARD } from '@game/shared';
import { canvasTexture, fitText, paint } from './rental-shack-view';
import { disc, solid } from './isla-restaurants-view';

/**
 * Cayo Pilar's police station (shared world/pilar-police.ts): a two-storey civic block in white stucco with a navy band
 * at the floor line and ribbon windows, a tall glazed lobby under a navy fascia with POLICE in white, the blue lamp by
 * the doors, three flags and the station's sign on the forecourt, roller doors and a back door into the walled yard,
 * painted bays, and a radio mast and plant on the roof. The parked cruisers are real cars, drawn with the others.
 *
 * Draws: the solids (vertex-coloured), the glass, the lettering and sign (one canvas), the flags (one canvas), the blue
 * lamp (unlit). Hidden past the draw distance.
 */

const STUCCO = 0xf2eee6;
const NAVY = 0x1d2f52;
const GLASS_FRAME = 0x2b2f35;
const CONCRETE = 0xc9c4ba;
const ASPHALT = 0x3a3b3d;
const PAINT = 0xf4f1e8;
const STEEL = 0x8d9399;
const DARK = 0x24272b;
const WINDOW = 0x2e3b48;

export interface PoliceParts {
  body: THREE.BufferGeometry[];
  glass: THREE.BufferGeometry[];
  signs: THREE.BufferGeometry[];
  flags: THREE.BufferGeometry[];
  lamp: THREE.BufferGeometry[];
}

/** A quad facing +z of size w x h, its UVs over the rectangle (u0, v0)..(u1, v1) of a texture atlas. */
function quad(w: number, h: number, u0: number, v0: number, u1: number, v1: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);
  return g.toNonIndexed();
}

export function policeParts(): PoliceParts {
  const body: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const signs: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const lamp: THREE.BufferGeometry[] = [];
  const L = PILAR_POLICE_LOT;
  const S = POLICE_STATION;
  const B = POLICE_LOBBY;
  const Y = POLICE_YARD;
  const w = S.east - S.west;
  const d = S.south - S.north;
  const cx = (S.west + S.east) / 2;
  const cz = (S.north + S.south) / 2;

  // Ground: the forecourt's concrete, the yard's asphalt and its bay lines.
  body.push(solid(L.east - L.west, 0.08, S.north - L.north, (L.west + L.east) / 2, 0.04, (L.north + S.north) / 2, CONCRETE));
  body.push(solid(Y.east - Y.west, 0.08, Y.south - Y.north, (Y.west + Y.east) / 2, 0.04, (Y.north + Y.south) / 2, ASPHALT));
  for (let i = 0; i <= POLICE_BAY.count; i++) {
    const x = Y.west + 4 + POLICE_BAY.width * i;
    body.push(solid(0.12, 0.01, 5.4, x, 0.085, Y.north + 4.2, PAINT));
  }

  // The body: stucco, a plinth, the navy band at the floor line and the parapet's cap.
  body.push(solid(w, S.height, d, cx, S.height / 2, cz, STUCCO));
  body.push(solid(w + 0.12, 0.5, d + 0.12, cx, 0.25, cz, CONCRETE));
  body.push(solid(w + 0.1, 0.45, d + 0.1, cx, S.storey, cz, NAVY));
  body.push(solid(w + 0.3, 0.2, d + 0.3, cx, S.height + 0.1, cz, CONCRETE));

  // Ribbon windows on each floor, on all four faces (the lobby covers the front's middle), proud of the wall by a hair.
  for (const floor of [0, 1]) {
    const y0 = 1.1 + floor * S.storey;
    const y1 = y0 + 1.9;
    const y = (y0 + y1) / 2;
    const h = y1 - y0;
    for (const [x0, x1] of [[S.west + 1.5, B.x - B.width / 2 - 1], [B.x + B.width / 2 + 1, S.east - 1.5]] as const) {
      for (let x = x0; x + 2.2 <= x1 + 1e-6; x += 2.6) {
        glass.push(new THREE.BoxGeometry(2.2, h, 0.06).translate(x + 1.1, y, S.north - 0.02));
        glass.push(new THREE.BoxGeometry(2.2, h, 0.06).translate(x + 1.1, y, S.south + 0.02));
      }
    }
    for (let x = B.x - B.width / 2; x + 2.2 <= B.x + B.width / 2 + 1e-6; x += 2.6) glass.push(new THREE.BoxGeometry(2.2, h, 0.06).translate(x + 1.1, y, S.south + 0.02));
    for (let z = S.north + 1.5; z + 2.2 <= S.south - 1.5 + 1e-6; z += 2.6) {
      glass.push(new THREE.BoxGeometry(0.06, h, 2.2).translate(S.west - 0.02, y, z + 1.1));
      glass.push(new THREE.BoxGeometry(0.06, h, 2.2).translate(S.east + 0.02, y, z + 1.1));
    }
  }

  // The lobby: a glazed box in a dark frame, the navy fascia over it, the doors, a canopy and the blue lamp.
  const lz0 = S.north - B.depth;
  const fascia = 1.8;
  glass.push(new THREE.BoxGeometry(B.width - 0.3, B.height - fascia - 0.2, B.depth - 0.2).translate(B.x, (B.height - fascia) / 2, lz0 + B.depth / 2));
  for (const sx of [-1, 1]) body.push(solid(0.25, B.height, B.depth, B.x + sx * (B.width / 2 - 0.125), B.height / 2, lz0 + B.depth / 2, GLASS_FRAME));
  for (let k = 1; k < 4; k++) body.push(solid(0.1, B.height - fascia, 0.1, B.x - B.width / 2 + (k * B.width) / 4, (B.height - fascia) / 2, lz0 - 0.02, GLASS_FRAME));
  body.push(solid(B.width - 0.3, 0.12, 0.1, B.x, 3.2, lz0 - 0.02, GLASS_FRAME));
  body.push(solid(B.width, fascia, B.depth + 0.05, B.x, B.height - fascia / 2, lz0 + B.depth / 2, NAVY));
  body.push(solid(B.width, 0.2, B.depth + 0.4, B.x, B.height + 0.1, lz0 + B.depth / 2, CONCRETE));
  body.push(solid(3.6, 2.6, 0.08, B.x, 1.3, lz0 - 0.05, DARK));
  body.push(solid(5.5, 0.18, 2.4, B.x, 3.4, lz0 - 1.2, STUCCO));
  for (const sx of [-1, 1]) body.push(disc(0.06, 3.4, B.x + sx * 2.6, 1.7, lz0 - 2.2, STEEL, 8));
  // POLICE on the fascia: the atlas's top half.
  signs.push(quad(B.width - 1.2, fascia - 0.4, 0, 0.5, 1, 1).rotateY(Math.PI).translate(B.x, B.height - fascia / 2, lz0 - 0.04));
  // The blue lamp: on a bracket beside the doors.
  const lx = B.x + 2.6;
  body.push(solid(0.08, 0.08, 0.5, lx, 3.1, lz0 - 0.28, DARK));
  lamp.push(paint(new THREE.BoxGeometry(0.32, 0.46, 0.32).translate(lx, 2.85, lz0 - 0.55).toNonIndexed(), 0x3d7bff));
  body.push(solid(0.38, 0.08, 0.38, lx, 3.12, lz0 - 0.55, DARK));

  // The station's sign: a stone plinth with a navy face (the atlas's bottom half) both ways.
  const G = POLICE_SIGN;
  body.push(solid(G.width + 0.3, 0.3, G.depth + 0.2, G.x, 0.15, G.z, CONCRETE));
  body.push(solid(G.width, G.height, G.depth, G.x, 0.3 + G.height / 2, G.z, CONCRETE));
  for (const s of [-1, 1]) {
    const face = quad(G.width - 0.3, G.height - 0.3, 0, 0, 1, 0.5);
    if (s > 0) face.rotateY(Math.PI);
    signs.push(face.translate(G.x, 0.3 + G.height / 2, G.z - (s * (G.depth / 2 + 0.01))));
  }

  // Flags: white poles with a gold ball, each flag a third of the flag atlas, flying east.
  POLICE_FLAGS.forEach((f, i) => {
    body.push(disc(0.07, POLICE_FLAG_HEIGHT, f.x, POLICE_FLAG_HEIGHT / 2, f.z, PAINT, 8));
    body.push(paint(new THREE.SphereGeometry(0.12, 8, 6).translate(f.x, POLICE_FLAG_HEIGHT + 0.1, f.z).toNonIndexed(), 0xc9a227));
    const flag = new THREE.PlaneGeometry(2.1, 1.3, 6, 1);
    // A gentle ripple frozen in the cloth.
    const pos = flag.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) pos.setZ(k, Math.sin((pos.getX(k) + 1.05) * 3) * 0.08 * (pos.getX(k) + 1.05));
    const uv = flag.getAttribute('uv') as THREE.BufferAttribute;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (i + uv.getX(k)) / 3);
    flags.push(flag.toNonIndexed().translate(f.x + 1.1, POLICE_FLAG_HEIGHT - 0.8, f.z));
  });

  // The back: two roller doors and a steel back door into the yard.
  for (const x of [S.west + 6, S.west + 11]) body.push(solid(4, 3.4, 0.1, x, 1.7, S.south + 0.05, STEEL));
  body.push(solid(1.1, 2.3, 0.08, S.east - 5, 1.15, S.south + 0.04, DARK));

  // The roof: a radio mast with its stays' anchors, a dish, and the air handling plant.
  const mx = S.east - 4;
  const mz = S.south - 4;
  body.push(solid(1.2, 0.3, 1.2, mx, S.height + 0.15, mz, CONCRETE));
  body.push(disc(0.09, 16, mx, S.height + 8, mz, STEEL, 6));
  for (let k = 1; k <= 7; k++) body.push(solid(0.7, 0.04, 0.04, mx, S.height + k * 2, mz, STEEL));
  body.push(paint(new THREE.CylinderGeometry(0.03, 0.03, 0.8, 6).rotateZ(Math.PI / 2).translate(mx, S.height + 14.5, mz).toNonIndexed(), STEEL));
  body.push(paint(new THREE.SphereGeometry(0.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2 - 0.4).translate(mx - 4, S.height + 0.9, mz).toNonIndexed(), PAINT));
  for (const [x, z] of [[S.west + 6, cz], [S.west + 11, cz], [cx, cz + 2]] as const) body.push(solid(2.4, 1.3, 1.8, x, S.height + 0.65, z, 0xb3b6b8));

  // The yard's walls: concrete block with a cap, the gate's gap open, a sliding gate drawn back along the east wall.
  const wallH = Y.height;
  const wall = (x0: number, x1: number, z0: number, z1: number): void => {
    body.push(solid(x1 - x0, wallH, z1 - z0, (x0 + x1) / 2, wallH / 2, (z0 + z1) / 2, CONCRETE));
    body.push(solid(x1 - x0 + 0.1, 0.1, z1 - z0 + 0.1, (x0 + x1) / 2, wallH + 0.05, (z0 + z1) / 2, 0xb7b1a6));
  };
  wall(Y.west, Y.west + Y.wall, Y.north, Y.south);
  wall(Y.west, Y.east, Y.south - Y.wall, Y.south);
  wall(Y.east - Y.wall, Y.east, Y.north, Y.gate.north);
  wall(Y.east - Y.wall, Y.east, Y.gate.south, Y.south);
  for (let z = Y.gate.south + 0.3; z < Y.south - 0.3; z += 0.25) body.push(solid(0.04, 2.1, 0.04, Y.east - Y.wall - 0.25, 1.05, z, DARK));
  return { body, glass, signs, flags, lamp };
}

/** The station's lettering and sign: POLICE over the lobby (top half), the forecourt sign's face (bottom half). */
function signAtlas(): THREE.CanvasTexture {
  return canvasTexture(1024, 512, (g) => {
    g.fillStyle = '#1d2f52';
    g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitText(g, 'POLICE', 512, 128, 170, 940);
    g.fillStyle = '#c9a227';
    g.fillRect(40, 300, 944, 6);
    g.fillStyle = '#ffffff';
    fitText(g, 'CAYO PILAR', 512, 360, 80, 900);
    fitText(g, 'POLICE DEPARTMENT', 512, 450, 60, 900);
  });
}

/** Three flags side by side: the island's (blue and white bars, a gold sun), the department's (navy, a gold star), the bay's (teal, a white gull). */
function flagAtlas(): THREE.CanvasTexture {
  return canvasTexture(768, 256, (g) => {
    // The island's.
    for (let k = 0; k < 5; k++) {
      g.fillStyle = k % 2 ? '#ffffff' : '#2457a6';
      g.fillRect(0, (k * 256) / 5, 256, 256 / 5 + 1);
    }
    g.fillStyle = '#e0b23c';
    g.beginPath();
    g.arc(70, 128, 42, 0, Math.PI * 2);
    g.fill();
    // The department's.
    g.fillStyle = '#1d2f52';
    g.fillRect(256, 0, 256, 256);
    g.fillStyle = '#c9a227';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 30 : 74;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      g.lineTo(384 + Math.cos(a) * r, 128 + Math.sin(a) * r);
    }
    g.fill();
    // The bay's.
    g.fillStyle = '#1f8f8a';
    g.fillRect(512, 0, 256, 256);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 14;
    g.beginPath();
    g.moveTo(580, 140);
    g.quadraticCurveTo(615, 90, 640, 135);
    g.quadraticCurveTo(665, 90, 700, 140);
    g.stroke();
  });
}

export class PilarPoliceView {
  readonly group = new THREE.Group();
  private readonly owned: { dispose(): void }[] = [];

  constructor(shadows: boolean, private readonly reach: number) {
    this.group.name = 'pilar-police';
    const parts = policeParts();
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
    const signs = signAtlas();
    const flags = flagAtlas();
    this.owned.push(signs, flags);
    add('pilar-police-body', parts.body, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 }), shadows);
    add('pilar-police-glass', parts.glass, new THREE.MeshStandardNodeMaterial({ color: WINDOW, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.85 }), false);
    add('pilar-police-signs', parts.signs, new THREE.MeshStandardNodeMaterial({ map: signs, roughness: 0.5 }), false);
    add('pilar-police-flags', parts.flags, new THREE.MeshStandardNodeMaterial({ map: flags, roughness: 0.9, side: THREE.DoubleSide }), shadows);
    add('pilar-police-lamp', parts.lamp, new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
  }

  /** Shows the station within the draw distance of its block. */
  update(camera: THREE.Vector3): void {
    const b = PILAR_POLICE_LOT;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    for (const o of this.owned) o.dispose();
    this.group.removeFromParent();
  }
}

