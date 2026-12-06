import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cameraFar, cameraPosition, color, exp, float, mix, positionGeometry, select, smoothstep, texture, uniform, uv, vec3 } from 'three/tsl';
import { HAZE_DAY_COLOR, HAZE_NIGHT_COLOR } from './skyline';
import { rampParts, rampProxyParts } from './ramp-geometry';
import {
  CARRIAGEWAY, CROSSING_Z, DIVIDER_HEIGHT, EB_Z, girderDepth, HIGHWAY_DECK_WIDTH, HIGHWAY_PIER_XS, PIER_COLUMN, HIGHWAY_EAST, HIGHWAY_PROFILE, HIGHWAY_WEST, HIGHWAY_WIDTH,
  type Viaduct, INNER_SHOULDER, ISLA_WEST_SHORE, LANE_WIDTH, MEDIAN, MEDIAN_BARRIER_WIDTH, PARAPET_END, RAMP_OPENINGS, VIADUCT_BARRIER, VIADUCT_BARRIER_WIDTH, WATER_LEVEL, WB_Z,
} from '@game/shared';

/**
 * The Isla Larga highway's bridge (docs/PLAN.md, "Isla Larga fixed highway"): one concrete box girder carrying both
 * carriageways and a sidewalk each side over hammerhead piers, with a low jersey median and low barriers between the
 * road and the sidewalks (all solid, all jumpable: shared isla-highway.ts), F-shape parapets with a steel rail at the
 * deck's edges, painted lanes, median lamps and the signs. All code-built from the shared profile, no downloads.
 *
 * Near the camera it's drawn in cells, each one mesh for the road, one for the concrete and steel and one for the signs
 * and paint, shown within the tier's near range. Past that a low-detail proxy takes over, squeezed in past the far
 * plane like the far shore (skyline.ts), so the bridge stands on the horizon from the city and never pops.
 */

const CELL = 300;
/** Frames every cell is drawn after the view is built (see HighwayView.warm). */
const WARM_FRAMES = 3;
/** Stations along the deck (m): the 4 km crest's chord over 16 m is 8 mm off the profile, unseen, and Low's triangle
 * budget at the spawn has no room for finer. */
const STEP = 16;
/** The girder's cross-section: deck slab, cantilevers and the box under them (from the deck's edges in). */
const SLAB = 0.3;
const CANTILEVER = 3;
const BOX_INSET = 4.2;
/** Half the deck, parapet face to parapet face, and half the roadway between the traffic barriers' outer faces. */
const DECK_HALF = HIGHWAY_DECK_WIDTH / 2;
const ROAD_HALF = HIGHWAY_WIDTH / 2;
/** Where each sidewalk barrier's centre stands, out from the centre line. */
const KERB_BARRIER = ROAD_HALF - VIADUCT_BARRIER_WIDTH / 2;
/** The sidewalks' paving stands this far over the road (m): a hair, so it reads as its own surface without a step. */
const PAVING = 0.03;
/** Piers (shared world/isla-highway.ts). */
export const PIER_XS: readonly number[] = HIGHWAY_PIER_XS;
/** The lamps down the median, every 48 m. */
const LAMP_SPACING = 48;
const LAMP_HEIGHT = 11;
/** Lane paint: the stripes' width, and the lane line's dashes (10 ft on, 30 ft off, as on a US highway). */
const STRIPE = 0.15;
const DASH = 3;
const DASH_GAP = 9;

type Part = THREE.BufferGeometry;
type Section = [[number, number], [number, number]];

/**
 * Sweeps a strip (two cross-section points per station, (u, y): u metres south of the centre line, y over the road)
 * along x on the deck's profile: its own vertices, crisp edges. Its faces look away from `from` (u, y).
 */
function strip(xs: readonly number[], at: (x: number) => Section, from: [number, number] = [0, -1], lift = 0): Part {
  const pos: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  xs.forEach((x, i) => {
    const h = HIGHWAY_PROFILE(x) + lift;
    const [[u0, y0], [u1, y1]] = at(x);
    pos.push(x, h + y0, CROSSING_Z + u0, x, h + y1, CROSSING_Z + u1);
    const across = Math.hypot(u1 - u0, y1 - y0);
    uvs.push(x - HIGHWAY_WEST, 0, x - HIGHWAY_WEST, across);
    if (i > 0) {
      const a = (i - 1) * 2;
      index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  orientOut(g, at(xs[0]!), from);
  g.computeVertexNormals();
  return g;
}

/** Winds a strip's faces to look away from `from` (u, y) in the cross-section. */
function orientOut(g: Part, section: Section, from: [number, number]): void {
  const [[u0, y0], [u1, y1]] = section;
  const [du, dy] = [u1 - u0, y1 - y0];
  // With indices (a, a+2, a+1): edge1 = +x, edge2 = (0, dy, du): normal = edge1 × edge2 = (0, -du, dy) in (x, y, z).
  const n = [dy, -du];
  // Outward: away from `from`, from the strip's midpoint, in (u, y).
  const out = [(u0 + u1) / 2 - from[0], (y0 + y1) / 2 - from[1]];
  if (n[0]! * out[0]! + n[1]! * out[1]! >= 0) return;
  const arr = g.getIndex()!.array as Uint16Array | Uint32Array;
  for (let k = 0; k < arr.length; k += 3) [arr[k + 1], arr[k + 2]] = [arr[k + 2]!, arr[k + 1]!];
}

/** A closed outline (u, y) swept along xs: each edge a strip facing out of the outline's centre. */
function sweep(xs: readonly number[], outline: readonly [number, number][], centre: [number, number], lift = 0): Part[] {
  const parts: Part[] = [];
  for (let k = 0; k + 1 < outline.length; k++) parts.push(strip(xs, () => [outline[k]!, outline[k + 1]!], centre, lift));
  return parts;
}

/** An axis-aligned box from its centre and size. */
const box = (cx: number, cy: number, cz: number, sx: number, sy: number, sz: number): Part => metres(new THREE.BoxGeometry(sx, sy, sz).translate(cx, cy, cz));

/** UVs in world metres on each face's two largest axes, so the concrete's texture keeps one scale on every box. */
function metres(g: Part): Part {
  const p = g.getAttribute('position');
  const n = g.getAttribute('normal');
  const uvs = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const [ax, ay, az] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    if (ay >= ax && ay >= az) uvs.setXY(i, p.getX(i), p.getZ(i));
    else if (ax >= az) uvs.setXY(i, p.getZ(i), p.getY(i));
    else uvs.setXY(i, p.getX(i), p.getY(i));
  }
  return g;
}

/** Stations from x0 to x1 every STEP, ending exactly on both and on the parapets' end. */
function stations(x0: number, x1: number, step = STEP): number[] {
  const n = Math.max(1, Math.ceil((x1 - x0) / step));
  const xs: number[] = [];
  for (let i = 0; i <= n; i++) xs.push(x0 + ((x1 - x0) * i) / n);
  if (PARAPET_END > x0 && PARAPET_END < x1) xs.push(PARAPET_END);
  return [...new Set(xs)].sort((a, b) => a - b);
}

/** The road over x0..x1: the roadway between the sidewalk barriers on the bridge, the boulevard's width past it. */
export function roadParts(x0: number, x1: number): Part[] {
  return [strip(stations(x0, x1), () => [[-ROAD_HALF, 0], [ROAD_HALF, 0]], [0, -1])];
}

/** A jersey barrier's outline (u, y) centred on `u`, `width` at its foot and `height` tall. */
function jersey(u: number, width: number, height: number): [number, number][] {
  const w = width / 2;
  return [[u - w, 0], [u - w * 0.55, height * 0.4], [u - 0.08, height], [u + 0.08, height], [u + w * 0.55, height * 0.4], [u + w, 0]];
}

/** The stretches of x0..x1 that have the deck's edge barriers: all of it but the ramps' openings (both sides alike). */
export function closedRuns(x0: number, x1: number): [number, number][] {
  const runs: [number, number][] = [];
  let at = x0;
  for (const o of RAMP_OPENINGS) {
    const [a, b] = [HIGHWAY_WEST + o.s0, HIGHWAY_WEST + o.s1];
    if (b <= at || a >= x1) continue;
    if (a > at) runs.push([at, a]);
    at = b;
  }
  if (x1 > at) runs.push([at, x1]);
  return runs.filter(([a, b]) => b - a > 0.1);
}

/** The girder, sidewalks, barriers, parapets and rails over x0..x1. */
export function deckParts(x0: number, x1: number): Part[] {
  const parts: Part[] = [];
  const xs = stations(x0, x1);
  // The girder: slab edges, cantilever soffits, the box's webs and floor.
  const section = (x: number): [number, number][] => {
    const d = girderDepth(x);
    const h = DECK_HALF;
    return [[-h, 0], [-h, -SLAB], [-h + CANTILEVER, -SLAB - 0.05], [-h + BOX_INSET, -d], [h - BOX_INSET, -d], [h - CANTILEVER, -SLAB - 0.05], [h, -SLAB], [h, 0]];
  };
  // Every face looks away from a point just over the deck: down and out (the cantilevers' soffits included, which a
  // point inside the box would turn up into the deck).
  for (let k = 0; k + 1 < 8; k++) parts.push(strip(xs, (x) => { const s = section(x); return [s[k]!, s[k + 1]!]; }, [0, 0.5]));
  // Everything on top runs only while the road is up on structure.
  const px1 = Math.min(x1, PARAPET_END);
  if (px1 - x0 <= 1) return parts;
  const pxs = stations(x0, px1);
  for (const side of [-1, 1] as const) {
    // The sidewalk's paving, from the barrier to the parapet.
    parts.push(strip(pxs, () => [[side * ROAD_HALF, PAVING], [side * (DECK_HALF - VIADUCT_BARRIER_WIDTH), PAVING]], [side * ROAD_HALF, -1]));
    // The parapet (F-shape, 1.1 m) at the deck's edge, and a steel rail on it.
    const e = side * DECK_HALF;
    const w = VIADUCT_BARRIER_WIDTH;
    const f: [number, number][] = [[e - side * w, 0], [e - side * (w - 0.12), 0.33], [e - side * 0.18, VIADUCT_BARRIER], [e, VIADUCT_BARRIER], [e, 0]];
    // Its faces look out of its own section, so the face towards the sidewalk faces the sidewalk (drawn the other way
    // round, the road side was culled and the parapet looked see-through).
    const r = e - side * 0.1;
    // Its outer face, top and inner face (nobody sees under it).
    const rail: [number, number][] = [[r + side * 0.05, VIADUCT_BARRIER + 0.12], [r + side * 0.05, VIADUCT_BARRIER + 0.24], [r - side * 0.05, VIADUCT_BARRIER + 0.24], [r - side * 0.05, VIADUCT_BARRIER + 0.12]];
    // Open where Cayo Pilar's ramps run alongside (shared RAMP_OPENINGS): no parapet, rail or sidewalk barrier there.
    for (const [a, b] of closedRuns(x0, px1)) {
      const rxs = stations(a, b);
      parts.push(...sweep(rxs, f, [side * (DECK_HALF - VIADUCT_BARRIER_WIDTH / 2), 0.5]));
      parts.push(...sweep(rxs, rail, [r, VIADUCT_BARRIER + 0.18]));
      // The sidewalk's own barrier, a low jersey between it and the traffic.
      parts.push(...sweep(rxs, jersey(side * KERB_BARRIER, VIADUCT_BARRIER_WIDTH, DIVIDER_HEIGHT), [side * KERB_BARRIER, 0.3], 0.005));
    }
  }
  // The median: a low jersey barrier, jumpable.
  parts.push(...sweep(pxs, jersey(0, MEDIAN_BARRIER_WIDTH, DIVIDER_HEIGHT), [0, 0.3], 0.005));
  return parts;
}

/** Piers standing in x0..x1: a column (or a pile where the deck is low) and a hammerhead cap under the girder. */
export function pierParts(x0: number, x1: number, seabed: (x: number, z: number) => number): Part[] {
  const parts: Part[] = [];
  for (const x of PIER_XS) {
    if (x < x0 || x >= x1) continue;
    const top = HIGHWAY_PROFILE(x) - girderDepth(x);
    const foot = Math.min(seabed(x, CROSSING_Z), WATER_LEVEL - 1);
    // The cap as deep as the air under the girder allows, up to 2 m; where there's no room the columns meet the girder.
    const capDepth = Math.min(2, Math.max(0, top - (WATER_LEVEL + 0.3)));
    if (capDepth > 0.4) parts.push(box(x, top - capDepth / 2, CROSSING_Z, 3.5, capDepth, HIGHWAY_DECK_WIDTH - 6));
    const capBottom = top - (capDepth > 0.4 ? capDepth : 0);
    // Two columns, one under each carriageway's middle.
    for (const z of [WB_Z, EB_Z]) parts.push(box(x, (foot + capBottom) / 2, z, PIER_COLUMN.x, capBottom - foot, PIER_COLUMN.z));
  }
  return parts;
}

/** Where the median lamps stand (x), every LAMP_SPACING along the bridge. */
export function lampXs(): number[] {
  const xs: number[] = [];
  for (let x = HIGHWAY_WEST + 20; x < PARAPET_END - 5; x += LAMP_SPACING) xs.push(x);
  return xs;
}

/** Median lamps in x0..x1: a pole on the median barrier, an arm and head over each carriageway. */
export function lampParts(x0: number, x1: number): Part[] {
  const parts: Part[] = [];
  for (const x of lampXs()) {
    if (x < x0 || x >= x1) continue;
    const h = HIGHWAY_PROFILE(x);
    parts.push(box(x, h + DIVIDER_HEIGHT + 0.15, CROSSING_Z, 0.5, 0.3, 0.5));
    parts.push(box(x, h + LAMP_HEIGHT / 2, CROSSING_Z, 0.24, LAMP_HEIGHT, 0.24));
    for (const side of [-1, 1]) {
      const top = new THREE.Vector3(x, h + LAMP_HEIGHT, CROSSING_Z);
      const end = new THREE.Vector3(x, h + LAMP_HEIGHT + 0.3, CROSSING_Z + side * 3.2);
      parts.push(strut(top, end, 0.12, 0.12));
      parts.push(box(x, h + LAMP_HEIGHT + 0.2, CROSSING_Z + side * 3.5, 0.45, 0.16, 0.9));
    }
  }
  return parts;
}

/** A box of section w x d from point a to point b (lamp arms). */
function strut(a: THREE.Vector3, b: THREE.Vector3, w: number, d: number): Part {
  const dir = b.clone().sub(a);
  const g = new THREE.BoxGeometry(w, dir.length(), d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
  return metres(g);
}

/** Lane paint's two colours, as points on the sign sheet (u, v; v down from the top, as the sheet is drawn). */
const PAINT_WHITE: [number, number] = [64 / 1024, 464 / 768];
const PAINT_YELLOW: [number, number] = [192 / 1024, 464 / 768];

/** A painted stripe from xa to xb at u (m south of the centre line), its UVs all on one colour of the sheet. */
function stripe(xa: number, xb: number, u: number, paint: [number, number]): Part {
  const g = strip(stations(xa, xb), () => [[u - STRIPE / 2, 0], [u + STRIPE / 2, 0]], [u, -1], 0.012);
  const uvs = g.getAttribute('uv');
  for (let i = 0; i < uvs.count; i++) uvs.setXY(i, paint[0], 1 - paint[1]);
  return g;
}

/** The lane paint over x0..x1: yellow edge lines by the median, white ones by the shoulders, dashed lines between lanes. */
export function paintParts(x0: number, x1: number): Part[] {
  const parts: Part[] = [];
  const end = Math.min(x1, PARAPET_END);
  if (end - x0 <= 1) return parts;
  const inner = MEDIAN / 2 + INNER_SHOULDER;
  for (const side of [-1, 1]) {
    parts.push(stripe(x0, end, side * inner, PAINT_YELLOW));
    parts.push(stripe(x0, end, side * (inner + 2 * LANE_WIDTH), PAINT_WHITE));
    for (let x = Math.ceil((x0 - HIGHWAY_WEST) / (DASH + DASH_GAP)) * (DASH + DASH_GAP) + HIGHWAY_WEST; x + DASH <= end; x += DASH + DASH_GAP) {
      parts.push(stripe(x, x + DASH, side * (inner + LANE_WIDTH), PAINT_WHITE));
    }
  }
  return parts;
}

/** A sign's place and which picture on the sheet it shows. */
interface SignSpot {
  x: number;
  z: number;
  /** Faces traffic coming this way along x (+1 eastbound: the face looks west). */
  facing: 1 | -1;
  kind: 'limit' | 'isla' | 'mainland' | 'airport';
  /** Overhead on a gantry over the carriageway, or on a post on the shoulder. */
  overhead: boolean;
}

/** The signs: 65 mph limits after each end, and green guide signs on gantries over each carriageway. */
export const SIGNS: readonly SignSpot[] = [
  { x: 150, z: EB_Z + CARRIAGEWAY / 2 - 1.2, facing: 1, kind: 'limit', overhead: false },
  { x: ISLA_WEST_SHORE - 30, z: WB_Z - CARRIAGEWAY / 2 + 1.2, facing: -1, kind: 'limit', overhead: false },
  // Isla Larga straight on eastbound; the mainland straight on westbound.
  { x: 110, z: EB_Z, facing: 1, kind: 'isla', overhead: true },
  { x: ISLA_WEST_SHORE + 40, z: WB_Z, facing: -1, kind: 'mainland', overhead: true },
];

/** Where each picture sits on the sheet (u0, v0, u1, v1) and its size in the world (m). */
const SHEET: Record<SignSpot['kind'], { uv: [number, number, number, number]; w: number; h: number }> = {
  limit: { uv: [0, 0, 0.25, 320 / 768], w: 1.2, h: 1.5 },
  isla: { uv: [0.25, 0, 1, 1 / 3], w: 9, h: 3 },
  mainland: { uv: [0.25, 1 / 3, 1, 2 / 3], w: 9, h: 3 },
  airport: { uv: [0.25, 2 / 3, 1, 1], w: 9, h: 3 },
};

/** The sign faces, drawn once on a canvas: US-style (MUTCD) speed limit, green guide signs with arrows, and the paint. */
function signSheet(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 768;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  // Speed limit: white, black border and text, 256 x 320.
  g.fillStyle = '#f4f4ef';
  g.fillRect(0, 0, 256, 320);
  g.strokeStyle = '#111';
  g.lineWidth = 10;
  g.strokeRect(12, 12, 232, 296);
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.font = '700 46px "Arial Narrow", Arial, sans-serif';
  g.fillText('SPEED', 128, 80);
  g.fillText('LIMIT', 128, 132);
  g.font = '700 132px "Arial Narrow", Arial, sans-serif';
  g.fillText('65', 128, 270);
  // Lane paint under it: road-marking white and yellow patches (paintParts samples their middles).
  g.fillStyle = '#e8e6df';
  g.fillRect(0, 400, 128, 128);
  g.fillStyle = '#d9a21b';
  g.fillRect(128, 400, 128, 128);
  // Guide signs: green, white border, white lettering and an up arrow.
  const guide = (y: number, lines: string[]) => {
    g.fillStyle = '#0b6b3a';
    g.fillRect(256, y, 768, 256);
    g.strokeStyle = '#f4f4ef';
    g.lineWidth = 8;
    g.strokeRect(268, y + 12, 744, 232);
    g.fillStyle = '#f4f4ef';
    g.textAlign = 'left';
    g.font = '600 64px "Arial Narrow", Arial, sans-serif';
    lines.forEach((t, i) => g.fillText(t, 300, y + 110 + i * 78));
    g.save();
    g.translate(930, y + 128);
    g.beginPath();
    g.moveTo(0, -88);
    g.lineTo(44, -18);
    g.lineTo(16, -18);
    g.lineTo(16, 88);
    g.lineTo(-16, 88);
    g.lineTo(-16, -18);
    g.lineTo(-44, -18);
    g.closePath();
    g.fill();
    g.restore();
  };
  guide(0, ['Isla Larga', 'Straight on']);
  guide(256, ['Mainland', 'Downtown']);
  guide(512, ['Airport', 'Via Isla Larga']);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The signs' faces (on the sheet) and their posts and gantries (concrete and steel). */
export function signParts(x0: number, x1: number): { faces: Part[]; frames: Part[] } {
  const faces: Part[] = [];
  const frames: Part[] = [];
  for (const s of SIGNS) {
    if (s.x < x0 || s.x >= x1) continue;
    const h = HIGHWAY_PROFILE(s.x);
    const sheet = SHEET[s.kind];
    const y = s.overhead ? h + 6.2 + sheet.h / 2 : h + 2.1 + sheet.h / 2;
    const face = new THREE.PlaneGeometry(sheet.w, sheet.h);
    const [u0, v0, u1, v1] = sheet.uv;
    const uvs = face.getAttribute('uv');
    // PlaneGeometry's corners: (0,1) (1,1) (0,0) (1,0) in uv; the sheet's v runs down from the top.
    uvs.setXY(0, u0, 1 - v0);
    uvs.setXY(1, u1, 1 - v0);
    uvs.setXY(2, u0, 1 - v1);
    uvs.setXY(3, u1, 1 - v1);
    // Faces -x for eastbound traffic (they come from the west), +x for westbound.
    face.rotateY(s.facing > 0 ? -Math.PI / 2 : Math.PI / 2);
    face.translate(s.x - s.facing * 0.06, y, s.z);
    faces.push(face);
    frames.push(box(s.x + s.facing * 0.02, y, s.z, 0.08, sheet.h, sheet.w));
    if (s.overhead) {
      // The gantry's legs stand on the median barrier and on the sidewalk barrier, clear of the traffic.
      const out = Math.sign(s.z - CROSSING_Z);
      const legs = [CROSSING_Z, CROSSING_Z + out * KERB_BARRIER];
      for (const z of legs) frames.push(box(s.x + s.facing * 0.4, h + 4.6, z, 0.35, 9.2, 0.35));
      frames.push(box(s.x + s.facing * 0.4, h + 6.0, (legs[0]! + legs[1]!) / 2, 0.5, 0.6, KERB_BARRIER));
    } else {
      frames.push(box(s.x + s.facing * 0.04, h + 1.6, s.z, 0.12, 3.2, 0.12));
    }
  }
  return { faces, frames };
}

/** The far proxy: the whole bridge in a few hundred triangles (deck boxes and piers). */
export function proxyParts(): Part[] {
  const parts: Part[] = [];
  const xs = stations(HIGHWAY_WEST, HIGHWAY_EAST, 40);
  for (let i = 0; i + 1 < xs.length; i++) {
    const [x, xe] = [xs[i]!, xs[i + 1]!];
    if (xe - x < 1) continue;
    const [h0, h1] = [HIGHWAY_PROFILE(x), HIGHWAY_PROFILE(xe)];
    const d = Math.min(girderDepth(x), girderDepth(xe));
    // A little inside the near cells' deck, so where both draw the near one wins.
    const a = new THREE.Vector3(x, h0 - d / 2 - 0.1, CROSSING_Z);
    const b = new THREE.Vector3(xe, h1 - d / 2 - 0.1, CROSSING_Z);
    const g = new THREE.BoxGeometry(a.distanceTo(b), d - 0.2, HIGHWAY_DECK_WIDTH - 0.4);
    g.rotateZ(Math.atan2(h1 - h0, xe - x));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, CROSSING_Z);
    parts.push(metres(g));
  }
  for (const x of PIER_XS) {
    const top = HIGHWAY_PROFILE(x) - girderDepth(x) - 0.1;
    // Only to the waterline: drawn nearer than the far sea (squeeze), anything under water would show through it.
    const foot = WATER_LEVEL - 0.2;
    if (top - 0.5 < WATER_LEVEL) continue;
    parts.push(box(x, (foot + top) / 2, CROSSING_Z, 2.4, top - foot, HIGHWAY_DECK_WIDTH - 8));
  }
  return parts;
}

/**
 * The squeeze past the far plane (skyline.ts): each vertex drawn in along its sight line, so the picture is the same and
 * only the depth changes. Everything nearer than 80 % of the far plane is untouched.
 */
function squeeze(m: THREE.NodeMaterial, at: THREE.Node<"vec3"> = positionGeometry): void {
  const toVertex = at.sub(cameraPosition).length().max(1);
  const from = cameraFar.mul(0.8);
  const span = cameraFar.mul(0.17);
  const squeezed = from.add(span.mul(float(1).sub(exp(toVertex.sub(from).div(span).negate()))));
  // Squeezed a few per cent nearer again than the skyline's sea, so the sea's big cells don't hide it.
  const k = select(toVertex.lessThan(from), float(1), squeezed.mul(0.96).div(toVertex));
  m.positionNode = cameraPosition.add(at.sub(cameraPosition).mul(k));
}

/** The pool of light each median lamp throws on its carriageway at night (m across), and how far out from the median. */
const POOL_SIZE = 16;
const POOL_OUT = 6;

/** A soft round pool of light (additive), as base-view's floodlit concrete. */
function poolTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = typeof c.getContext === 'function' ? c.getContext('2d') : null;
  if (!g) return null;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // Sodium-ish warm white, as the city's street lamps.
  r.addColorStop(0, 'rgba(255,226,180,1)');
  r.addColorStop(0.4, 'rgba(255,214,160,0.5)');
  r.addColorStop(1, 'rgba(255,206,150,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export interface HighwayMaterials {
  asphalt: THREE.Material;
  concrete: THREE.Material;
}

/** Near-detail range by tier: the cells within it are drawn in full; the proxy draws beyond (m). */
export const NEAR_RANGE = { low: 300, medium: 450, high: 650 } as const;

export class HighwayView {
  readonly group = new THREE.Group();
  private readonly cells: { x0: number; x1: number; z0: number; z1: number; group: THREE.Group }[] = [];
  private readonly geometries: Part[] = [];
  private readonly materials: THREE.Material[] = [];
  private readonly textures: THREE.Texture[] = [];
  private readonly nearCut = uniform(0);
  /**
   * Updates left that draw every cell: each one's buffers go up to the GPU with the first frames, not when the camera
   * first nears it minutes in (a hitch, and what the soak would read as growth), as the street furniture does.
   */
  private warm = WARM_FRAMES;
  private readonly haze = uniform(HAZE_DAY_COLOR.clone());
  /** Night: lamp lenses, light pools on the deck and the signs' glow. */
  private readonly lampGlow = uniform(0);
  private readonly signGlow = uniform(0);
  private readonly night: THREE.Object3D[] = [];
  private poolMaterial: THREE.MeshBasicNodeMaterial | null = null;
  /** Triangles in the far proxy (for the perf report). */
  readonly proxyTriangles: number;

  constructor(
    materials: HighwayMaterials,
    seabed: (x: number, z: number) => number,
    private readonly near: number,
    /** Ramps off the highway (Cayo Pilar's, shared pilar-ramps.ts): drawn in the cells their stretches fall in, in the same meshes. */
    ramps: readonly Viaduct[] = [],
  ) {
    this.group.name = 'highway';
    // The road over the last metres on Isla Larga lies on the boulevard's asphalt: offset so it wins.
    const road = (materials.asphalt as THREE.MeshStandardNodeMaterial).clone();
    Object.assign(road, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    road.name = 'highway-road';
    const sheet = signSheet();
    const signs = new THREE.MeshStandardNodeMaterial({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide });
    if (sheet) {
      signs.map = sheet;
      this.textures.push(sheet);
      // At night the faces and the paint stand out a little in the dark (retroreflective, in headlights we don't cast).
      signs.emissiveNode = texture(sheet, uv()).rgb.mul(this.signGlow);
    } else {
      // No canvas (tests): plain white.
      signs.color = new THREE.Color(0xe8e6df);
    }
    signs.name = 'highway-signs';
    this.materials.push(road, signs);

    for (let x0 = HIGHWAY_WEST; x0 < HIGHWAY_EAST; x0 += CELL) {
      const x1 = Math.min(HIGHWAY_EAST, x0 + CELL);
      const { faces, frames } = signParts(x0, x1);
      const group = new THREE.Group();
      group.name = `highway-${x0}`;
      // The ramps' stretches in this cell go into its own road and structure meshes: no draws of their own.
      const here = ramps.map((v) => rampParts(v, x0, x1, seabed, () => false));
      let [z0, z1] = [CROSSING_Z - DECK_HALF, CROSSING_Z + DECK_HALF];
      for (const v of ramps) for (const p of v.points) if (p.x >= x0 && p.x < x1) [z0, z1] = [Math.min(z0, p.z - v.width / 2), Math.max(z1, p.z + v.width / 2)];
      const meshes: [Part[], THREE.Material, string][] = [
        [[...roadParts(x0, x1), ...here.flatMap((r) => r.road)], road, 'road'],
        [[...deckParts(x0, x1), ...pierParts(x0, x1, seabed), ...lampParts(x0, x1), ...frames, ...here.flatMap((r) => r.structure)], materials.concrete, 'structure'],
        [[...faces, ...paintParts(x0, x1)], signs, 'signs'],
      ];
      for (const [parts, material, part] of meshes) {
        if (!parts.length) continue;
        // Paint and sign faces carry only position and uv; the rest normals too: merge like with like.
        for (const p of parts) if (!p.getAttribute('normal')) p.computeVertexNormals();
        const merged = mergeGeometries(parts);
        for (const p of parts) p.dispose();
        this.geometries.push(merged);
        const mesh = new THREE.Mesh(merged, material);
        mesh.name = part;
        mesh.receiveShadow = part !== 'signs';
        group.add(mesh);
      }
      this.cells.push({ x0, x1, z0, z1, group });
      this.group.add(group);
    }

    // The far proxy: one mesh, squeezed past the far plane, cut out where the near cells draw.
    const proxy = mergeGeometries([...proxyParts(), ...ramps.flatMap(rampProxyParts)]);
    this.geometries.push(proxy);
    this.proxyTriangles = proxy.index!.count / 3;
    const far = new THREE.MeshStandardNodeMaterial({ roughness: 0.85, metalness: 0 });
    squeeze(far);
    // The skyline's aerial perspective (skyline.ts), from the true distance, so it melts into the haze with the far shore.
    const trueDist = positionGeometry.sub(cameraPosition).length();
    const amount = float(0.04).add(smoothstep(float(250), float(3000), trueDist).mul(0.62));
    far.colorNode = mix(color(0xbdb9b0), this.haze, amount);
    far.emissiveNode = this.haze.mul(amount).mul(0.35);
    // Inside the near range the cells draw: there the proxy is cut away (by plan distance from the camera).
    const plan = positionGeometry.xz.sub(cameraPosition.xz).length();
    far.alphaTest = 0.5;
    far.opacityNode = select(plan.lessThan(this.nearCut), float(0), float(1));
    far.name = 'highway-far';
    this.materials.push(far);
    const proxyMesh = new THREE.Mesh(proxy, far);
    proxyMesh.name = 'highway-far';
    proxyMesh.frustumCulled = false;
    this.group.add(proxyMesh);
    this.addNight();
  }

  /** The night's meshes, hidden by day (no draws): lamp lenses and the pools under them. */
  private addNight(): void {
    const xs = lampXs();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const slope = (x: number) => Math.atan2(HIGHWAY_PROFILE(x + 1) - HIGHWAY_PROFILE(x - 1), 2);

    // A lens facing down under each head: warm white, bright enough to read as lit.
    const lensGeom = new THREE.PlaneGeometry(0.36, 0.8).rotateX(Math.PI / 2);
    const lensMat = new THREE.MeshBasicNodeMaterial();
    lensMat.colorNode = vec3(1, 0.9, 0.72).mul(this.lampGlow);
    lensMat.name = 'highway-lamp-lens';
    const lenses = new THREE.InstancedMesh(lensGeom, lensMat, xs.length * 2);
    // Pools on the road below each head, tilted to the grade.
    const poolMap = poolTexture();
    const poolGeom = new THREE.PlaneGeometry(POOL_SIZE, POOL_SIZE).rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -12 });
    if (poolMap) {
      poolMat.map = poolMap;
      this.textures.push(poolMap);
    }
    poolMat.name = 'highway-light-pools';
    this.poolMaterial = poolMat;
    const pools = new THREE.InstancedMesh(poolGeom, poolMat, xs.length * 2);
    let i = 0;
    for (const x of xs) {
      const h = HIGHWAY_PROFILE(x);
      q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), slope(x));
      for (const side of [-1, 1]) {
        lenses.setMatrixAt(i, m.compose(new THREE.Vector3(x, h + LAMP_HEIGHT + 0.11, CROSSING_Z + side * 3.5), q, one));
        pools.setMatrixAt(i, m.compose(new THREE.Vector3(x, h + 0.04, CROSSING_Z + side * POOL_OUT), q, one));
        i++;
      }
    }
    for (const mesh of [lenses, pools]) {
      mesh.computeBoundingSphere();
      mesh.receiveShadow = false;
      mesh.castShadow = false;
    }
    lenses.name = 'highway-lamp-lenses';
    pools.name = 'highway-light-pools';
    this.geometries.push(lensGeom, poolGeom);
    this.materials.push(lensMat, poolMat);
    for (const o of [lenses, pools]) {
      o.visible = false;
      this.night.push(o);
      this.group.add(o);
    }
  }

  /** Once a frame: near cells on within range of the camera, the proxy cut back to match. */
  update(cameraX: number, cameraZ: number): void {
    if (this.warm > 0) {
      this.warm--;
      for (const c of this.cells) c.group.visible = true;
      this.nearCut.value = 1e9;
      return;
    }
    let cut = Infinity;
    for (const c of this.cells) {
      const dx = cameraX < c.x0 ? c.x0 - cameraX : cameraX > c.x1 ? cameraX - c.x1 : 0;
      const dz = cameraZ < c.z0 ? c.z0 - cameraZ : cameraZ > c.z1 ? cameraZ - c.z1 : 0;
      const d = Math.hypot(dx, dz);
      c.group.visible = d < this.near;
      // The proxy may draw only past every visible cell's far end: cut it at the nearest invisible cell.
      if (!c.group.visible) cut = Math.min(cut, d);
    }
    this.nearCut.value = Number.isFinite(cut) ? Math.max(0, cut - 1) : 1e9;
  }

  /** The haze follows the skyline's from day to night; after dusk the lamps, pools and signs come on. */
  setNight(night: number): void {
    this.haze.value.copy(HAZE_DAY_COLOR).lerp(HAZE_NIGHT_COLOR, night);
    this.lampGlow.value = night * 6;
    this.signGlow.value = night * 0.35;
    if (this.poolMaterial) this.poolMaterial.opacity = night * 0.42;
    for (const o of this.night) o.visible = night > 0.05;
  }

  /** Near cells drawn now (tests and the perf report). */
  visibleCells(): number {
    return this.cells.filter((c) => c.group.visible).length;
  }

  dispose(): void {
    for (const g of this.geometries) g.dispose();
    for (const m of this.materials) m.dispose();
    for (const t of this.textures) t.dispose();
    this.group.removeFromParent();
  }
}
