import type { StaticBox } from '../casino/geometry';
import { ISLA_OUTLINE, ISLA_X } from './isla-larga';
import type { Area } from './isla-districts';

/**
 * Isla Larga's boardwalk (docs/FORK-ROADMAP.md, A7): a timber deck along the top of the east beach, from the north
 * street's corner to the south street's, following the shore just inland of the dry sand, with a rail on its sea side
 * broken by steps down to the beach, and a paved promenade on its land side with benches and lamps. The casinos and
 * resorts (A8, A9) face it across the promenade.
 *
 * The deck and promenade are flush with the ground (walk and drive straight on). The benches and lamp posts are
 * colliders (islaBoardwalkStatics); the rail is drawn only, so nobody is caught on the wrong side of it.
 */

/** How far inland of the coast the deck's sea edge runs, its width, and the promenade's width inland of it. */
export const BOARDWALK = { inland: 10, deck: 6, promenade: 5, north: -78, south: 62 } as const;
/** Steps down to the sand every this many metres along the rail: a gap this wide. */
export const BOARDWALK_STEP_EVERY = 24;
export const BOARDWALK_STEP_WIDTH = 3;

export interface WalkStation {
  /** The deck's sea edge here, and the outward (seaward) unit normal. */
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** Distance along the deck from its north end (m). */
  s: number;
}

/** Stations along the deck's sea edge, north to south, about 3 m apart, from the coast's points (smoothed normals). */
function stations(): WalkStation[] {
  const n = ISLA_OUTLINE.length;
  const picks: number[] = [];
  ISLA_OUTLINE.forEach(([x, z], i) => {
    if (x > ISLA_X + 197 && z >= BOARDWALK.north - 4 && z <= BOARDWALK.south + 4) picks.push(i);
  });
  // The outline runs counter-clockwise; down the east shore that is north to south. Sort by z to be sure.
  const raw = picks.map((i) => {
    const [ax, az] = ISLA_OUTLINE[(i - 3 + n) % n]!;
    const [bx, bz] = ISLA_OUTLINE[(i + 3) % n]!;
    const len = Math.hypot(bx - ax, bz - az);
    const [nx, nz] = [(bz - az) / len, -(bx - ax) / len];
    const [px, pz] = ISLA_OUTLINE[i]!;
    return { x: px - nx * BOARDWALK.inland, z: pz - nz * BOARDWALK.inland, nx, nz, s: 0 };
  });
  raw.sort((a, b) => a.z - b.z);
  // The coast wanders a little point to point; a boardwalk is built in long smooth runs, so average it out.
  const W = 4;
  const smooth = raw.map((_, i) => {
    const win = raw.slice(Math.max(0, i - W), i + W + 1);
    const k = win.length;
    const nx = win.reduce((a, p) => a + p.nx, 0) / k;
    const nz = win.reduce((a, p) => a + p.nz, 0) / k;
    const len = Math.hypot(nx, nz);
    return { x: win.reduce((a, p) => a + p.x, 0) / k, z: win.reduce((a, p) => a + p.z, 0) / k, nx: nx / len, nz: nz / len, s: 0 };
  });
  const out = smooth.filter((p) => p.z >= BOARDWALK.north && p.z <= BOARDWALK.south);
  for (let i = 1; i < out.length; i++) out[i]!.s = out[i - 1]!.s + Math.hypot(out[i]!.x - out[i - 1]!.x, out[i]!.z - out[i - 1]!.z);
  return out;
}

export const BOARDWALK_LINE: readonly WalkStation[] = stations();
export const BOARDWALK_LENGTH = BOARDWALK_LINE[BOARDWALK_LINE.length - 1]!.s;

/** A point `inward` m land-side of the deck's sea edge at station i. */
export const inwardOf = (p: WalkStation, inward: number): { x: number; z: number } => ({ x: p.x - p.nx * inward, z: p.z - p.nz * inward });

/** Where the line is at distance s along it (and its normal there), between stations. */
export function boardwalkAt(s: number): WalkStation {
  const L = BOARDWALK_LINE;
  let i = 1;
  while (i < L.length - 1 && L[i]!.s < s) i++;
  const [a, b] = [L[i - 1]!, L[i]!];
  const t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1)));
  const nx = a.nx + (b.nx - a.nx) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  const k = Math.hypot(nx, nz);
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: nx / k, nz: nz / k, s };
}

/** Where the rail is open for steps down to the sand: centres along the deck. */
export const BOARDWALK_STEPS: readonly number[] = Array.from({ length: Math.floor(BOARDWALK_LENGTH / BOARDWALK_STEP_EVERY) }, (_, i) => (i + 0.5) * BOARDWALK_STEP_EVERY).filter((s) => s < BOARDWALK_LENGTH - 4);

/** A bench (on the promenade, its back to the land, looking out to sea) or a lamp post: position and yaw. */
export interface BoardwalkFixture {
  kind: 'bench' | 'lamp';
  x: number;
  z: number;
  /** Turn about +Y (a bench's front, local +x, turns to (cos, -sin): out to sea). */
  yaw: number;
}

export const PROMENADE_BENCH = { length: 1.8, depth: 0.6, seat: 0.45, back: 0.9 } as const;
export const PROMENADE_LAMP = { height: 4.2 } as const;

export const BOARDWALK_FIXTURES: readonly BoardwalkFixture[] = (() => {
  const out: BoardwalkFixture[] = [];
  for (let s = 6; s < BOARDWALK_LENGTH - 3; s += 12) {
    const p = boardwalkAt(s);
    const yaw = Math.atan2(-p.nz, p.nx);
    // Lamps and benches alternate along the promenade's sea edge, against the deck.
    const at = inwardOf(p, BOARDWALK.deck + 0.6);
    out.push({ kind: (s - 6) % 24 === 0 ? 'lamp' : 'bench', x: at.x, z: at.z, yaw });
  }
  return out;
})();

export function islaBoardwalkStatics(): StaticBox[] {
  return BOARDWALK_FIXTURES.map((f) =>
    f.kind === 'bench'
      ? { x: f.x, y: PROMENADE_BENCH.back / 2, z: f.z, hx: PROMENADE_BENCH.depth / 2, hy: PROMENADE_BENCH.back / 2, hz: PROMENADE_BENCH.length / 2, ry: f.yaw }
      : { x: f.x, y: PROMENADE_LAMP.height / 2, z: f.z, hx: 0.08, hy: PROMENADE_LAMP.height / 2, hz: 0.08 },
  );
}

/** The boardwalk's bounds on the ground, for the client's draw range and the tests. */
export const BOARDWALK_BOUNDS: Area = (() => {
  const pts = BOARDWALK_LINE.flatMap((p) => [p, inwardOf(p, BOARDWALK.deck + BOARDWALK.promenade)]);
  return { west: Math.min(...pts.map((p) => p.x)), east: Math.max(...pts.map((p) => p.x)), north: Math.min(...pts.map((p) => p.z)), south: Math.max(...pts.map((p) => p.z)) };
})();

/** The promenade's land edge (x) at a given z, for fitting what faces it (the casinos and resorts). */
export function promenadeEdgeX(z: number): number {
  const L = BOARDWALK_LINE;
  let best = L[0]!;
  for (const p of L) if (Math.abs(p.z - z) < Math.abs(best.z - z)) best = p;
  return inwardOf(best, BOARDWALK.deck + BOARDWALK.promenade).x;
}
