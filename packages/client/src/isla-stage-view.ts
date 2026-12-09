import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_STAGE_SITE, STAGE_DECK, STAGE_DESK, STAGE_NAME, STAGE_SPEAKER, STAGE_TOWER, STAGE_WALL, stageSteps, stageTowers } from '@game/shared';
import { paint } from './rental-shack-view';
import { disc, solid } from './isla-restaurants-view';

/**
 * The Shoreline Stage (shared world/isla-stage.ts): a black deck with a skirt, a back wall carrying a screen, a roof on
 * four aluminium truss towers with a row of coloured lights along its front, speaker stacks either side, stairs with
 * rails up the back corners, the stage's name on a banner along the roof's front, and a mixing desk under a canopy out
 * on the lawn.
 *
 * Faces south. Four draws: the solids (vertex-coloured), the lights and screen (unlit), the fabric (the desk's canopy) and the
 * banner (one canvas). Hidden past the draw distance.
 */

const BLACK = 0x1c1c1e;
const SKIRT = 0x2a2a2e;
const ALU = 0xc9ccd1;
const GREY = 0x55585e;
const CONE = 0x3a3a3e;
const TENT = 0xe9e6df;
const LENSES = [0xff4f7b, 0x47c6ff, 0xffd24a, 0x7cff6b, 0xb76bff] as const;
/** The banner along the roof's front: its height below the roof's edge. */
export const STAGE_BANNER = { height: 1.1 } as const;

/** A square truss tower or beam: four chords and cross braces, from a to b, `size` across. */
function truss(a: THREE.Vector3, b: THREE.Vector3, size: number, out: THREE.BufferGeometry[]): void {
  const dir = b.clone().sub(a);
  const len = dir.length();
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const h = size / 2 - 0.03;
  const parts: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.CylinderGeometry(0.03, 0.03, len, 5).translate(sx * h, 0, sz * h));
  // Rungs every 0.6 m on two opposite faces.
  const n = Math.floor(len / 0.6);
  for (let i = 1; i < n; i++) {
    const y = -len / 2 + i * 0.6;
    parts.push(new THREE.BoxGeometry(size - 0.06, 0.025, 0.025).translate(0, y, -h), new THREE.BoxGeometry(size - 0.06, 0.025, 0.025).translate(0, y, h));
    parts.push(new THREE.BoxGeometry(0.025, 0.025, size - 0.06).translate(-h, y + 0.3, 0), new THREE.BoxGeometry(0.025, 0.025, size - 0.06).translate(h, y + 0.3, 0));
  }
  for (const p of parts) out.push(paint(p.applyQuaternion(turn).translate(mid.x, mid.y, mid.z).toNonIndexed(), ALU));
}

export function stageParts(): { body: THREE.BufferGeometry[]; lights: THREE.BufferGeometry[]; fabric: THREE.BufferGeometry[] } {
  const D = STAGE_DECK;
  const body: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const fabric: THREE.BufferGeometry[] = [];
  const w = D.east - D.west;
  const d = D.south - D.north;
  const cx = (D.west + D.east) / 2;
  const cz = (D.north + D.south) / 2;

  // Deck: a black top over a darker skirt.
  body.push(solid(w, 0.08, d, cx, D.height - 0.04, cz, BLACK));
  body.push(solid(w - 0.1, D.height - 0.08, d - 0.1, cx, (D.height - 0.08) / 2, cz, SKIRT));
  // Back wall along the north edge, and a screen on its face toward the lawn: a sunset gradient in bands.
  const wallZ = D.north + STAGE_WALL.thick / 2;
  body.push(solid(w, D.roof - D.height, STAGE_WALL.thick, cx, (D.roof + D.height) / 2, wallZ, BLACK));
  const screen = { w: w * 0.62, h: 3.2, y: D.height + 2.9 };
  const face = D.north + STAGE_WALL.thick;
  body.push(solid(screen.w + 0.3, screen.h + 0.3, 0.08, cx, screen.y, face + 0.04, GREY));
  const bands = [0xff7a3c, 0xff9b4a, 0xffbe5c, 0xf2d27a, 0x9fd0e8, 0x5aa6d6];
  bands.forEach((c, i) => {
    const bh = screen.h / bands.length;
    lights.push(paint(new THREE.PlaneGeometry(screen.w, bh).translate(cx, screen.y + screen.h / 2 - (i + 0.5) * bh, face + 0.1).toNonIndexed(), c));
  });

  // Towers off the deck's ends and the roof's truss frame between their tops, with a dark roof skin over it.
  const T = STAGE_TOWER.size;
  const towers = stageTowers().map((t) => ({ x: (t.x0 + t.x1) / 2, z: (t.z0 + t.z1) / 2 }));
  for (const t of towers) truss(new THREE.Vector3(t.x, 0, t.z), new THREE.Vector3(t.x, D.roof, t.z), T, body);
  const top = (x: number, z: number) => new THREE.Vector3(x, D.roof + T / 2, z);
  const [xw, xe] = [D.west - T / 2, D.east + T / 2];
  const [zb, zf] = [D.north + T / 2, D.south - T / 2];
  truss(top(xw, zb), top(xe, zb), T, body);
  truss(top(xw, zf), top(xe, zf), T, body);
  truss(top(xw, zb), top(xw, zf), T, body);
  truss(top(xe, zb), top(xe, zf), T, body);
  body.push(solid(w + 2 * T + 0.4, 0.08, d + 0.4, cx, D.roof + T + 0.05, cz, GREY));

  // Lights hung from the front beam: a can each, tilted down at the deck, its lens lit in a colour.
  const cans = 9;
  for (let i = 0; i < cans; i++) {
    const x = D.west + 0.8 + (i * (w - 1.6)) / (cans - 1);
    const y = D.roof - 0.25;
    body.push(paint(new THREE.CylinderGeometry(0.14, 0.12, 0.34, 8).rotateX(-(Math.PI / 2 - 0.5)).translate(x, y, zf - 0.1).toNonIndexed(), BLACK));
    lights.push(paint(new THREE.CircleGeometry(0.11, 8).rotateX(0.5).translate(x, y - 0.1, zf + 0.08).toNonIndexed(), LENSES[i % LENSES.length]!));
  }

  // Speaker stacks on the ground at the front corners: three cabinets, a cone in each face toward the lawn.
  const S = STAGE_SPEAKER;
  for (const x0 of [D.west + 0.2, D.east - 0.2 - S.width]) {
    const x = x0 + S.width / 2;
    const z = D.south + 0.2 + S.depth / 2;
    const cab = S.height / 3;
    for (let k = 0; k < 3; k++) {
      body.push(solid(S.width - 0.04, cab - 0.04, S.depth - 0.04, x, cab * (k + 0.5), z, BLACK));
      body.push(paint(new THREE.CylinderGeometry(0.38, 0.3, 0.06, 14).rotateX(Math.PI / 2).translate(x, cab * (k + 0.5), D.south + 0.2 + S.depth + 0.01).toNonIndexed(), CONE));
    }
  }

  // Stairs up each end at the back, with a rail on the side toward the lawn.
  for (const side of [-1, 1] as const) {
    const steps = stageSteps(side);
    for (const s of steps) body.push(solid(s.x1 - s.x0, s.top, s.z1 - s.z0, (s.x0 + s.x1) / 2, s.top / 2, (s.z0 + s.z1) / 2, BLACK));
    const first = steps[0]!;
    const railZ = first.z1 + 0.04;
    const xFar = side < 0 ? first.x0 : first.x1;
    const xNear = side < 0 ? D.west : D.east;
    const a = new THREE.Vector3(xFar, 0.9, railZ);
    const b = new THREE.Vector3(xNear, D.height + 0.9, railZ);
    const seg = b.clone().sub(a);
    body.push(paint(new THREE.CylinderGeometry(0.025, 0.025, seg.length(), 5).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), seg.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).toNonIndexed(), ALU));
    body.push(disc(0.025, 0.9, xFar, 0.45, railZ, ALU, 5), disc(0.025, 0.9, xNear, D.height + 0.45, railZ, ALU, 5));
  }

  // The mixing desk under a canopy on four poles, facing the stage.
  const K = STAGE_DESK;
  const kx = (K.west + K.east) / 2;
  const kz = (K.north + K.south) / 2;
  body.push(solid(K.east - K.west, K.height, K.south - K.north, kx, K.height / 2, kz, BLACK));
  body.push(solid(K.east - K.west - 0.3, 0.05, 0.9, kx, K.height + 0.1, kz + 0.4, GREY));
  for (const x of [K.west - 0.4, K.east + 0.4]) for (const z of [K.north - 0.4, K.south + 0.4]) body.push(disc(0.03, K.canopy, x, K.canopy / 2, z, ALU, 5));
  fabric.push(paint(new THREE.ConeGeometry(Math.hypot(K.east - K.west + 0.8, K.south - K.north + 0.8) / 2, 0.6, 4, 1, true).rotateY(Math.PI / 4).scale((K.east - K.west + 0.8) / (K.south - K.north + 0.8), 1, 1).translate(kx, K.canopy + 0.3, kz).toNonIndexed(), TENT));
  return { body, lights, fabric };
}

/** The banner along the roof's front edge, facing the lawn. */
export function stageBanner(): THREE.BufferGeometry {
  const D = STAGE_DECK;
  return new THREE.PlaneGeometry((D.east - D.west) * 0.8, STAGE_BANNER.height).translate((D.west + D.east) / 2, D.roof + STAGE_TOWER.size / 2, D.south + 0.02);
}

function bannerSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 96;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  g.fillStyle = '#121214';
  g.fillRect(0, 0, c.width, c.height);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 64px "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = '#ffcf6a';
  g.fillText(STAGE_NAME.toUpperCase(), c.width / 2, c.height / 2 + 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaStageView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-stage';
    const parts = stageParts();
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-stage-body', parts.body, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }), shadows);
    add('isla-stage-lights', parts.lights, new THREE.MeshBasicNodeMaterial({ vertexColors: true, side: THREE.DoubleSide }), false);
    add('isla-stage-fabric', parts.fabric, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), shadows);
    const sheet = bannerSheet();
    const face = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide });
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x121214);
    const banner = new THREE.Mesh(stageBanner(), face);
    banner.name = 'isla-stage-banner';
    this.group.add(banner);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_STAGE_SITE;
    const dx = Math.max(b.west - camera.x, 0, camera.x - b.east);
    const dz = Math.max(b.north - camera.z, 0, camera.z - b.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
