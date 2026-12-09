import type { StaticBox } from '../casino/geometry';
import type { Pose } from './block';
import { PILAR_END_WEST, PILAR_FRONTAGE_SOUTH, PILAR_ST_SOUTH, PILAR_STREET_WIDTH } from './cayo-pilar';
import { SIDEWALK } from './mainland';

/**
 * Cayo Pilar's police station: the whole block between the west end street and avenue 425, south of the highway's
 * south frontage street, so it is the first thing you see coming down off the west of the island. A two-storey civic
 * block in white stucco with a navy band, a tall glazed lobby in the middle of its front under POLICE in steel letters,
 * the blue lamp by the doors, flagpoles and the station's sign on the forecourt, and a radio mast on the roof. Behind it
 * a walled yard with its gate on avenue 425, where four cruisers stand parked in their bays: real police cars, which
 * anyone bold enough can take (they come back to their bays once wrecked, like any parked car).
 *
 * The building, the lobby, the yard's walls, the flagpoles and the sign are solid (pilarPoliceStatics). The client draws
 * them (client pilar-police-view.ts); the cruisers draw with every other car.
 */
export const PILAR_POLICE_NAME = 'Cayo Pilar Police';

const H = PILAR_STREET_WIDTH / 2 + SIDEWALK;
/** The block, inside its sidewalks: west end street to avenue 425, south frontage street to the south street. */
export const PILAR_POLICE_LOT = { west: PILAR_END_WEST + H, east: 425 - H, north: PILAR_FRONTAGE_SOUTH + H, south: PILAR_ST_SOUTH - H } as const;
const L = PILAR_POLICE_LOT;

/** The station: its footprint (a forecourt in front, the yard behind) and its roof's height (two storeys and a parapet). */
export const POLICE_STATION = { west: L.west + 3, east: L.east - 3, north: L.north + 5, south: L.north + 20, height: 9.4, storey: 4.2 } as const;
const S = POLICE_STATION;
/** The lobby: a taller glazed box standing a little proud of the front, in the middle. */
export const POLICE_LOBBY = { x: (S.west + S.east) / 2, width: 11, depth: 2, height: 11.5 } as const;
/** The yard behind: walled on three sides (its north side is the station's back wall), gate in the east wall. */
export const POLICE_YARD = { west: L.west + 1, east: L.east - 1, north: S.south, south: L.south - 1, wall: 0.3, height: 2.4, gate: { north: S.south + 3, south: L.south - 3 } } as const;
/** Flagpoles on the forecourt, west of the lobby; the station's sign east of it. */
export const POLICE_FLAGS: readonly { x: number; z: number }[] = [0, 1, 2].map((i) => ({ x: POLICE_LOBBY.x - POLICE_LOBBY.width / 2 - 5 - i * 2.4, z: L.north + 2.2 }));
export const POLICE_FLAG_HEIGHT = 9;
export const POLICE_SIGN = { x: POLICE_LOBBY.x + POLICE_LOBBY.width / 2 + 7, z: L.north + 2.2, width: 4.6, height: 1.3, depth: 0.5 } as const;

/**
 * The cruisers parked in the yard, nose to the station's back wall (yaw 0: a vehicle's front is -Z), with vehicle ids of
 * their own: after the casino showroom's (40, 41), below the boats' (50).
 */
export const POLICE_CAR_ID_BASE = 42;
export const POLICE_BAY = { width: 3.2, count: 4 } as const;
export const POLICE_PARKED_CARS: readonly (Pose & { id: number })[] = Array.from({ length: POLICE_BAY.count }, (_, i) => ({
  id: POLICE_CAR_ID_BASE + i,
  x: POLICE_YARD.west + 4 + POLICE_BAY.width * (i + 0.5),
  z: POLICE_YARD.north + 4.2,
  yaw: 0,
}));

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** The station's solids: its body, the lobby, the yard's walls (the gate's gap left open), the flagpoles and the sign. */
export function pilarPoliceStatics(): StaticBox[] {
  const Y = POLICE_YARD;
  const B = POLICE_LOBBY;
  const out: StaticBox[] = [
    box(S.west, S.east, 0, S.height, S.north, S.south),
    box(B.x - B.width / 2, B.x + B.width / 2, 0, B.height, S.north - B.depth, S.north),
    // The yard's walls: west, south, and the east wall either side of the gate.
    box(Y.west, Y.west + Y.wall, 0, Y.height, Y.north, Y.south),
    box(Y.west, Y.east, 0, Y.height, Y.south - Y.wall, Y.south),
    box(Y.east - Y.wall, Y.east, 0, Y.height, Y.north, Y.gate.north),
    box(Y.east - Y.wall, Y.east, 0, Y.height, Y.gate.south, Y.south),
    box(POLICE_SIGN.x - POLICE_SIGN.width / 2, POLICE_SIGN.x + POLICE_SIGN.width / 2, 0, POLICE_SIGN.height + 0.3, POLICE_SIGN.z - POLICE_SIGN.depth / 2, POLICE_SIGN.z + POLICE_SIGN.depth / 2),
  ];
  for (const f of POLICE_FLAGS) out.push(box(f.x - 0.08, f.x + 0.08, 0, POLICE_FLAG_HEIGHT, f.z - 0.08, f.z + 0.08));
  return out;
}
