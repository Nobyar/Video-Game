import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';

/**
 * Isla Larga's music stage, the Shoreline Stage: an open-air stage in the island's north-east corner, behind the homes
 * on the east avenue, facing south down the boardwalk across a lawn where a crowd stands. A raised deck under a roof on
 * four truss towers, a back wall along its north edge, speaker stacks at its front corners, stairs up each end at the
 * back, and a mixing desk under a small canopy out on the lawn, facing the stage.
 *
 * Deck, stairs, back wall, towers, roof, speakers and the desk are solid; the deck is reached by its stairs.
 */
export const ISLA_STAGE_SITE: Area = { west: ISLA_X + 205, east: ISLA_X + 224, north: -109, south: -84 };
export const STAGE_NAME = 'Shoreline Stage';

/** The deck: its footprint (the site's north end; its front is the south edge), height, and the roof's height. */
export const STAGE_DECK: Area & { height: number; roof: number } = { west: ISLA_X + 207, east: ISLA_X + 220, north: -108, south: -100, height: 1.4, roof: 7.5 };
/** The back wall along the deck's north edge, up to the roof. */
export const STAGE_WALL = { thick: 0.3 } as const;
/** A truss tower off each end of the deck at its back and its front, square. */
export const STAGE_TOWER = { size: 0.6 } as const;
/** A speaker stack on the ground at each front corner: width (along the front), depth and height. */
export const STAGE_SPEAKER = { width: 1.4, depth: 1.2, height: 3.2 } as const;
/** Stairs up the deck's west and east ends, near the back: width, and each step's rise and tread. */
export const STAGE_STAIRS = { width: 1.4, rise: 0.28, tread: 0.32 } as const;
/** The mixing desk on the lawn: its footprint and height, and its canopy's height. */
export const STAGE_DESK: Area & { height: number; canopy: number } = { west: ISLA_X + 211.5, east: ISLA_X + 215.5, north: -90.5, south: -88, height: 1.05, canopy: 2.6 };
/** The lawn in front of the stage, where a crowd stands: from the speakers to the site's south edge. */
export const STAGE_LAWN: Area = { west: ISLA_STAGE_SITE.west, east: ISLA_STAGE_SITE.east, north: STAGE_DECK.south + STAGE_SPEAKER.depth + 0.5, south: ISLA_STAGE_SITE.south };

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** The towers' footprints: off the deck's west and east ends, at its back and its front. */
export function stageTowers(): { x0: number; x1: number; z0: number; z1: number }[] {
  const D = STAGE_DECK;
  const T = STAGE_TOWER.size;
  return [D.west - T, D.east].flatMap((x0) => [D.north, D.south - T].map((z0) => ({ x0, x1: x0 + T, z0, z1: z0 + T })));
}

/** Steps up the stage from the ground off its west (-1) or east (+1) end, just in front of the back towers. */
export function stageSteps(side: -1 | 1): { x0: number; x1: number; z0: number; z1: number; top: number }[] {
  const D = STAGE_DECK;
  const S = STAGE_STAIRS;
  const n = Math.ceil(D.height / S.rise);
  const rise = D.height / n;
  const z0 = D.north + STAGE_TOWER.size + 0.2;
  const z1 = z0 + S.width;
  const edge = side < 0 ? D.west : D.east;
  const out: { x0: number; x1: number; z0: number; z1: number; top: number }[] = [];
  // Climbing toward the deck: the lowest step is furthest out.
  for (let i = 0; i < n - 1; i++) {
    const far = (n - 1 - i) * S.tread;
    const x0 = side < 0 ? edge - far : edge + far - S.tread;
    out.push({ x0, x1: x0 + S.tread, z0, z1, top: (i + 1) * rise });
  }
  return out;
}

export function islaStageStatics(): StaticBox[] {
  const D = STAGE_DECK;
  const T = STAGE_TOWER.size;
  const out: StaticBox[] = [box(D.west, D.east, 0, D.height, D.north, D.south)];
  out.push(box(D.west, D.east, D.height, D.roof, D.north, D.north + STAGE_WALL.thick));
  for (const t of stageTowers()) out.push(box(t.x0, t.x1, 0, D.roof, t.z0, t.z1));
  // The roof, so nothing stands on air over the deck.
  out.push(box(D.west - T, D.east + T, D.roof, D.roof + 0.6, D.north, D.south));
  const S = STAGE_SPEAKER;
  for (const x0 of [D.west + 0.2, D.east - 0.2 - S.width]) out.push(box(x0, x0 + S.width, 0, S.height, D.south + 0.2, D.south + 0.2 + S.depth));
  for (const side of [-1, 1] as const) for (const s of stageSteps(side)) out.push(box(s.x0, s.x1, 0, s.top, s.z0, s.z1));
  const K = STAGE_DESK;
  out.push(box(K.west, K.east, 0, K.height, K.north, K.south));
  return out;
}
