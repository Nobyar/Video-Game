import type { StaticBox } from '../casino/geometry';
import { createRng } from '../rng';
import { insideLand, polygonDistance } from './block';
import { CAYO_PILAR, PILAR_MIDDLE, PILAR_ST_FAR_NORTH, PILAR_STREET_WIDTH } from './cayo-pilar';
import { SIDEWALK } from './mainland';

/**
 * Parque Pilar: Cayo Pilar's bayfront park, on the island's north shore between the far north street and the water,
 * where avenues 500 and 580 and the middle avenue end. Lawns under shade trees and palms, stone walks in from the three
 * avenues' ends to a round plaza with a fountain, and three monuments: a white coral-stone obelisk on the point of the
 * bulge, looking out over the bay; a curved colonnade round a bronze armillary sphere in the east lawn; and a bronze
 * anchor on a plinth in the west lawn, to the island's fishermen. Benches round the plaza and along the walks.
 *
 * Shared so the server's colliders and the client's drawing read one plan (client pilar-park-view.ts). Seeded, so every
 * client plants the same trees.
 */
export const PILAR_PARK_NAME = 'Parque Pilar';

/** The park's box on the ground: from the far north street's sidewalk north to the shore (the coast trims it). */
export const PILAR_PARK = { west: 482, east: 652, north: -242, south: PILAR_ST_FAR_NORTH - PILAR_STREET_WIDTH / 2 - SIDEWALK - 1 } as const;
/** Nothing in the park nearer the coast than this (the beach is outside the coast; this keeps the lawn's edge). */
export const PILAR_PARK_SHORE_CLEAR = 6;

/** The round plaza and its fountain: centre, paved radius, and the basin (outer radius, rim height and thickness). */
export const PILAR_PLAZA = { x: 533, z: -197, radius: 10 } as const;
export const PILAR_FOUNTAIN = { radius: 3.4, rim: 0.6, rimThick: 0.4, tiers: [{ r: 1.6, y: 1.3 }, { r: 0.85, y: 2.3 }], top: 3 } as const;

/** The obelisk on the point: its stepped base (half width of each step, top of each), and the shaft (half width at the foot and the top, height of the tip). */
export const PILAR_OBELISK = { x: 533, z: -222, steps: [{ half: 3.6, top: 0.4 }, { half: 3, top: 0.8 }, { half: 2.4, top: 1.2 }], pedestal: { half: 1.7, top: 3.2 }, shaft: { foot: 1.15, top: 0.75 }, tip: 21 } as const;
/** The paved ring round the obelisk. */
export const PILAR_OBELISK_RING = 7.5;

/** The colonnade: a half ring of columns round the armillary sphere, open to the south (the street). */
export const PILAR_COLONNADE = { x: 612, z: -189, radius: 9, columns: 11, column: 0.35, height: 5.2, beam: 0.7 } as const;
/** The armillary sphere on its pedestal in the colonnade's middle. */
export const PILAR_ARMILLARY = { pedestal: 1.1, top: 1.4, radius: 1.3 } as const;
/** The fishermen's anchor on its plinth. */
export const PILAR_ANCHOR = { x: 500, z: -193, plinth: 1.2, top: 1.0, height: 3.2 } as const;

/** A walk: a polyline (x, z) and its width. */
export interface PilarParkWalk {
  points: readonly (readonly [number, number])[];
  width: number;
}

const WALK = 3.5;
const P = PILAR_PLAZA;
const O = PILAR_OBELISK;
const COL = PILAR_COLONNADE;
/** Where a walk meets the plaza's edge coming from (x, z). */
const plazaEdge = (x: number, z: number): [number, number] => {
  const d = Math.hypot(x - P.x, z - P.z);
  return [P.x + ((x - P.x) / d) * (P.radius - 0.5), P.z + ((z - P.z) / d) * (P.radius - 0.5)];
};

/**
 * The walks: in from avenue 500's end (past the anchor), from avenue 580's end, and from the middle avenue's end along
 * the east lawn by the colonnade; from the plaza north to the obelisk's ring; and the promenade round the point.
 */
export const PILAR_PARK_WALKS: readonly PilarParkWalk[] = [
  { points: [[500, PILAR_PARK.south + 1], [504, -184], [516, -191], plazaEdge(516, -191)], width: WALK },
  { points: [[580, PILAR_PARK.south + 1], [572, -184], [553, -192], plazaEdge(553, -192)], width: WALK },
  { points: [[PILAR_MIDDLE - 2, PILAR_PARK.south + 1], [636, -184], [624, -196], [612, -201], [590, -203], [560, -201], plazaEdge(560, -201)], width: WALK },
  { points: [plazaEdge(P.x, P.z - 20), [O.x, O.z + PILAR_OBELISK_RING - 0.5]], width: WALK + 1 },
  { points: [[P.x - P.radius + 0.5, P.z - 3], [506, -206], [512, -218], [O.x - PILAR_OBELISK_RING + 0.5, O.z]], width: 2.5 },
  { points: [[O.x + PILAR_OBELISK_RING - 0.5, O.z], [554, -218], [566, -206], plazaEdge(566, -206)], width: 2.5 },
];

/** How far (x, z) is from a walk's centre line. */
export function parkWalkDistance(w: PilarParkWalk, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < w.points.length; i++) {
    const [ax, az] = w.points[i]!;
    const [bx, bz] = w.points[i + 1]!;
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}

/** Whether (x, z) is on the park's lawn: inside its box and on the island, clear of the shore by `clear`. */
export function inPilarPark(x: number, z: number, clear = PILAR_PARK_SHORE_CLEAR): boolean {
  const b = PILAR_PARK;
  return x > b.west && x < b.east && z > b.north && z < b.south && insideLand(CAYO_PILAR, x, z) && polygonDistance(CAYO_PILAR.outline!, x, z) < -clear;
}

/** A tree: where it stands, its kind (a palm, or a broad shade tree: 0 sea grape, 1 mahogany, 2 poinciana), its size and turn. */
export interface PilarParkTree {
  x: number;
  z: number;
  kind: 'palm' | 'shade';
  /** For shade trees: which species, as above. */
  species: 0 | 1 | 2;
  /** Height to the crown's top, m. */
  height: number;
  yaw: number;
}

/** The monuments' and plaza's keep-clear circles (x, z, radius), for trees and benches. */
const KEEP: readonly (readonly [number, number, number])[] = [
  [P.x, P.z, P.radius + 3],
  [O.x, O.z, PILAR_OBELISK_RING + 3],
  [COL.x, COL.z, COL.radius + 3],
  [PILAR_ANCHOR.x, PILAR_ANCHOR.z, 5],
];

const clearOfWalks = (x: number, z: number, by: number): boolean => PILAR_PARK_WALKS.every((w) => parkWalkDistance(w, x, z) > w.width / 2 + by);
const clearOfKeep = (x: number, z: number, by: number): boolean => KEEP.every(([kx, kz, r]) => Math.hypot(x - kx, z - kz) > r + by);

/** Palms: a ring round the plaza (gaps where the walks come in), and pairs at each entrance. */
function palms(): PilarParkTree[] {
  const out: PilarParkTree[] = [];
  const ring = P.radius + 1.8;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
    const x = P.x + Math.cos(a) * ring;
    const z = P.z + Math.sin(a) * ring;
    if (!clearOfWalks(x, z, 0.8) || !inPilarPark(x, z)) continue;
    out.push({ x, z, kind: 'palm', species: 0, height: 9 + (k % 3), yaw: a });
  }
  // A pair either side of each entrance, a few metres in along the walk's first leg.
  for (const w of PILAR_PARK_WALKS.slice(0, 3)) {
    const [ax, az] = w.points[0]!;
    const [bx, bz] = w.points[1]!;
    const len = Math.hypot(bx - ax, bz - az);
    const [ux, uz] = [(bx - ax) / len, (bz - az) / len];
    for (const s of [-1, 1]) {
      const x = ax + ux * 5 - uz * s * (w.width / 2 + 2);
      const z = az + uz * 5 + ux * s * (w.width / 2 + 2);
      if (inPilarPark(x, z) && clearOfWalks(x, z, 1)) out.push({ x, z, kind: 'palm', species: 0, height: 10, yaw: s });
    }
  }
  return out;
}

/** Shade trees over the lawns: a jittered grid, clear of the walks, the plaza, the monuments and the shore. */
function shadeTrees(taken: readonly PilarParkTree[]): PilarParkTree[] {
  const rng = createRng(0x9a_7c);
  const out: PilarParkTree[] = [];
  const step = 8;
  for (let z = PILAR_PARK.north + 4; z < PILAR_PARK.south - 3; z += step) {
    for (let x = PILAR_PARK.west + 4; x < PILAR_PARK.east - 3; x += step) {
      const tx = x + (rng.next() - 0.5) * step * 0.7;
      const tz = z + (rng.next() - 0.5) * step * 0.7;
      const species = Math.floor(rng.next() * 3) as 0 | 1 | 2;
      const height = 7 + rng.next() * 4;
      const yaw = rng.next() * Math.PI * 2;
      // Leave some of the lawn open, to sit and play in the sun.
      if (rng.next() < 0.15) continue;
      if (!inPilarPark(tx, tz, PILAR_PARK_SHORE_CLEAR + 2) || tz > PILAR_PARK.south - 3) continue;
      if (!clearOfWalks(tx, tz, 2.2) || !clearOfKeep(tx, tz, 1)) continue;
      if ([...taken, ...out].some((t) => Math.hypot(t.x - tx, t.z - tz) < 6)) continue;
      out.push({ x: tx, z: tz, kind: 'shade', species, height, yaw });
    }
  }
  return out;
}

const PALMS = palms();
/** Every tree in the park: the palms first, then the shade trees. */
export const PILAR_PARK_TREES: readonly PilarParkTree[] = [...PALMS, ...shadeTrees(PALMS)];

/** A bench: centre, turn (yaw 0 faces +z: you sit looking south) and length. */
export interface PilarParkBench {
  x: number;
  z: number;
  yaw: number;
}
export const PILAR_PARK_BENCH = { length: 2, depth: 0.6, height: 0.45, back: 0.9 } as const;

/** Facing yaw (0 faces +z) from (x, z) toward (tx, tz). */
const toward = (x: number, z: number, tx: number, tz: number): number => Math.atan2(tx - x, tz - z);

/** Benches: round the plaza facing the fountain, round the obelisk looking at it, and in the colonnade facing the sphere. */
export const PILAR_PARK_BENCHES: readonly PilarParkBench[] = (() => {
  const out: PilarParkBench[] = [];
  const ring = (cx: number, cz: number, r: number, n: number, from: number, keep: (x: number, z: number) => boolean): void => {
    for (let k = 0; k < n; k++) {
      const a = from + (k / n) * Math.PI * 2;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      if (keep(x, z)) out.push({ x, z, yaw: toward(x, z, cx, cz) });
    }
  };
  // Off the walks' lines into the plaza (the walks arrive between them).
  ring(P.x, P.z, P.radius - 2.2, 10, Math.PI / 10, (x, z) => clearOfWalks(x, z, 0.6));
  ring(O.x, O.z, PILAR_OBELISK_RING - 1.6, 8, Math.PI / 8, (x, z) => clearOfWalks(x, z, 0.6));
  // In the colonnade, on its open south side's arc.
  for (const a of [-0.5, 0, 0.5]) {
    const x = COL.x + Math.sin(a) * (COL.radius - 3.2);
    const z = COL.z - Math.cos(a) * (COL.radius - 3.2);
    out.push({ x, z, yaw: toward(x, z, COL.x, COL.z) });
  }
  return out;
})();

/** The colonnade's columns: a half ring north of its centre, end to end. */
export const PILAR_COLONNADE_COLUMNS: readonly { x: number; z: number }[] = Array.from({ length: COL.columns }, (_, i) => {
  const a = Math.PI + (i / (COL.columns - 1)) * Math.PI;
  return { x: COL.x + Math.cos(a) * COL.radius, z: COL.z + Math.sin(a) * COL.radius };
});

const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number, ry?: number): StaticBox => ({ x, y, z, hx, hy, hz, ...(ry !== undefined && { ry }) });

/** The park's solids: the fountain's rim and pedestal, the obelisk, the colonnade's columns and pedestal, the anchor's plinth, the tree trunks and the benches. */
export function pilarParkStatics(): StaticBox[] {
  const out: StaticBox[] = [];
  const F = PILAR_FOUNTAIN;
  const sides = 12;
  const chord = 2 * F.radius * Math.sin(Math.PI / sides);
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const r = F.radius * Math.cos(Math.PI / sides) - F.rimThick / 2;
    // Each chord of the rim, turned to lie along it.
    out.push(box(P.x + Math.cos(a) * r, F.rim / 2, P.z + Math.sin(a) * r, chord / 2, F.rim / 2, F.rimThick / 2, Math.PI / 2 - a));
  }
  out.push(box(P.x, F.top / 2, P.z, 0.35, F.top / 2, 0.35));
  // The obelisk: each step, the pedestal and the shaft (as one box its foot's width: a tapering stone you walk round).
  let y0 = 0;
  for (const s of O.steps) {
    out.push(box(O.x, (y0 + s.top) / 2, O.z, s.half, (s.top - y0) / 2, s.half));
    y0 = s.top;
  }
  out.push(box(O.x, (y0 + O.pedestal.top) / 2, O.z, O.pedestal.half, (O.pedestal.top - y0) / 2, O.pedestal.half));
  out.push(box(O.x, (O.pedestal.top + O.tip) / 2, O.z, O.shaft.foot, (O.tip - O.pedestal.top) / 2, O.shaft.foot));
  for (const c of PILAR_COLONNADE_COLUMNS) out.push(box(c.x, COL.height / 2, c.z, COL.column, COL.height / 2, COL.column));
  out.push(box(COL.x, PILAR_ARMILLARY.top / 2, COL.z, PILAR_ARMILLARY.pedestal / 2, PILAR_ARMILLARY.top / 2, PILAR_ARMILLARY.pedestal / 2));
  out.push(box(PILAR_ANCHOR.x, PILAR_ANCHOR.top / 2, PILAR_ANCHOR.z, PILAR_ANCHOR.plinth, PILAR_ANCHOR.top / 2, PILAR_ANCHOR.plinth));
  // Trunks to the crown (the crowns themselves are leaves: no collider). Palms are the street palms' props (trees.ts).
  for (const t of PILAR_PARK_TREES) if (t.kind === 'shade') out.push(box(t.x, 1.6, t.z, 0.3, 1.6, 0.3));
  const B = PILAR_PARK_BENCH;
  for (const b of PILAR_PARK_BENCHES) out.push(box(b.x, B.height / 2, b.z, B.length / 2, B.height / 2, B.depth / 2, b.yaw));
  return out;
}

/** The park's palms, as the street palms' props take them (trees.ts palmTrees). */
export const parkPalms = (): { x: number; z: number; yaw: number; scale: number }[] => PILAR_PARK_TREES.filter((t) => t.kind === 'palm').map((t) => ({ x: t.x, z: t.z, yaw: t.yaw, scale: t.height / 9 }));
