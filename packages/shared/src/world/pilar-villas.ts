import type { StaticBox } from '../casino/geometry';
import type { Bounds, CanalRect } from './block';
import { PILAR_CANALS, PILAR_LOBE_STREETS, PILAR_STREET_WIDTH } from './cayo-pilar';
import { SIDEWALK } from './mainland';
import { PILAR_FOOTBRIDGES } from './pilar-canals';

/**
 * Las Villas: the luxury homes of Cayo Pilar's canal quarter (pilar-canals.ts). Modern waterfront villas the way the
 * bay builds them: a white ground floor, an upper floor in timber, stone or dark cladding set back or cantilevered
 * over the terrace, floor-to-ceiling glass on the water side, flat roofs with thin overhanging slabs. Their gardens run
 * down to the seawalls, most with a raised plunge pool on a timber deck, palms and clipped hedges.
 *
 * Six stand along the north bank between the street and the main canal, one grand villa on the middle islet, one on
 * each bank south of the main canal, and two on the strip of shore past the south canal. All are two storeys and
 * under 8 m: the airliners come in low over the lobe. Every lot is placed from the canals (PILAR_CANALS) and the lobe's
 * street, so the villas follow them if they move. The footbridges' landings are kept clear.
 *
 * Solid: each villa's two volumes and its pool's coping are box colliders (pilarVillaStatics); the client draws them
 * (client pilar-villas-view.ts).
 */
export const PILAR_VILLAS_NAME = 'Las Villas';

export const PILAR_VILLA = {
  /** The ground floor's height (slab to the upper floor's slab) and the upper floor's, to its roof slab. */
  ground: 3.6,
  upper: 3.3,
  /** A roof slab's thickness, and how far it overhangs the walls. */
  slab: 0.25,
  overhang: 0.45,
  /** A raised plunge pool: its coping's height, and the water's level a little under it. */
  poolWall: 0.55,
  poolWater: 0.45,
  /** No villa is taller than this (the airliners' approach). */
  maxHeight: 8,
} as const;

export type VillaSide = 'n' | 's' | 'e' | 'w';

export interface PilarVilla {
  id: number;
  /** The ground floor's box. */
  ground: Bounds;
  /** The upper floor's box (it may overhang the ground floor on the water side). */
  upper: Bounds;
  /** The side the front door and the drive face, and the side the glass and the terrace face (the water). */
  front: VillaSide;
  water: VillaSide;
  /** A raised plunge pool, if the lot has room for one. */
  pool?: Bounds;
  /** The upper floor's cladding: 0 timber, 1 travertine, 2 dark grey. */
  cladding: 0 | 1 | 2;
  /** The garden (the whole lot): hedges run along its street side. */
  lot: Bounds;
}

const [MAIN, WEST_CUT, EAST_CUT, SOUTH] = PILAR_CANALS.rects as [CanalRect, CanalRect, CanalRect, CanalRect];
const ISLET = PILAR_CANALS.islets[0]!;
/** The lobe's south street (the canal quarter's north edge), and the near face of its sidewalk. */
const STREET = PILAR_LOBE_STREETS[1]!;
const SIDEWALK_FACE = STREET + PILAR_STREET_WIDTH / 2 + SIDEWALK;

/** Room kept clear in front of a footbridge's landing (m), so its walk onto the bank isn't walled off. */
export const VILLA_LANDING_CLEAR = 3.5;
/** The gap from a garden's front hedge to a villa's front wall (the drive and the front garden). */
const FRONT_YARD = 4;

const b = (west: number, east: number, north: number, south: number): Bounds => ({ west, east, north, south });

/** A villa whose upper floor covers `share` of the ground floor across, pushed toward the water and over it by `over`. */
function villa(id: number, ground: Bounds, front: VillaSide, water: VillaSide, share: number, over: number, lot: Bounds, pool?: Bounds): PilarVilla {
  const { west, east, north, south } = ground;
  const [w, d] = [east - west, south - north];
  // Across the water-facing side the upper floor is narrower (share of it), set to one end by id; along it, it reaches
  // from the front wall's set-back to the water side plus the cantilever.
  const ns = water === 'n' || water === 's';
  const span = (ns ? w : d) * share;
  const lo = id % 2 === 0 ? (ns ? west : north) : (ns ? east : south) - span;
  const deep = ns ? d : w;
  const back = 0.25 * deep;
  const upper =
    water === 's' ? b(lo, lo + span, north + back, south + over)
    : water === 'n' ? b(lo, lo + span, north - over, south - back)
    : water === 'e' ? b(west + back, east + over, lo, lo + span)
    : b(west - over, east - back, lo, lo + span);
  return { id, ground, upper, front, water, cladding: (id % 3) as 0 | 1 | 2, lot, ...(pool ? { pool } : {}) };
}

/** The north bank: between the street's sidewalk and the main canal, split at the three footbridges' landings. */
function northBank(): PilarVilla[] {
  const top = SIDEWALK_FACE + FRONT_YARD;
  const seawall = MAIN.north;
  const bottom = seawall - 5.2;
  const bridges = PILAR_FOOTBRIDGES.filter((f) => f.axis === 'ns' && f.z > MAIN.north && f.z < MAIN.south).map((f) => f.x).sort((a, c) => a - c);
  // The end lots run on past the canal's ends, over the banks beside its slipways, toward the shore.
  const edges = [MAIN.west - 3.5, ...bridges.flatMap((x) => [x - VILLA_LANDING_CLEAR, x + VILLA_LANDING_CLEAR]), MAIN.east + 8];
  const lots: [number, number][] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const [w, e] = [edges[i]!, edges[i + 1]!];
    // A stretch room for two splits in half, with a gap between the gardens' houses.
    if (e - w > 24) lots.push([w, (w + e) / 2], [(w + e) / 2, e]);
    else lots.push([w, e]);
  }
  return lots.map(([w, e], i) => {
    const ground = b(w + 1.5, e - 1.5, top, bottom);
    // The pool on the deck behind, between the house and the seawall.
    const pool = b(w + 2.5, Math.min(e - 2.5, w + 2.5 + 7), bottom + 1, seawall - 1);
    return villa(i, ground, 'n', 's', 0.7, 1.2, b(w, e, SIDEWALK_FACE, seawall), pool);
  });
}

/** Every villa: the north bank's, the islet's, the banks either side of the cuts, and the south shore's. */
export const PILAR_VILLAS: readonly PilarVilla[] = (() => {
  const north = northBank();
  let id = north.length;
  const out = [...north];
  // The middle islet: one grand villa in a ring of garden that the four footbridges land on, its pool to one side of the south one.
  const ring = 5;
  out.push(villa(id++, b(ISLET.west + ring, ISLET.east - ring, ISLET.north + ring, ISLET.south - ring - 2.5), 'n', 's', 0.75, 0, ISLET, b(ISLET.west + 2.5, ISLET.west + 9, ISLET.south - ring - 1.8, ISLET.south - ring + 1.2)));
  // South of the main canal, west of the west cut: its pool on the south lawn.
  const sw = b(WEST_CUT.west - 22, WEST_CUT.west - 5, MAIN.south + VILLA_LANDING_CLEAR + 2, MAIN.south + VILLA_LANDING_CLEAR + 16);
  out.push(villa(id++, sw, 'w', 'e', 0.7, 0, b(sw.west - 2, WEST_CUT.west, MAIN.south, SOUTH.north), b(sw.west + 3, sw.west + 11, sw.south + 1.5, sw.south + 4.5)));
  // East of the east cut: the same, mirrored, and pulled in from the narrowing shore.
  const se = b(EAST_CUT.east + 5, EAST_CUT.east + 17, MAIN.south + VILLA_LANDING_CLEAR + 2, MAIN.south + VILLA_LANDING_CLEAR + 15);
  out.push(villa(id++, se, 'e', 'w', 0.7, 0, b(EAST_CUT.east, se.east + 2, MAIN.south, SOUTH.north), b(se.west + 2, se.west + 9, se.south + 1.5, se.south + 4.5)));
  // Past the south canal, either side of its footbridge: on the strip of shore facing the canal.
  const bridgeX = PILAR_FOOTBRIDGES.find((f) => f.axis === 'ns' && f.z > SOUTH.north && f.z < SOUTH.south)!.x;
  const clearOf = VILLA_LANDING_CLEAR + 1.7;
  const ssw = b(SOUTH.west + 10, bridgeX - clearOf, SOUTH.south + 2.5, SOUTH.south + 12);
  out.push(villa(id++, ssw, 's', 'n', 0.65, 1, b(SOUTH.west + 1, bridgeX - 1.3, SOUTH.south, SOUTH.south + 14), b(SOUTH.west + 2, SOUTH.west + 8.5, SOUTH.south + 3, SOUTH.south + 8)));
  const sse = b(bridgeX + clearOf, SOUTH.east - 7.5, SOUTH.south + 2.5, SOUTH.south + 11);
  out.push(villa(id, sse, 's', 'n', 0.7, 1, b(bridgeX + 1.3, SOUTH.east - 4, SOUTH.south, SOUTH.south + 14)));
  return out;
})();

/** A villa's roof line (the upper floor's roof slab's top). */
export const pilarVillaHeight = (): number => PILAR_VILLA.ground + PILAR_VILLA.upper + PILAR_VILLA.slab;

const box = (r: Bounds, y0: number, y1: number): StaticBox => ({ x: (r.west + r.east) / 2, y: (y0 + y1) / 2, z: (r.north + r.south) / 2, hx: (r.east - r.west) / 2, hy: (y1 - y0) / 2, hz: (r.south - r.north) / 2 });

/** The villas' colliders: the two floors (the upper one from its own slab, so the cantilever's underside is open) and the pools' copings. */
export function pilarVillaStatics(): StaticBox[] {
  const { ground, upper, slab, poolWall } = PILAR_VILLA;
  return PILAR_VILLAS.flatMap((v) => [
    box(v.ground, 0, ground + slab),
    box(v.upper, ground, ground + upper + slab),
    ...(v.pool ? [box(v.pool, 0, poolWall)] : []),
  ]);
}

/** Palms in the villas' gardens: a pair by each front door and one by each pool. Appended last to the layout's palms. */
export function villaPalms(): { x: number; z: number; yaw: number; scale: number }[] {
  const out: { x: number; z: number; yaw: number; scale: number }[] = [];
  for (const v of PILAR_VILLAS) {
    const g = v.ground;
    // Out in the front yard, near the lot's sides.
    const [fx, fz] =
      v.front === 'n' ? [[g.west + 1.2, g.east - 1.2], g.north - 2] as const
      : v.front === 's' ? [[g.west + 1.2, g.east - 1.2], g.south + 2] as const
      : v.front === 'w' ? [g.west - 2, [g.north + 1.2, g.south - 1.2]] as const
      : [g.east + 2, [g.north + 1.2, g.south - 1.2]] as const;
    if (Array.isArray(fx)) for (const x of fx as readonly number[]) out.push({ x, z: fz as number, yaw: (v.id * 1.7 + x) % 6.28, scale: 0.85 + (v.id % 3) * 0.08 });
    else for (const z of fz as readonly number[]) out.push({ x: fx as number, z, yaw: (v.id * 1.7 + z) % 6.28, scale: 0.85 + (v.id % 3) * 0.08 });
    if (v.pool) {
      const p = v.pool;
      // Beside one of the pool's ends or sides: the first spot in the garden clear of the house.
      const [cx, cz] = [(p.west + p.east) / 2, (p.north + p.south) / 2];
      const spots: [number, number][] = [[p.east + 1.3, cz], [p.west - 1.3, cz], [cx, p.south + 1.3], [cx, p.north - 1.3]];
      const clear = (x: number, z: number, r: Bounds): boolean => x < r.west - 1 || x > r.east + 1 || z < r.north - 1 || z > r.south + 1;
      const spot = spots.find(([x, z]) => x > v.lot.west + 0.8 && x < v.lot.east - 0.8 && z > v.lot.north + 0.8 && z < v.lot.south - 0.8 && clear(x, z, v.ground) && clear(x, z, v.upper));
      if (spot) out.push({ x: spot[0], z: spot[1], yaw: v.id * 2.1, scale: 1.05 });
    }
  }
  return out;
}

/** The canal quarter's villas exist where the layout has Cayo Pilar's canals. */
export const PILAR_VILLAS_BOUNDS: Bounds = {
  west: Math.min(...PILAR_VILLAS.map((v) => v.lot.west)),
  east: Math.max(...PILAR_VILLAS.map((v) => v.lot.east)),
  north: Math.min(...PILAR_VILLAS.map((v) => v.lot.north)),
  south: Math.max(...PILAR_VILLAS.map((v) => v.lot.south)),
};
