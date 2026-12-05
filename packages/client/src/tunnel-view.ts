import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNNEL_BORE_WIDTH, TUNNEL_BORES, TUNNEL_HALF, TUNNEL_HEADROOM, TUNNEL_PARAPET, TUNNEL_WALL, TUNNEL_CUTS, tunnelCutAt, tunnelSection, tunnelSigns, tunnelStatics, TUNNEL_NAME, type Viaduct } from '@game/shared';
import { paint } from './rental-shack-view';

/**
 * The Mudshark Tunnel (shared world/mudshark-tunnel.ts has the route and the colliders): each bore's road with its edge
 * lines, the retaining walls and median of the open cuts, the walls and roof of the covered tube (they are its outer
 * shell on the seabed too), a headwall over each portal with a green "Mudshark Tunnel" sign over the way in, and a row
 * of ceiling lights down each covered bore. The concrete and road are one vertex-coloured mesh, the lights a second
 * (unlit) and the signs' faces a third, so the tunnel is three draws, hidden
 * past the draw distance. Under the roof the colours are dimmed: no tier lights the inside by itself (the sun has no
 * shadows on Low), so the dimming stands in for the roof's shade.
 */
const ROAD = 0x45464a;
const LINE = 0xe9e6dc;
const CONCRETE = 0xc9c7c0;
const ROOF = 0xa7a6a1;
const LIGHT = 0xfff0cf;
const SIGN_GREEN = 0x0b6b3a;
/** How much of the daylight is left under the roof. */
const SHADE = 0.5;
/** Frames the tunnel is drawn wherever the camera is, once built (like HighwayView's cells). */
const WARM_FRAMES = 3;
const LIGHT_EVERY = 3; // points (VIADUCT_STEP apart): a light every 12 m

const dim = (color: number, shade: number): number => new THREE.Color(color).multiplyScalar(shade).getHex();

/** A flat strip along a bore from point i to i + 1, `l0`..`l1` across (right of travel positive), `lift` over its road. */
function strip(v: Viaduct, i: number, l0: number, l1: number, lift: number, color: number): THREE.BufferGeometry {
  const [a, b] = [v.points[i]!, v.points[i + 1]!];
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const [rx, rz] = [-(b.z - a.z) / len, (b.x - a.x) / len];
  const at = (p: { x: number; z: number; h: number }, l: number): number[] => [p.x + rx * l, p.h + lift, p.z + rz * l];
  // Two triangles facing up: a-left, b-left, b-right and a-left, b-right, a-right (right is +l).
  const quad = [at(a, l0), at(a, l1), at(b, l1), at(a, l0), at(b, l1), at(b, l0)].flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(quad, 3));
  g.computeVertexNormals();
  if (g.getAttribute('normal').getY(0) < 0) {
    // Wound the other way for this heading: flip both triangles so the strip faces up.
    const pos = g.getAttribute('position');
    for (const t of [0, 3]) {
      const [x, y, z] = [pos.getX(t + 1), pos.getY(t + 1), pos.getZ(t + 1)];
      pos.setXYZ(t + 1, pos.getX(t + 2), pos.getY(t + 2), pos.getZ(t + 2));
      pos.setXYZ(t + 2, x, y, z);
    }
    g.computeVertexNormals();
  }
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(12).fill(0), 2));
  return paint(g, color);
}

/** Whether a bore's segment i..i+1 is part of the tunnel (in a cut or covered), not the street it starts on. */
function drawn(v: Viaduct, i: number): 'cut' | 'covered' | undefined {
  const [a, b] = [v.points[i]!, v.points[i + 1]!];
  const section = tunnelSection((a.x + b.x) / 2, (a.z + b.z) / 2, (a.h + b.h) / 2);
  return section === 'surface' ? undefined : section;
}

/** The tunnel's concrete and road (non-indexed, vertex-coloured, with normals and uvs), to merge into one mesh. */
export function tunnelParts(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const w = TUNNEL_BORE_WIDTH / 2;
  for (const v of TUNNEL_BORES) {
    for (let i = 0; i + 1 < v.points.length; i++) {
      const section = drawn(v, i);
      if (!section) continue;
      const shade = section === 'covered' ? SHADE : 1;
      out.push(strip(v, i, -w, w, 0.02, dim(ROAD, shade)));
      for (const l of [-w + 0.35, w - 0.35]) out.push(strip(v, i, l - 0.08, l + 0.08, 0.03, dim(LINE, shade)));
    }
  }
  const q = new THREE.Quaternion();
  for (const b of tunnelStatics()) {
    const covered = tunnelCutAt(b.x, b.z) < 0;
    const color = dim(b.kind === 'roof' ? ROOF : CONCRETE, covered ? SHADE : 1);
    const g = new THREE.BoxGeometry(b.hx * 2, b.hy * 2, b.hz * 2).toNonIndexed();
    g.applyQuaternion(q.set(b.q.x, b.q.y, b.q.z, b.q.w)).translate(b.x, b.y, b.z);
    out.push(paint(g, color));
  }
  // A headwall over each covered portal, from the roof's top up to the cut's parapet, across both bores.
  for (const c of TUNNEL_CUTS) {
    for (const x of [c.west, c.east]) {
      const z = (c.north + c.south) / 2;
      // Only the deep end of a cut opens into the tube: just outside it the tunnel is covered.
      const beyond = x + (x === c.west ? -1 : 1);
      if (tunnelCutAt(beyond, z) >= 0) continue;
      const h = headwallRoad(x, z);
      if (h === undefined || h > -0.3 - TUNNEL_HEADROOM / 2) continue;
      const y0 = h + TUNNEL_HEADROOM;
      const y1 = TUNNEL_PARAPET;
      const g = new THREE.BoxGeometry(TUNNEL_WALL, y1 - y0, TUNNEL_HALF * 2).toNonIndexed().translate(x, (y0 + y1) / 2, z);
      out.push(paint(g, CONCRETE));
    }
  }
  // Each sign's backing: a green panel a little larger than its face, on the headwall.
  for (const sg of tunnelSigns()) {
    const g = new THREE.BoxGeometry(sg.w + 0.2, sg.h + 0.2, 0.1).toNonIndexed();
    g.rotateY(Math.atan2(sg.nx, sg.nz)).translate(sg.x - sg.nx * 0.05, sg.y, sg.z - sg.nz * 0.05);
    out.push(paint(g, SIGN_GREEN));
  }
  return out;
}

/** The signs' faces: a quad each, facing the traffic coming in, mapped to the whole sign texture. */
export function tunnelSignFaces(): THREE.BufferGeometry[] {
  return tunnelSigns().map((sg) => new THREE.PlaneGeometry(sg.w, sg.h).rotateY(Math.atan2(sg.nx, sg.nz)).translate(sg.x + sg.nx * 0.01, sg.y, sg.z + sg.nz * 0.01));
}

/** The sign's face, drawn once on a canvas: white lettering and border on highway green, like the highway's guide signs. */
function signTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  g.fillStyle = '#0b6b3a';
  g.fillRect(0, 0, 1024, 256);
  g.strokeStyle = '#f4f4ef';
  g.lineWidth = 10;
  g.strokeRect(14, 14, 996, 228);
  g.fillStyle = '#f4f4ef';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 120px "Arial Narrow", Arial, sans-serif';
  g.fillText(TUNNEL_NAME, 512, 134, 940);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The road's height at a cut's end, from the nearest point of either bore. */
function headwallRoad(x: number, z: number): number | undefined {
  let best: { d: number; h: number } | undefined;
  for (const v of TUNNEL_BORES) for (const p of v.points) {
    const d = Math.hypot(p.x - x, p.z - z);
    if (!best || d < best.d) best = { d, h: p.h };
  }
  return best && best.d < TUNNEL_HALF + 2 ? best.h : undefined;
}

/** The ceiling lights: a short bright panel down the middle of each covered bore, every few points. */
export function tunnelLights(): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  for (const v of TUNNEL_BORES) {
    for (let i = 0; i + 1 < v.points.length; i += LIGHT_EVERY) {
      if (drawn(v, i) !== 'covered') continue;
      const g = strip(v, i, -0.25, 0.25, TUNNEL_HEADROOM - 0.06, LIGHT);
      // Face down, at the ceiling.
      const pos = g.getAttribute('position');
      for (const t of [0, 3]) {
        const [x, y, z] = [pos.getX(t + 1), pos.getY(t + 1), pos.getZ(t + 1)];
        pos.setXYZ(t + 1, pos.getX(t + 2), pos.getY(t + 2), pos.getZ(t + 2));
        pos.setXYZ(t + 2, x, y, z);
      }
      g.computeVertexNormals();
      out.push(g);
    }
  }
  return out;
}

/** The tunnel's plan bounds (x0, x1, z0, z1). */
function bounds(): [number, number, number, number] {
  const xs = TUNNEL_BORES.flatMap((v) => v.points.map((p) => p.x));
  const zs = TUNNEL_BORES.flatMap((v) => v.points.map((p) => p.z));
  return [Math.min(...xs) - TUNNEL_HALF, Math.max(...xs) + TUNNEL_HALF, Math.min(...zs) - TUNNEL_HALF, Math.max(...zs) + TUNNEL_HALF];
}

export class TunnelView {
  readonly group = new THREE.Group();
  private readonly shell = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  private readonly glow = new THREE.MeshBasicNodeMaterial({ color: LIGHT });
  private readonly signs = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, color: 0xffffff });
  private readonly sheet = signTexture();
  private readonly reach: number;
  private readonly box = bounds();
  private warm = WARM_FRAMES;

  /** Hidden once the camera is `drawDistance` from the tunnel's plan bounds. */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'mudshark-tunnel';
    const add = (parts: THREE.BufferGeometry[], material: THREE.Material, name: string): THREE.Mesh => {
      const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, material);
      for (const p of parts) p.dispose();
      mesh.name = name;
      this.group.add(mesh);
      return mesh;
    };
    const shell = add(tunnelParts(), this.shell, 'tunnel-shell');
    shell.castShadow = shadows;
    shell.receiveShadow = true;
    add(tunnelLights(), this.glow, 'tunnel-lights');
    if (this.sheet) this.signs.map = this.sheet;
    else this.signs.color.setHex(SIGN_GREEN);
    add(tunnelSignFaces(), this.signs, 'tunnel-signs');
  }

  update(camera: THREE.Vector3): void {
    // Drawn wherever the camera is for the first few frames, so its geometry is on the GPU from the start rather than
    // uploaded the first time someone drives near (the soak counts that as growth).
    if (this.warm > 0) {
      this.warm--;
      this.group.visible = true;
      return;
    }
    const [x0, x1, z0, z1] = this.box;
    const dx = Math.max(x0 - camera.x, 0, camera.x - x1);
    const dz = Math.max(z0 - camera.z, 0, camera.z - z1);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    this.shell.dispose();
    this.glow.dispose();
    this.signs.dispose();
    this.sheet?.dispose();
    this.group.removeFromParent();
  }
}
