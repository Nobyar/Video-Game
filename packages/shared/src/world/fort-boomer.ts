import type { StaticBox } from '../casino/geometry';
import { basinPolygon, type Basin } from './block';

/**
 * Fort Boomer, on Boomer Key (fort-island.ts): a five-sided brick fort of the coastal kind, in a moat. Plan (metres, x
 * east, z south): a regular pentagon round FORT_CENTRE with a point to the north, its walls' outer faces FORT_APOTHEM
 * from the middle (28 m sides), 5 m thick and 8 m high to the top of the parapet. The gate is a 4 m arch through the
 * middle of the south wall, which faces the road's turning circle across the moat; a causeway carries the way over
 * the water to it. Inside, the parade ground: grass, open to the sky.
 *
 * The moat (FORT_MOAT) rings the walls 2.5 m out from their faces and 9 m wide, its banks sloping down to a 2 m deep
 * floor under its water. The island's ground is cut to its shape (block.ts basinGround) in the colliders, carGround
 * and the swimming (pools.ts), and the client draws the same banks.
 *
 * The walls are solid (fortStatics); the client draws the brick, granite trim and the casemates' arches on the same
 * plan (client fort-view.ts).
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
export const FORT_APOTHEM = 19.4;
export const FORT_WALL = 5;
export const FORT_WALKWAY = 7;
export const FORT_HEIGHT = 8;
export const FORT_PARAPET = 0.8;
/** The gate's arch through the south wall: its width and the height of its opening. */
export const FORT_GATE = { width: 4, height: 4.2 } as const;

/** Grass between the walls' feet and the moat's edge, and the moat's width at the water's lip. */
const BERM = 2.5;
const MOAT_WIDTH = 9;
/** The moat's water, a metre under the grass, and its floor, 2 m under that. */
export const MOAT_SURFACE = -1;
const MOAT_FLOOR = -3;
/** The banks fall at 0.8 (about 39 degrees): steep, but a swimmer can still wade out up them. */
const MOAT_BANK = 0.8;
/** The causeway's width over the moat to the gate. */
export const CAUSEWAY_WIDTH = 6;

const MOAT_INNER = FORT_APOTHEM + BERM;
const MOAT_OUTER = MOAT_INNER + MOAT_WIDTH;

/** The moat round the walls, with the causeway across its south side to the gate. */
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
};

/** The fort's outline at an apothem (the walls' faces, the moat's edges), counter-clockwise in x/z. */
export const fortPolygon = (apothem: number): [number, number][] => basinPolygon(FORT_MOAT, apothem);

/** Each side's outward normal heading (from north toward east), and its half-length at the walls' outer face. */
export const fortSide = (k: number): number => FORT_TURN + (k * 2 * Math.PI) / FORT_SIDES;
export const FORT_HALF_SIDE = FORT_APOTHEM * Math.tan(Math.PI / FORT_SIDES);
/** The side the gate is in: the one facing south. */
export const FORT_GATE_SIDE = 2;

/** A point `along` the side's face (toward its east-turning end) and `out` from the middle, at side k. */
export function fortPoint(k: number, along: number, out: number): { x: number; z: number } {
  const a = fortSide(k);
  // The side's normal is (sin a, -cos a); along it runs (cos a, sin a).
  return { x: FORT_CENTRE.x + Math.sin(a) * out + Math.cos(a) * along, z: FORT_CENTRE.z - Math.cos(a) * out + Math.sin(a) * along };
}

/**
 * The walls' solids: a box per side up to the walkway, as long as the side's outer face (the boxes overlap inside the
 * corners, so each corner is closed), the gate's side in two pieces either side of the arch with a lintel over it;
 * then the parapet along each side's outer edge. In that order, side by side.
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
    piece(-FORT_HALF_SIDE, FORT_HALF_SIDE, FORT_WALKWAY, FORT_HEIGHT, face - FORT_PARAPET, face);
  }
  return out;
}
