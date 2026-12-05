import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gateShelterStatics, GATE_SHELTER, TERMINAL, TERMINAL_DESKS, TERMINAL_ENTRANCE_Z, TERMINAL_GATE_X, TERMINAL_SEATS, terminalShell } from '@game/shared';
import { paint } from './rental-shack-view';
import { boardCasings, boardSheet, terminalBoards } from './airport-terminal-boards';

/**
 * The airport terminal (shared world/airport-terminal.ts has the plan and colliders): a white concrete hall with a
 * glazed front on the spur road under a canopy, check-in desks and seat rows inside, airside doors to the south, and
 * the boarding shelter on the gate stand across the apron road. Two draws (the building and shelter merged into one
 * mesh with vertex colours, the name boards into one mesh on one sheet), hidden past the draw distance.
 */
const WALL = 0xe6e4dc;
const TRIM = 0xb9bbb6;
const GLASS = 0x1f3c48;
const FRAME = 0x2a2e31;
const DESK = 0x35506b;
const DESK_TOP = 0xd9d9d4;
const SEAT = 0x2f5d8a;
const BOARD = 0x10161a;

const solid = (g: THREE.BufferGeometry, color: number): THREE.BufferGeometry => paint(g.index ? g.toNonIndexed() : g, color);
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number): THREE.BufferGeometry =>
  solid(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), color);

/** The name boards: where each stands, its size (m) and its part of the sheet (u0, v0, u1, v1; v up). */
export const TERMINAL_SIGNS = [
  { id: 'name', face: 'east', at: TERMINAL_ENTRANCE_Z, y: 7.1, width: 22, height: 2.2, uv: [0, 0.5, 1, 1] },
  { id: 'departures', face: 'east', at: TERMINAL_ENTRANCE_Z, y: 4.45, width: 6.4, height: 0.9, uv: [0, 0, 0.5, 0.5] },
  { id: 'gates', face: 'south', at: TERMINAL_GATE_X, y: 3.9, width: 6.4, height: 0.9, uv: [0.5, 0, 1, 0.5] },
  { id: 'gates-shelter', face: 'shelter', at: TERMINAL_GATE_X, y: GATE_SHELTER.clear - 0.45, width: 5.4, height: 0.76, uv: [0.5, 0, 1, 0.5] },
] as const;

/** The terminal's and the shelter's drawn parts (non-indexed, vertex-coloured), to merge into one mesh. */
export function terminalParts(): THREE.BufferGeometry[] {
  const { west: w, east: e, north: n, south: s, height: h, roof, door, doorHead } = TERMINAL;
  const out: THREE.BufferGeometry[] = [];
  for (const b of terminalShell()) out.push(box(b.x - b.hx, b.x + b.hx, b.y - b.hy, b.y + b.hy, b.z - b.hz, b.z + b.hz, WALL));
  // Roof: a parapet round the slab's edge and a raised lantern along the hall's middle.
  out.push(box(w - 0.3, e + 0.3, h + roof, h + roof + 0.5, n - 0.3, n, TRIM), box(w - 0.3, e + 0.3, h + roof, h + roof + 0.5, s, s + 0.3, TRIM));
  out.push(box(w - 0.3, w, h + roof, h + roof + 0.5, n, s, TRIM), box(e, e + 0.3, h + roof, h + roof + 0.5, n, s, TRIM));
  out.push(box(w + 6, e - 6, h + roof, h + roof + 1.6, n + 10, s - 10, TRIM), box(w + 5.6, e - 5.6, h + roof + 1.6, h + roof + 1.9, n + 9.6, s - 9.6, WALL));
  // The landside front: glazing each side of the entrance from knee height to the name board, in frames.
  const [ez0, ez1] = [TERMINAL_ENTRANCE_Z - door / 2, TERMINAL_ENTRANCE_Z + door / 2];
  for (const [z0, z1] of [[n + 1.5, ez0 - 0.8], [ez1 + 0.8, s - 1.5]] as const) {
    out.push(box(e, e + 0.06, 0.7, 5.6, z0, z1, GLASS));
    for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 4) out.push(box(e, e + 0.12, 0.7, 5.6, z - 0.07, z + 0.07, FRAME));
    for (const y of [0.7, 3.1, 5.6]) out.push(box(e, e + 0.12, y - 0.06, y + 0.06, z0, z1, FRAME));
  }
  // The entrance: a dark frame, and a canopy out over the pavement on two slim posts.
  out.push(box(e, e + 0.15, 0, doorHead + 0.15, ez0 - 0.2, ez0, FRAME), box(e, e + 0.15, 0, doorHead + 0.15, ez1, ez1 + 0.2, FRAME), box(e, e + 0.15, doorHead, doorHead + 0.2, ez0, ez1, FRAME));
  out.push(box(e, e + 3.6, 3.75, 3.95, ez0 - 2, ez1 + 2, TRIM));
  for (const z of [ez0 - 1.7, ez1 + 1.7]) out.push(solid(new THREE.CylinderGeometry(0.07, 0.07, 3.75, 8).translate(e + 3.3, 3.75 / 2, z), FRAME));
  // The airside wall: a band of glazing either side of the gates' doors, and their frame.
  const [gx0, gx1] = [TERMINAL_GATE_X - door / 2, TERMINAL_GATE_X + door / 2];
  for (const [x0, x1] of [[w + 1.5, gx0 - 0.8], [gx1 + 0.8, e - 1.5]] as const) {
    out.push(box(x0, x1, 1.0, 3.2, s, s + 0.06, GLASS));
    for (let x = x0; x <= x1 + 0.01; x += (x1 - x0) / 4) out.push(box(x - 0.07, x + 0.07, 1.0, 3.2, s, s + 0.12, FRAME));
  }
  out.push(box(gx0 - 0.2, gx0, 0, doorHead + 0.15, s, s + 0.15, FRAME), box(gx1, gx1 + 0.2, 0, doorHead + 0.15, s, s + 0.15, FRAME), box(gx0, gx1, doorHead, doorHead + 0.2, s, s + 0.15, FRAME));
  // Inside: the check-in desks (a blue front under a pale top, a divider between positions) and the seat rows with
  // their backs, and the lit boards' casings (their faces are airport-terminal-boards.ts).
  const d = TERMINAL_DESKS;
  out.push(box(d.x0, d.x1, 0, d.top - 0.06, d.z0, d.z1, DESK), box(d.x0 - 0.05, d.x1 + 0.1, d.top - 0.06, d.top, d.z0 - 0.05, d.z1 + 0.05, DESK_TOP));
  for (let z = d.z0; z <= d.z1 + 0.01; z += 3) out.push(box(d.x0, d.x1, d.top, d.top + 0.35, z - 0.04, z + 0.04, TRIM));
  for (const c of boardCasings()) out.push(solid(c, BOARD));
  const b = TERMINAL_SEATS;
  for (const z of b.rows) {
    out.push(box(b.x0, b.x1, b.top - 0.1, b.top, z - b.depth / 2, z + b.depth / 2, SEAT), box(b.x0, b.x1, b.top, b.top + 0.45, z - 0.05, z + 0.05, SEAT));
    for (let x = b.x0 + 0.2; x < b.x1; x += 2.4) out.push(box(x, x + 0.08, 0, b.top - 0.1, z - 0.4, z + 0.4, FRAME));
  }
  // The boarding shelter: its posts and roof (the colliders), a fascia and a bench along the back.
  const g = GATE_SHELTER;
  const shelter = gateShelterStatics();
  shelter.forEach((p, i) => out.push(box(p.x - p.hx, p.x + p.hx, p.y - p.hy, p.y + p.hy, p.z - p.hz, p.z + p.hz, i < 4 ? FRAME : TRIM)));
  out.push(box(g.west + 1, g.east - 1, 0.4, 0.5, g.south - 1.2, g.south - 0.6, SEAT));
  for (let x = g.west + 1.2; x < g.east - 1; x += 3) out.push(box(x, x + 0.08, 0, 0.4, g.south - 1.15, g.south - 0.65, FRAME));
  return out;
}

/** The name boards as one geometry, each on its part of the sheet. */
export function terminalSigns(): THREE.BufferGeometry {
  const { east: e, south: s } = TERMINAL;
  const faces = TERMINAL_SIGNS.map((sign) => {
    const g = new THREE.PlaneGeometry(sign.width, sign.height);
    if (sign.face === 'east') g.rotateY(Math.PI / 2).translate(e + (sign.id === 'departures' ? 3.63 : 0.14), sign.y, sign.at);
    else if (sign.face === 'south') g.translate(sign.at, sign.y, s + 0.18);
    // The shelter's board faces the terminal (north), on the roof's edge.
    else g.rotateY(Math.PI).translate(sign.at, sign.y, GATE_SHELTER.north - 0.52);
    const uv = g.getAttribute('uv');
    const [u0, v0, u1, v1] = sign.uv;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + uv.getX(k) * (u1 - u0), v0 + uv.getY(k) * (v1 - v0));
    return g;
  });
  const merged = mergeGeometries(faces, false)!;
  for (const f of faces) f.dispose();
  return merged;
}

/** The sheet: the airport's name across the top half; DEPARTURES and GATES side by side below. */
function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 204;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  const family = '"Arial Black", Impact, Arial, sans-serif';
  const fit = (text: string, x: number, y: number, size: number, room: number) => {
    g.font = `900 ${size}px ${family}`;
    const wide = g.measureText(text).width;
    if (wide > room) g.font = `900 ${Math.floor((size * room) / wide)}px ${family}`;
    g.fillText(text, x, y);
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#16384a';
  g.fillRect(0, 0, 1024, 102);
  g.fillStyle = '#f3f1ea';
  fit('INTERNATIONAL AIRPORT', 512, 53, 70, 960);
  g.fillStyle = '#10161a';
  g.fillRect(0, 102, 1024, 102);
  g.fillStyle = '#f2c230';
  fit('DEPARTURES', 256, 155, 56, 460);
  fit('GATES 1 – 2', 768, 155, 56, 460);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class AirportTerminalView {
  readonly group = new THREE.Group();
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly reach: number;

  /** Hidden past `drawDistance` from the hall. */
  constructor(shadows: boolean, drawDistance: number) {
    this.reach = drawDistance;
    this.group.name = 'airport-terminal';
    const parts = terminalParts();
    const hall = new THREE.Mesh(mergeGeometries(parts, false)!, new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 }));
    for (const p of parts) p.dispose();
    hall.name = 'terminal-hall';
    hall.castShadow = shadows;
    hall.receiveShadow = true;
    this.group.add(hall);
    this.materials.push(hall.material as THREE.Material);

    const sheet = signSheet();
    const face = new THREE.MeshStandardNodeMaterial({ roughness: 0.6, metalness: 0 });
    if (sheet) {
      face.map = sheet;
      this.textures.push(sheet);
    } else face.color.set(0x16384a);
    const signs = new THREE.Mesh(terminalSigns(), face);
    signs.name = 'terminal-signs';
    this.group.add(signs);
    this.materials.push(face);

    // The lit boards inside, glowing from their own sheet (their casings are in the hall's mesh).
    const glow = new THREE.MeshStandardNodeMaterial({ color: 0x000000, roughness: 0.3, metalness: 0 });
    const boards = boardSheet();
    if (boards) {
      glow.emissiveMap = boards;
      glow.emissive.set(0xffffff);
      this.textures.push(boards);
    } else glow.emissive.set(BOARD);
    const screens = new THREE.Mesh(terminalBoards(), glow);
    screens.name = 'terminal-boards';
    this.group.add(screens);
    this.materials.push(glow);
  }

  update(camera: THREE.Vector3): void {
    const dx = Math.max(TERMINAL.west - camera.x, 0, camera.x - TERMINAL.east);
    const dz = Math.max(TERMINAL.north - camera.z, 0, camera.z - TERMINAL.south);
    this.group.visible = Math.hypot(dx, dz) < this.reach;
  }

  dispose(): void {
    this.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
