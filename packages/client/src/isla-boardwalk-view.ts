import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PROMENADE_BENCH, BOARDWALK, BOARDWALK_BOUNDS, BOARDWALK_FIXTURES, BOARDWALK_LENGTH, BOARDWALK_LINE, BOARDWALK_STEP_WIDTH, BOARDWALK_STEPS, boardwalkAt, inwardOf, PROMENADE_LAMP, type BoardwalkFixture } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * Isla Larga's boardwalk (shared world/isla-boardwalk.ts): a weathered timber deck following the top of the east beach,
 * its planks running across it, a white rail on its sea side with gaps down to the sand, and a paved promenade on its
 * land side with benches and lamp posts.
 *
 * Three draws: the deck (one strip on a canvas plank texture), the promenade (one strip on a paving texture) and the
 * fixtures (rail, benches, lamps: one vertex-coloured mesh). Hidden past the draw distance.
 */

/** Heights of the deck's and the promenade's top over the ground (over the sidewalks' 0.018 and the park paint's). */
export const DECK_Y = 0.045;
export const PROMENADE_Y = 0.04;

const RAIL = 0xf2efe6;
const TIMBER = 0x9a7a55;
const IRON = 0x2b2f31;
const LANTERN = 0xfff3cf;

const solid = (w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.BufferGeometry =>
  paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed(), color);

/**
 * A strip between `from` and `to` metres land-side of the deck's sea edge, along the whole line, at height y: two
 * triangles a station, uvs in metres (u across, v along) so a tiling texture keeps its scale round the bends.
 */
export function strip(from: number, to: number, y: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  BOARDWALK_LINE.forEach((p, i) => {
    const a = inwardOf(p, from);
    const b = inwardOf(p, to);
    pos.push(a.x, y, a.z, b.x, y, b.z);
    uv.push(0, p.s, to - from, p.s);
    if (i) {
      const k = i * 2;
      // Wound to face up (+y): the line runs south (+z) and inward is west (-x).
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Planks across the deck, weathered grey-brown, 15 cm wide with dark gaps; tiles every metre. */
function plankTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  const tones = ['#9c7d5b', '#8f7152', '#a68763', '#94775a', '#8a6d4f', '#a2835f', '#977856'];
  const plank = 128 / 7;
  for (let i = 0; i < 7; i++) {
    g.fillStyle = tones[i % tones.length]!;
    g.fillRect(0, i * plank, 128, plank);
    // Grain: a few faint lines along the plank.
    g.strokeStyle = 'rgba(60,40,25,0.18)';
    g.lineWidth = 1;
    for (let k = 1; k < 4; k++) {
      g.beginPath();
      g.moveTo(0, i * plank + k * (plank / 4) + ((i * 7 + k) % 3) - 1);
      g.lineTo(128, i * plank + k * (plank / 4) + ((i * 5 + k) % 3) - 1);
      g.stroke();
    }
    g.fillStyle = '#3d2c1e';
    g.fillRect(0, i * plank + plank - 2, 128, 2);
    // A butt joint somewhere along each plank, and nail heads at it.
    const jx = (i * 37) % 128;
    g.fillRect(jx, i * plank, 2, plank - 2);
    g.fillStyle = '#5a5550';
    g.fillRect(jx - 5, i * plank + 4, 2, 2);
    g.fillRect(jx + 5, i * plank + plank - 7, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Square pavers in two sandy tones, laid in a running bond; tiles every 2 m. */
function paverTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  g.fillStyle = '#b9ad98';
  g.fillRect(0, 0, 128, 128);
  const s = 32;
  for (let r = 0; r < 4; r++)
    for (let k = -1; k < 4; k++) {
      const x = k * s + (r % 2 ? s / 2 : 0);
      g.fillStyle = (r + k) % 3 === 0 ? '#d8cdb6' : (r * 3 + k) % 4 === 0 ? '#cbbfa7' : '#d2c6ae';
      g.fillRect(x + 1, r * s + 1, s - 2, s - 2);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** The rail on the deck's sea edge: posts every 2 m and a top and mid rail, broken at each way down to the sand. */
export function railParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const open = (s: number) => BOARDWALK_STEPS.some((c) => Math.abs(s - c) < BOARDWALK_STEP_WIDTH / 2);
  const inset = 0.15;
  for (let s = 0; s < BOARDWALK_LENGTH; s += 2) {
    const e = Math.min(BOARDWALK_LENGTH, s + 2);
    const [a, b] = [boardwalkAt(s), boardwalkAt(e)];
    if (!open(s)) {
      const p = inwardOf(a, inset);
      out.push(solid(0.12, 1.05, 0.12, p.x, 0.525, p.z, RAIL));
    }
    if (open(s) || open(e) || open((s + e) / 2)) continue;
    const [pa, pb] = [inwardOf(a, inset), inwardOf(b, inset)];
    const len = Math.hypot(pb.x - pa.x, pb.z - pa.z);
    const yaw = Math.atan2(-(pb.z - pa.z), pb.x - pa.x);
    for (const [y, h] of [[1.02, 0.08], [0.55, 0.05]] as const) {
      const g = new THREE.BoxGeometry(len, h, 0.06).rotateY(yaw).translate((pa.x + pb.x) / 2, y, (pa.z + pb.z) / 2);
      out.push(paint(g.toNonIndexed(), RAIL));
    }
  }
  return out;
}

/** A bench or lamp post, built round its own spot then turned and placed. */
export function fixtureParts(f: BoardwalkFixture): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  if (f.kind === 'bench') {
    const { length: L, depth: D, seat, back } = PROMENADE_BENCH;
    for (const z of [-L / 2 + 0.1, L / 2 - 0.1]) {
      out.push(solid(D, 0.06, 0.06, 0, seat - 0.05, z, IRON), solid(0.06, seat, 0.06, D / 2 - 0.08, seat / 2, z, IRON), solid(0.06, back, 0.06, -D / 2 + 0.06, back / 2, z, IRON));
    }
    for (let k = 0; k < 4; k++) out.push(solid(0.11, 0.035, L, -D / 2 + 0.12 + k * 0.13, seat, 0, TIMBER));
    for (let k = 0; k < 3; k++) out.push(solid(0.03, 0.09, L, -D / 2 + 0.05, seat + 0.14 + k * 0.13, 0, TIMBER));
  } else {
    const H = PROMENADE_LAMP.height;
    const pole = new THREE.CylinderGeometry(0.06, 0.09, H, 8).translate(0, H / 2, 0);
    out.push(paint(pole.toNonIndexed(), IRON));
    out.push(solid(0.36, 0.5, 0.36, 0, H + 0.25, 0, LANTERN), solid(0.46, 0.08, 0.46, 0, H + 0.54, 0, IRON), solid(0.3, 0.06, 0.3, 0, H - 0.03, 0, IRON));
  }
  const m = new THREE.Matrix4().makeRotationY(f.yaw).setPosition(f.x, 0, f.z);
  for (const g of out) g.applyMatrix4(m);
  return out;
}

export class IslaBoardwalkView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'isla-boardwalk';
    const surface = (name: string, g: THREE.BufferGeometry, tex: THREE.CanvasTexture | null, repeat: number, fallback: number): void => {
      const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.88, metalness: 0 });
      if (tex) {
        tex.repeat.set(1 / repeat, 1 / repeat);
        m.map = tex;
        this.textures.push(tex);
      } else m.color.set(fallback);
      const mesh = new THREE.Mesh(g, m);
      mesh.name = name;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      this.materials.push(m);
    };
    surface('isla-boardwalk-deck', strip(0, BOARDWALK.deck, DECK_Y), plankTexture(), 1, 0x9a7d5c);
    surface('isla-promenade', strip(BOARDWALK.deck, BOARDWALK.deck + BOARDWALK.promenade, PROMENADE_Y), paverTexture(), 2, 0xcfc3ab);
    const parts = [...railParts(), ...BOARDWALK_FIXTURES.flatMap(fixtureParts)];
    const fixtures = new THREE.Mesh(mergeGeometries(parts, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.15 }));
    for (const p of parts) p.dispose();
    fixtures.name = 'isla-boardwalk-fixtures';
    fixtures.castShadow = shadows;
    fixtures.receiveShadow = true;
    this.group.add(fixtures);
    this.materials.push(fixtures.material as THREE.Material);
  }

  update(camera: THREE.Vector3): void {
    const b = BOARDWALK_BOUNDS;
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
