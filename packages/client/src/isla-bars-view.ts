import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ISLA_BAR, ISLA_BARS, ISLA_BARS_BOUNDS, barStools, type IslaBar } from '@game/shared';
import { paint } from './rental-shack-view';
import { disc, solid } from './isla-restaurants-view';

/**
 * Isla Larga's bars (shared world/isla-bars.ts): timber huts with palm-thatch hip roofs and a fringe at the eaves, a
 * slatted counter with a pale top and stools in front, shelves of bottles on the back wall, a string of bulbs under the
 * front eave and the bar's name on a board over it.
 *
 * Each bar is built in its own frame (u along the front, v out from the back wall toward the counter, +y up) and turned
 * into place. Three draws for all of them: the solids (vertex-coloured), the bulbs (unlit) and the names (one canvas).
 * Hidden past the draw distance.
 */

const TIMBER = 0x8a5e3c;
const PLANK = 0xa77a52;
const TOP = 0xd8c3a0;
const THATCH = 0xc9a76a;
const FRINGE = 0xa98a52;
const IRON = 0x2a2a2a;
const BULB = 0xffe2a6;
const BOTTLES = [0x2f6b3a, 0x7a4a1c, 0xd9e6ea, 0x3b5f8a, 0xb8862e] as const;
/** Each bar's accent: the stools' seats and the sign's lettering. */
export const BAR_PALETTE: readonly { seat: number; sign: string }[] = [
  { seat: 0x2c6e8f, sign: '#2c6e8f' },
  { seat: 0xc8553d, sign: '#8a3b22' },
  { seat: 0x3f9a70, sign: '#25664a' },
];
/** The name board over the front eave: its height and how high its middle is. */
export const BAR_SIGN = { height: 0.55, y: ISLA_BAR.eaves + 0.35 } as const;
const SHEET = { width: 1024, row: 128 } as const;

/** Bar b's parts in its own frame, turned and moved into place. */
export function barParts(b: IslaBar): { body: THREE.BufferGeometry[]; bulbs: THREE.BufferGeometry[] } {
  const B = ISLA_BAR;
  const pal = BAR_PALETTE[b.colour % BAR_PALETTE.length]!;
  const body: THREE.BufferGeometry[] = [];
  const bulbs: THREE.BufferGeometry[] = [];
  const L = B.length;
  const front = B.depth;

  // A board floor on the sand, the back wall of planks, shelves of bottles in front of it.
  body.push(solid(L, 0.08, front + 0.4, 0, 0.04, (front + 0.4) / 2, PLANK));
  body.push(solid(L, B.wallHeight, B.wall, 0, B.wallHeight / 2, B.wall / 2, TIMBER));
  for (let k = 0; k < 6; k++) body.push(solid(0.03, B.wallHeight - 0.1, 0.02, -L / 2 + (k + 1) * (L / 7), B.wallHeight / 2, B.wall + 0.01, 0x6d4a2f));
  for (const [i, y] of [0.95, 1.4, 1.85].entries()) {
    body.push(solid(L - 1.2, 0.04, 0.4, 0, y, B.wall + 0.2, PLANK));
    for (let u = -L / 2 + 0.8; u < L / 2 - 0.6; u += 0.22) {
      const c = BOTTLES[Math.abs(Math.round(u * 7 + i * 3)) % BOTTLES.length]!;
      const h = 0.26 + ((Math.round(u * 13) + i) % 3) * 0.04;
      body.push(disc(0.04, h, u, y + 0.02 + h / 2, B.wall + 0.2, c, 6));
    }
  }
  // The counter: slatted front, pale top, a return at the closed end, a gap at the open end.
  const run = L - B.gap;
  const cu = -B.gap / 2;
  const cv = front - B.counter / 2;
  body.push(solid(run, B.counterHeight - 0.06, B.counter - 0.1, cu, (B.counterHeight - 0.06) / 2, cv, TIMBER));
  for (let u = cu - run / 2 + 0.1; u < cu + run / 2; u += 0.14) body.push(solid(0.07, B.counterHeight - 0.1, 0.03, u, (B.counterHeight - 0.1) / 2, front + 0.01, PLANK));
  body.push(solid(run + 0.1, 0.06, B.counter + 0.1, cu, B.counterHeight - 0.03, cv, TOP));
  const retLen = B.depth - 1.8;
  body.push(solid(B.counter, B.counterHeight - 0.06, retLen, -L / 2 + B.counter / 2, (B.counterHeight - 0.06) / 2, 1.8 + retLen / 2, TIMBER));
  body.push(solid(B.counter + 0.1, 0.06, retLen + 0.05, -L / 2 + B.counter / 2, B.counterHeight - 0.03, 1.8 + retLen / 2, TOP));
  // Posts: two at the front corners, two at the wall's ends.
  for (const u of [-L / 2 + B.post / 2, L / 2 - B.post / 2]) {
    body.push(disc(B.post / 2, B.eaves, u, B.eaves / 2, front + 0.3, TIMBER, 8));
    body.push(disc(B.post / 2, B.eaves, u, B.eaves / 2, B.wall / 2, TIMBER, 8));
  }
  // A hip roof of thatch over the whole hut and its stools, with a fringe hanging at the eaves.
  const span = { u: L + 0.8, v: front + 1.4 };
  const vMid = (front + 0.3) / 2;
  const hip = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).scale(span.u, B.ridge - B.eaves, span.v);
  body.push(paint(hip.translate(0, (B.ridge + B.eaves) / 2, vMid).toNonIndexed(), THATCH));
  for (const [w, d, u, v] of [[span.u, 0.06, 0, vMid - span.v / 2], [span.u, 0.06, 0, vMid + span.v / 2], [0.06, span.v, -span.u / 2, vMid], [0.06, span.v, span.u / 2, vMid]] as const) body.push(solid(w, 0.3, d, u, B.eaves - 0.1, v, FRINGE));
  // Stools in front of the counter.
  for (const s of barStools()) {
    body.push(disc(B.stoolRadius, 0.06, s.u, B.stoolHeight - 0.03, s.v, pal.seat, 12));
    body.push(disc(0.035, B.stoolHeight - 0.06, s.u, (B.stoolHeight - 0.06) / 2, s.v, IRON, 6));
    body.push(disc(0.16, 0.025, s.u, 0.3, s.v, IRON, 10));
  }
  // A string of bulbs along the front eave.
  for (let u = -L / 2 + 0.4; u <= L / 2 - 0.4; u += 0.5) bulbs.push(paint(new THREE.SphereGeometry(0.05, 6, 4).translate(u, B.eaves - 0.35 - 0.08 * Math.sin(((u + L / 2) / L) * Math.PI), front + 0.55).toNonIndexed(), BULB));

  const place = (g: THREE.BufferGeometry) => g.rotateY(b.yaw).translate(b.x, 0, b.z);
  body.forEach(place);
  bulbs.forEach(place);
  return { body, bulbs };
}

/** The names, one board each over the front eave, on its own row of the sheet. */
export function barSigns(): THREE.BufferGeometry {
  const rows = ISLA_BARS.length;
  const faces = ISLA_BARS.map((b, i) => {
    const g = new THREE.PlaneGeometry(ISLA_BAR.length * 0.55, BAR_SIGN.height).translate(0, BAR_SIGN.y, ISLA_BAR.depth + 1.05);
    const uv = g.getAttribute('uv');
    for (let k = 0; k < uv.count; k++) uv.setY(k, 1 - (i + 1 - uv.getY(k)) / rows);
    return g.rotateY(b.yaw).translate(b.x, 0, b.z);
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = SHEET.width;
  c.height = SHEET.row * ISLA_BARS.length;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  ISLA_BARS.forEach((b, i) => {
    const pal = BAR_PALETTE[b.colour % BAR_PALETTE.length]!;
    const y = i * SHEET.row;
    g.fillStyle = '#e9dcc2';
    g.fillRect(0, y, SHEET.width, SHEET.row);
    g.strokeStyle = '#6d4a2f';
    g.lineWidth = 10;
    g.strokeRect(5, y + 5, SHEET.width - 10, SHEET.row - 10);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '700 84px "Trebuchet MS", "Helvetica Neue", sans-serif';
    g.fillStyle = pal.sign;
    g.fillText(b.name, SHEET.width / 2, y + SHEET.row / 2 + 4);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class IslaBarsView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-bars';
    const parts = ISLA_BARS.map(barParts);
    const add = (name: string, list: THREE.BufferGeometry[], material: THREE.Material, cast: boolean): void => {
      const mesh = new THREE.Mesh(mergeGeometries(list, false)!, material);
      for (const g of list) g.dispose();
      mesh.name = name;
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(material);
    };
    add('isla-bar-body', parts.flatMap((p) => p.body), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), shadows);
    add('isla-bar-bulbs', parts.flatMap((p) => p.bulbs), new THREE.MeshBasicNodeMaterial({ vertexColors: true }), false);
    const sheet = signSheet();
    const face = new THREE.MeshBasicNodeMaterial();
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0xe9dcc2);
    const signs = new THREE.Mesh(barSigns(), face);
    signs.name = 'isla-bar-signs';
    this.group.add(signs);
    this.materials.push(face);
  }

  update(camera: THREE.Vector3): void {
    const b = ISLA_BARS_BOUNDS;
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
