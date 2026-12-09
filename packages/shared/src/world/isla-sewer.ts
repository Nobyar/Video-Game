import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';

/**
 * Isla Larga's storm drain (docs/FORK-ROADMAP.md, line A12): a tunnel mouth in the grass south of the boulevard, where
 * the highway comes down onto the island, and a walk-in sewer below the street. Plan (x east, z south, metres):
 *
 *  - The mouth is an open cut running east, a stair down its west end to the sewer's floor and parapets round it, with
 *    bollards across the top of the stair so nothing on wheels goes in. At its east end the sewer goes under its roof
 *    through a portal in a concrete headwall.
 *  - The sewer runs on east under the ground, then turns south under the shore avenue and runs down it to a dead end
 *    with a grated outfall in its end wall. A shallow channel runs down the middle between two walkways.
 *
 * The island's ground is a heightfield (viaduct-physics.ts isleField). It is sunk under the drain and the band round it
 * (sunkIslaField) and capped again at street level by slabs (the sewer's roof, and aprons round the cut), so the ground
 * people walk and drive on up top is where it was. Inside, the floor is the floor (islaSewerFloor) and the bay leaves it
 * alone: the drain is below the sea's level, so it is a dry volume (islaSewerDryAt) like the Mudshark Tunnel's.
 */
export const ISLA_SEWER_NAME = 'Isla storm drain';
/** The floor's height, the clear height over it, and the roof slab over that (its top is street level, 0). */
export const SEWER_FLOOR = -3.2;
export const SEWER_ROOF = 0.4;
export const SEWER_CEILING = -SEWER_ROOF;
/** The inside width, the walls' thickness, and the cut's parapet over the ground. */
export const SEWER_WIDTH = 3.6;
export const SEWER_WALL = 0.5;
export const SEWER_PARAPET = 1.1;
/** The channel down the middle: its width (the walkways are either side). */
export const SEWER_CHANNEL = 1.2;
/** The mouth's stair: steps from the ground down to the floor, each this deep. */
export const SEWER_STEPS = 13;
export const SEWER_TREAD = 0.32;
export const SEWER_RISE = -SEWER_FLOOR / SEWER_STEPS;
/** How far round the drain the island's ground is sunk under its slabs: two heightfield steps. */
export const SEWER_BAND = 4;

const Z0 = 14.2;
const Z1 = Z0 + SEWER_WIDTH;
/** The mouth: the open cut, its stair at the west end. */
export const SEWER_CUT: Area = { west: ISLA_X + 24, east: ISLA_X + 33, north: Z0, south: Z1 };
/** The sewer: east from the portal under the ground, then south under the shore avenue's west lane to the dead end. */
export const SEWER_RUNS: readonly Area[] = [
  { west: SEWER_CUT.east, east: ISLA_X + 44.8, north: Z0, south: Z1 },
  { west: ISLA_X + 44.8 - SEWER_WIDTH, east: ISLA_X + 44.8, north: Z0, south: 56 },
];
/** Every part of the inside: the cut and the covered runs. */
export const SEWER_INSIDE: readonly Area[] = [SEWER_CUT, ...SEWER_RUNS];
/** Everything the drain takes up, its band included. */
export const ISLA_SEWER_BOUNDS: Area = {
  west: Math.min(...SEWER_INSIDE.map((a) => a.west)) - SEWER_BAND,
  east: Math.max(...SEWER_INSIDE.map((a) => a.east)) + SEWER_BAND,
  north: Math.min(...SEWER_INSIDE.map((a) => a.north)) - SEWER_BAND,
  south: Math.max(...SEWER_INSIDE.map((a) => a.south)) + SEWER_BAND,
};

const inArea = (a: Area, x: number, z: number, pad = 0): boolean => x > a.west - pad && x < a.east + pad && z > a.north - pad && z < a.south + pad;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** Whether (x, z) is inside the drain: 'cut' (open to the sky), 'covered', or undefined. */
export function sewerSection(x: number, z: number): 'cut' | 'covered' | undefined {
  if (inArea(SEWER_CUT, x, z)) return 'cut';
  return SEWER_RUNS.some((a) => inArea(a, x, z)) ? 'covered' : undefined;
}

/** The top of the mouth's stair step at x (the ground, 0, west of it; the floor past its foot). */
export function sewerStairTop(x: number): number {
  const i = Math.floor((x - SEWER_CUT.west) / SEWER_TREAD);
  if (i < 0) return 0;
  return i >= SEWER_STEPS ? SEWER_FLOOR : -(i + 1) * SEWER_RISE;
}

/**
 * The lowest anyone can stand at (x, z) with feet at y, inside the drain: the floor in the cut, and under the roof for
 * anyone below it (on the roof is the street). Undefined outside it.
 */
export function islaSewerFloor(x: number, z: number, y: number): number | undefined {
  const s = sewerSection(x, z);
  if (s === 'cut') return SEWER_FLOOR;
  if (s === 'covered' && y < SEWER_CEILING - 0.2) return SEWER_FLOOR;
  return undefined;
}

/** The dry volume: inside the drain (its walls included) from under its floor up past the street. The bay leaves it alone. */
export function islaSewerDryAt(x: number, y: number, z: number): boolean {
  if (y < SEWER_FLOOR - 1 || y > 1.5) return false;
  return SEWER_INSIDE.some((a) => inArea(a, x, z, SEWER_WALL));
}

/** One part of the drain's structure, for the colliders and the view. */
export interface SewerPart extends StaticBox {
  kind: 'floor' | 'wall' | 'roof' | 'apron' | 'step' | 'headwall' | 'bollard';
}

/** Rectangles [west, east, north, south] with a hole taken out of them, as rectangles side by side. */
function cutOut(r: Area, hole: Area): Area[] {
  if (hole.east <= r.west || hole.west >= r.east || hole.south <= r.north || hole.north >= r.south) return [r];
  const [w, e, n, s] = [Math.max(r.west, hole.west), Math.min(r.east, hole.east), Math.max(r.north, hole.north), Math.min(r.south, hole.south)];
  const out: Area[] = [
    { west: r.west, east: w, north: r.north, south: r.south },
    { west: e, east: r.east, north: r.north, south: r.south },
    { west: w, east: e, north: r.north, south: n },
    { west: w, east: e, north: s, south: r.south },
  ];
  return out.filter((a) => a.east - a.west > 1e-3 && a.south - a.north > 1e-3);
}

/** The bollards across the top of the stair: centres along z. */
export const SEWER_BOLLARDS: readonly number[] = [Z0 + 0.5, (Z0 + Z1) / 2, Z1 - 0.5];
export const SEWER_BOLLARD = { size: 0.3, height: 1, x: SEWER_CUT.west - 0.5 } as const;

/**
 * The drain's structure: its floor, walls, roof, the aprons that cap the sunk ground round the cut, the stair, the
 * headwall over the portal and the bollards. All solid; the floor, roof, aprons and steps are ground.
 */
export function sewerParts(): SewerPart[] {
  const out: SewerPart[] = [];
  const W = SEWER_WALL;
  const part = (kind: SewerPart['kind'], b: StaticBox): void => void out.push({ kind, ...b });
  const [A, B] = [SEWER_RUNS[0]!, SEWER_RUNS[1]!];
  const C = SEWER_CUT;
  // The floor slab under the whole inside.
  for (const a of SEWER_INSIDE) part('floor', box(a.west, a.east, SEWER_FLOOR - 0.3, SEWER_FLOOR, a.north, a.south));
  // The cut's walls, up to the parapet (its west end is the stair's top: open).
  part('wall', box(C.west, C.east, SEWER_FLOOR, SEWER_PARAPET, C.north - W, C.north));
  part('wall', box(C.west, C.east, SEWER_FLOOR, SEWER_PARAPET, C.south, C.south + W));
  // The covered runs' walls, up to the roof: the outside of the L.
  part('wall', box(A.west, B.east + W, SEWER_FLOOR, 0, A.north - W, A.north));
  part('wall', box(A.west, B.west, SEWER_FLOOR, 0, A.south, A.south + W));
  part('wall', box(B.west - W, B.west, SEWER_FLOOR, 0, A.south, B.south + W));
  part('wall', box(B.east, B.east + W, SEWER_FLOOR, 0, B.north - W, B.south + W));
  part('wall', box(B.west, B.east, SEWER_FLOOR, 0, B.south, B.south + W));
  // The roof and the aprons: everything sunk round the drain capped at street level, but the cut.
  for (const a of SEWER_INSIDE) {
    const band = { west: a.west - SEWER_BAND, east: a.east + SEWER_BAND, north: a.north - SEWER_BAND, south: a.south + SEWER_BAND };
    for (const r of cutOut(band, C)) part(a === C ? 'apron' : 'roof', box(r.west, r.east, -SEWER_ROOF, 0, r.north, r.south));
  }
  // The stair, each step solid down to the floor.
  for (let i = 0; i < SEWER_STEPS; i++) {
    const x0 = C.west + i * SEWER_TREAD;
    part('step', box(x0, x0 + SEWER_TREAD, SEWER_FLOOR, -(i + 1) * SEWER_RISE, C.north, C.south));
  }
  // The headwall over the portal, from the roof's underside up to the parapet.
  part('headwall', box(C.east, C.east + 0.4, SEWER_CEILING, SEWER_PARAPET, C.north - W, C.south + W));
  // The bollards.
  const h = SEWER_BOLLARD.size / 2;
  for (const z of SEWER_BOLLARDS) part('bollard', box(SEWER_BOLLARD.x - h, SEWER_BOLLARD.x + h, 0, SEWER_BOLLARD.height, z - h, z + h));
  return out;
}

/** Which of the drain's parts are ground (people stand on them, as the land's slab). */
export const isSewerGround = (p: SewerPart): boolean => p.kind === 'floor' || p.kind === 'roof' || p.kind === 'apron' || p.kind === 'step';

/**
 * Isla Larga's ground heightfield with the drain sunk into it: every point within one field step of the inside (and so
 * every cell that touches it) lowered under the floor. The ground slopes back up within the band round it, under the
 * roof and aprons. `heights` is the field's own (rows along x, `cols` along z, from x0, z0); the result is a copy.
 */
export function sinkSewer(heights: Float32Array, cols: number, x0: number, z0: number, step: number): Float32Array {
  const out = heights.slice();
  const rows = heights.length / cols;
  const low = SEWER_FLOOR - 0.6;
  for (const a of SEWER_INSIDE) {
    const [i0, i1] = [Math.max(0, Math.ceil((a.west - step - x0) / step)), Math.min(rows - 1, Math.floor((a.east + step - x0) / step))];
    const [j0, j1] = [Math.max(0, Math.ceil((a.north - step - z0) / step)), Math.min(cols - 1, Math.floor((a.south + step - z0) / step))];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out[i * cols + j] = low;
  }
  return out;
}
