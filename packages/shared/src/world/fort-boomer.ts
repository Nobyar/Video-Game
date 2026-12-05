import type { StaticBox } from '../casino/geometry';
import { basinPolygon, offsetPolygon, type Basin } from './block';

/**
 * Fort Boomer, on Boomer Key (fort-island.ts): a five-sided brick star fort, in a moat. Plan (metres, x east, z south):
 * a regular pentagon of curtain walls round FORT_CENTRE with a point to the north, their outer faces FORT_APOTHEM from
 * the middle, 5 m thick and 8 m high to the top of the parapet; and on each of its five corners a bastion, an
 * arrowhead of solid brick thrown out into the moat, its two flanks square to the curtains either side and its two
 * faces meeting at a salient (FORT_SALIENT from the middle), where a sentry box stands. The whole outline is the
 * trace (fortTrace). The gate is a 4 m arch through the middle of the south curtain, which faces the road's turning
 * circle across the moat; a causeway carries the way over the water to it. Inside, the parade ground: grass, open to
 * the sky.
 *
 * The moat (FORT_MOAT) follows the trace 2.5 m out from the walls' feet (its scarp), out to a pentagon (its
 * counterscarp), its banks sloping down to a 2 m deep floor under its water. The island's ground is cut to its shape
 * (block.ts basinGround) in the colliders, carGround and the swimming (pools.ts), and the client draws the same banks.
 *
 * The walls are solid (fortStatics, the bastions fortBastions); the client draws the brick, granite trim and the
 * casemates' arches on the same plan (client fort-view.ts).
 */

/** The fort's middle (its parade ground), and the map marker. */
export const FORT_CENTRE = { x: 178, z: -94 } as const;

/** Five sides, the first side's normal turned 36 degrees east of north: a point to the north, a side facing south. */
export const FORT_SIDES = 5;
export const FORT_TURN = Math.PI / 5;
/**
 * The walls' outer faces from the middle (apothem), their thickness, the walkway along their tops (the terreplein, where
 * the guns stand), and the parapet along its outer edge, up to FORT_HEIGHT.
 */
export const FORT_APOTHEM = 15;
export const FORT_WALL = 5;
export const FORT_WALKWAY = 7;
export const FORT_HEIGHT = 8;
export const FORT_PARAPET = 0.8;
/** The gate's arch through the south wall: its width and the height of its opening. */
export const FORT_GATE = { width: 4, height: 4.2 } as const;

/** Grass between the walls' feet and the moat's edge. */
const BERM = 2.5;
/** The moat's water, a metre under the grass, and its floor, 2 m under that. */
export const MOAT_SURFACE = -1;
const MOAT_FLOOR = -3;
/** The banks fall at 0.8 (about 39 degrees): steep, but a swimmer can still wade out up them. */
const MOAT_BANK = 0.8;
/** The causeway's width over the moat to the gate. */
export const CAUSEWAY_WIDTH = 6;

/**
 * The bastions: each flank leaves its curtain FORT_FLANK_AT along from the curtain's middle and runs FORT_FLANK out,
 * square to it; the faces meet FORT_SALIENT from the middle, on the corner's line.
 */
export const FORT_HALF_SIDE = FORT_APOTHEM * Math.tan(Math.PI / FORT_SIDES);
export const FORT_FLANK_AT = FORT_HALF_SIDE - 4.5;
export const FORT_FLANK = 3.5;
export const FORT_SALIENT = 26;

const MOAT_INNER = FORT_APOTHEM + BERM;
/** The counterscarp, square to the sides: as far out as the moat round the plain pentagon was, the salients inside it. */
const MOAT_OUTER = 31;

/** Each side's outward normal heading (from north toward east). (FORT_HALF_SIDE is its half-length at the walls' face.) */
export const fortSide = (k: number): number => FORT_TURN + (k * 2 * Math.PI) / FORT_SIDES;
/** The side the gate is in: the one facing south. */
export const FORT_GATE_SIDE = 2;

/** A point `along` the side's face (toward its east-turning end) and `out` from the middle, at side k. */
export function fortPoint(k: number, along: number, out: number): { x: number; z: number } {
  const a = fortSide(k);
  // The side's normal is (sin a, -cos a); along it runs (cos a, sin a).
  return { x: FORT_CENTRE.x + Math.sin(a) * out + Math.cos(a) * along, z: FORT_CENTRE.z - Math.cos(a) * out + Math.sin(a) * along };
}

/**
 * The bastion on corner k, where side k's +along end meets side k+1: its outline round from side k's curtain, out
 * its flank, along its faces through the salient and back in down the other flank to side k+1's curtain.
 */
export function fortBastion(k: number): [number, number][] {
  const j = (k + 1) % FORT_SIDES;
  const corner = fortSide(k) + Math.PI / FORT_SIDES;
  const at = (p: { x: number; z: number }): [number, number] => [p.x, p.z];
  return [
    at(fortPoint(k, FORT_FLANK_AT, FORT_APOTHEM)),
    at(fortPoint(k, FORT_FLANK_AT, FORT_APOTHEM + FORT_FLANK)),
    [FORT_CENTRE.x + Math.sin(corner) * FORT_SALIENT, FORT_CENTRE.z - Math.cos(corner) * FORT_SALIENT],
    at(fortPoint(j, -FORT_FLANK_AT, FORT_APOTHEM + FORT_FLANK)),
    at(fortPoint(j, -FORT_FLANK_AT, FORT_APOTHEM)),
  ];
}

/** The fort's trace: the walls' outer faces all the way round, curtain and bastion in turn (25 corners). */
export function fortTrace(): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k < FORT_SIDES; k++) {
    const p = fortPoint(k, -FORT_FLANK_AT, FORT_APOTHEM);
    out.push([p.x, p.z], ...fortBastion(k).slice(0, 4));
  }
  return out;
}

/** The moat round the walls, its scarp the trace moved out by the berm, with the causeway across its south side to the gate. */
export const FORT_MOAT: Basin = {
  x: FORT_CENTRE.x,
  z: FORT_CENTRE.z,
  sides: FORT_SIDES,
  turn: FORT_TURN,
  inner: MOAT_INNER,
  outer: MOAT_OUTER,
  surface: MOAT_SURFACE,
  floor: MOAT_FLOOR,
  bank: MOAT_BANK,
  dry: [{ west: FORT_CENTRE.x - CAUSEWAY_WIDTH / 2, east: FORT_CENTRE.x + CAUSEWAY_WIDTH / 2, north: FORT_CENTRE.z + MOAT_INNER - 1, south: FORT_CENTRE.z + MOAT_OUTER + 1 }],
  scarp: offsetPolygon(fortTrace(), BERM),
};

/** The fort's outline at an apothem (the curtains' faces, the counterscarp), counter-clockwise in x/z. */
export const fortPolygon = (apothem: number): [number, number][] => basinPolygon(FORT_MOAT, apothem);

/**
 * A box standing on the line from p to q (x along it), its outer face on the line and `depth` deep toward `inside`,
 * from y0 to y1.
 */
export function edgeBox(p: readonly [number, number], q: readonly [number, number], inside: readonly [number, number], y0: number, y1: number, depth: number): StaticBox {
  const [ex, ez] = [q[0] - p[0], q[1] - p[1]];
  const len = Math.hypot(ex, ez);
  // The side's normal toward `inside`.
  let [nx, nz] = [ez / len, -ex / len];
  if ((inside[0] - p[0]) * nx + (inside[1] - p[1]) * nz < 0) [nx, nz] = [-nx, -nz];
  return {
    x: (p[0] + q[0]) / 2 + (nx * depth) / 2,
    y: (y0 + y1) / 2,
    z: (p[1] + q[1]) / 2 + (nz * depth) / 2,
    hx: len / 2,
    hy: (y1 - y0) / 2,
    hz: depth / 2,
    // x along the line: three's and Rapier's turn about +y carries x to (cos, -sin).
    ry: -Math.atan2(ez, ex),
  };
}

/** The middle of a bastion's outline: inside it, for edgeBox. */
export function bastionMiddle(b: readonly (readonly [number, number])[]): [number, number] {
  return [b.reduce((s, p) => s + p[0], 0) / b.length, b.reduce((s, p) => s + p[1], 0) / b.length];
}

/**
 * The walls' solids: a box per curtain up to the walkway, as long as its outer face (the boxes overlap inside the
 * corners, under the bastions), the gate's side in two pieces either side of the arch with a lintel over it; then
 * the parapet along each curtain between its bastions' flanks. In that order, side by side; then each bastion's
 * parapet along its flanks and faces, bastion by bastion. (The bastions' bodies are fortBastions' hulls.)
 */
export function fortStatics(): StaticBox[] {
  const out: StaticBox[] = [];
  for (let k = 0; k < FORT_SIDES; k++) {
    // A box's x runs along the side: turned by -a about +y (three's and Rapier's rotation carries x to (cos, -sin)).
    const ry = -fortSide(k);
    const piece = (from: number, to: number, y0: number, y1: number, inner: number, outer: number): void => {
      const c = fortPoint(k, (from + to) / 2, (inner + outer) / 2);
      out.push({ x: c.x, y: (y0 + y1) / 2, z: c.z, hx: (to - from) / 2, hy: (y1 - y0) / 2, hz: (outer - inner) / 2, ry });
    };
    const [inside, face] = [FORT_APOTHEM - FORT_WALL, FORT_APOTHEM];
    if (k !== FORT_GATE_SIDE) piece(-FORT_HALF_SIDE, FORT_HALF_SIDE, 0, FORT_WALKWAY, inside, face);
    else {
      const g = FORT_GATE.width / 2;
      piece(-FORT_HALF_SIDE, -g, 0, FORT_WALKWAY, inside, face);
      piece(g, FORT_HALF_SIDE, 0, FORT_WALKWAY, inside, face);
      piece(-g, g, FORT_GATE.height, FORT_WALKWAY, inside, face);
    }
    piece(-FORT_FLANK_AT, FORT_FLANK_AT, FORT_WALKWAY, FORT_HEIGHT, face - FORT_PARAPET, face);
  }
  for (let k = 0; k < FORT_SIDES; k++) {
    const b = fortBastion(k);
    const mid = bastionMiddle(b);
    for (let i = 0; i + 1 < b.length; i++) out.push(edgeBox(b[i]!, b[i + 1]!, mid, FORT_WALKWAY, FORT_HEIGHT, FORT_PARAPET));
  }
  return out;
}

/** Each bastion's body, solid from the ground up to the walkway: the corners of a convex hull, x y z in turn. */
export function fortBastions(): number[][] {
  return Array.from({ length: FORT_SIDES }, (_, k) => fortBastion(k).flatMap(([x, z]) => [x, 0, z, x, FORT_WALKWAY, z]));
}
