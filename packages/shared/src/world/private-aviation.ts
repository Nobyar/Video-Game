import type { StaticBox } from '../casino/geometry';
import { VehicleModel } from '../boat';
import { AIRPORT_RUNWAY } from './isla-larga';
import { JET_ROAD_X } from './airport-roads';
import { APRON_PRIVATE_Z, TUNNEL_HALF } from './mudshark-tunnel';

/**
 * The airport's private aviation side: a jet centre on the runway's south side, across the runway from the airline
 * hangars, the tower and the terminal (which all stand on the north apron). Small private jets park on its apron, nose
 * north to the runway, and taxi out along the link onto it. Plan (metres, x east, z south):
 *
 * - The apron: 230 x 32 of paving from x 215 to 445, 7.5 m back from the runway's south edge (grass between), stopping
 *   short of the apron road's underpass, which comes up under the runway onto the private side in an open cut along
 *   z 415 (mudshark-tunnel.ts), beside the Mudshark Tunnel's cut and kerb road on the south shore (z 435).
 * - The link: an 18 m taxiway from the apron's north edge up onto the runway.
 * - The stands: five painted parking spots, each a jet's footprint and a little more, either side of the link.
 * - A private hangar at the apron's west end, its door to the runway.
 * - The lounge (the jet centre's terminal) south of the apron's east end, at the corner of the jet centre's road
 *   (airport-roads.ts), facing the underpass's mouth: drive up out of the tunnel and it is straight ahead.
 * The lounge's and hangar's plots are reserved here for the buildings that stand on them.
 */
// Everything here is placed from the runway (its west end and south edge), so the jet centre moves with the airport.
const RUNWAY_WEST = AIRPORT_RUNWAY.west;
const RUNWAY_SOUTH = AIRPORT_RUNWAY.z + AIRPORT_RUNWAY.width / 2;

export const JET_CENTER = {
  name: 'Bayside Jet Center',
  west: RUNWAY_WEST + 30,
  east: RUNWAY_WEST + 260,
  north: RUNWAY_SOUTH + 7.5,
  /** Two metres short of the underpass's cut on the private side. */
  south: APRON_PRIVATE_Z - TUNNEL_HALF - 2,
} as const;

/** The taxiway link from the apron up onto the runway: its centre line (x) and width. */
export const JET_LINK = { x: RUNWAY_WEST + 145, width: 18 } as const;

export interface JetStand {
  /** The stand's centre: where a parked jet's origin (its main wheels' middle) sits. */
  x: number;
  z: number;
  /** Heading of a jet parked there (0 is nose north, to the runway). */
  yaw: number;
}

/** Half the size of a stand's painted box (a private jet's span and length, with room to walk round). */
export const JET_STAND_HALF = { x: 9.5, z: 9.5 } as const;

/** The stands, west to east, nose to the runway: one between the hangar and the link, four east of the link. */
export const JET_STANDS: readonly JetStand[] = [
  { x: RUNWAY_WEST + 111, z: JET_CENTER.north + 13, yaw: 0 },
  { x: RUNWAY_WEST + 169, z: JET_CENTER.north + 13, yaw: 0 },
  { x: RUNWAY_WEST + 193, z: JET_CENTER.north + 13, yaw: 0 },
  { x: RUNWAY_WEST + 217, z: JET_CENTER.north + 13, yaw: 0 },
  { x: RUNWAY_WEST + 241, z: JET_CENTER.north + 13, yaw: 0 },
];

/** The lounge's plot: off the apron's south edge, east of the jet centre's road, facing the underpass's mouth. */
export const JET_LOUNGE_PLOT = { west: JET_ROAD_X + 8, east: JET_ROAD_X + 48, north: JET_CENTER.south + 1, south: JET_CENTER.south + 20 } as const;

/** The private hangar's plot at the apron's west end, its door (north) to the runway. */
export const JET_HANGAR_PLOT = { west: JET_CENTER.west + 6, east: JET_CENTER.west + 62, north: JET_CENTER.south - 23, south: JET_CENTER.south - 1 } as const;

type Rect = readonly [west: number, east: number, north: number, south: number];

/** The jet centre's paving: the apron and its link onto the runway (west, east, north, south). */
export function jetCenterPavement(): Rect[] {
  const runwaySouth = RUNWAY_SOUTH;
  return [
    [JET_CENTER.west, JET_CENTER.east, JET_CENTER.north, JET_CENTER.south],
    [JET_LINK.x - JET_LINK.width / 2, JET_LINK.x + JET_LINK.width / 2, runwaySouth, JET_CENTER.north],
  ];
}

/** Stand paint: each stand's box outline (four bars) and a lead-in line from the stand to the apron's north edge. */
export function jetStandMarkings(): Rect[] {
  const out: Rect[] = [];
  const t = 0.3;
  const { x: hx, z: hz } = JET_STAND_HALF;
  for (const s of JET_STANDS) {
    const [w, e, n, so] = [s.x - hx, s.x + hx, s.z - hz, s.z + hz];
    out.push([w, e, n, n + t], [w, e, so - t, so], [w, w + t, n, so], [e - t, e, n, so]);
    out.push([s.x - t / 2, s.x + t / 2, JET_CENTER.north + 0.5, n]);
  }
  // The link's centre line, from the apron's edge up to the runway's.
  out.push([JET_LINK.x - t / 2, JET_LINK.x + t / 2, AIRPORT_RUNWAY.z + AIRPORT_RUNWAY.width / 2, JET_CENTER.north]);
  out.push([JET_LINK.x - t / 2, JET_LINK.x + t / 2, JET_CENTER.north, JET_CENTER.north + 8]);
  return out;
}

/**
 * The lounge: the jet centre's own small terminal on its plot, one storey under a flat roof. Its airside face (north,
 * to the stands) is glass with a door in the middle; its landside door (west) looks across the jet centre's road at the
 * underpass's mouth, so a car coming up out of the tunnel drives straight at it. Inside, a reception desk by the east
 * wall faces the landside door. Everything solid is a collider (jetCenterStatics); the client draws the same
 * parts (client jet-center-view.ts).
 */
export const JET_LOUNGE = {
  ...JET_LOUNGE_PLOT,
  wall: 0.4,
  /** The walls' top (the roof slab sits on it) and the slab's thickness. */
  height: 5,
  roof: 0.4,
  /** Each door: its width (centred on the building) and head. */
  door: 4,
  doorHead: 2.6,
  /** The reception desk: its half-width along z, its depth, height and the gap from the east wall. */
  desk: { half: 5, depth: 1, height: 1.1, back: 5 },
} as const;

/** The private hangar on its plot: a shed for a jet, its door the whole middle of the north wall, always open. */
export const JET_HANGAR = {
  ...JET_HANGAR_PLOT,
  wall: 0.5,
  eave: 9,
  ridge: 11,
  door: 40,
  doorHead: 7.5,
  roof: 0.5,
} as const;

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): { x: number; y: number; z: number; hx: number; hy: number; hz: number } => ({
  x: (x0 + x1) / 2,
  y: (y0 + y1) / 2,
  z: (z0 + z1) / 2,
  hx: (x1 - x0) / 2,
  hy: (y1 - y0) / 2,
  hz: (z1 - z0) / 2,
});

/**
 * The lounge's solids, in a fixed order: the north (glass) wall's two piers and lintel, the south wall's two and its
 * lintel, the west and east walls, the roof slab, the reception desk.
 */
export function jetLoungeBoxes(): StaticBox[] {
  const L = JET_LOUNGE;
  const { west: w, east: e, north: n, south: s, wall: t, height: h, door, doorHead } = L;
  const mid = (w + e) / 2;
  const midZ = (n + s) / 2;
  const [dw, de] = [mid - door / 2, mid + door / 2];
  const [dn, ds] = [midZ - door / 2, midZ + door / 2];
  return [
    // The airside front (north): glass either side of its door, and the lintel over it.
    box(w, dw, 0, h, n, n + t),
    box(de, e, 0, h, n, n + t),
    box(dw, de, doorHead, h, n, n + t),
    // The back (south), solid.
    box(w, e, 0, h, s - t, s),
    // The landside front (west), facing the underpass's mouth across the road: wall either side of its door, the lintel.
    box(w, w + t, 0, h, n + t, dn),
    box(w, w + t, 0, h, ds, s - t),
    box(w, w + t, doorHead, h, dn, ds),
    box(e - t, e, 0, h, n + t, s - t),
    box(w, e, h, h + L.roof, n, s),
    // The reception desk by the east wall, facing the landside door.
    box(e - L.desk.back - L.desk.depth, e - L.desk.back, 0, L.desk.height, midZ - L.desk.half, midZ + L.desk.half),
  ];
}

/** The hangar's solids, in a fixed order: back (south) wall, west wall, east wall, the two door piers, the lintel, the roof slab. */
export function jetHangarBoxes(): StaticBox[] {
  const H = JET_HANGAR;
  const { west: w, east: e, north: n, south: s, wall: t, eave, door, doorHead, roof } = H;
  const mid = (w + e) / 2;
  const [dw, de] = [mid - door / 2, mid + door / 2];
  return [
    box(w, e, 0, eave, s - t, s),
    box(w, w + t, 0, eave, n, s - t),
    box(e - t, e, 0, eave, n, s - t),
    box(w + t, dw, 0, eave, n, n + t),
    box(de, e - t, 0, eave, n, n + t),
    box(dw, de, doorHead, eave, n, n + t),
    box(w, e, eave, eave + roof, n, s),
  ];
}

/** Every solid of the jet centre's buildings. */
export function jetCenterStatics(): StaticBox[] {
  return [...jetLoungeBoxes(), ...jetHangarBoxes()];
}

/**
 * The private jets parked on the stands (aircraft.ts PRIVATE_JET), nose to the runway: four of the five stands, the
 * one east of the link left free for a jet coming back. They respawn on their stands like every aircraft.
 */
export const PRIVATE_JETS: readonly { x: number; z: number; yaw: number; model: number }[] = [0, 1, 3, 4].map((i) => {
  const s = JET_STANDS[i]!;
  return { x: s.x, z: s.z, yaw: s.yaw, model: VehicleModel.PrivateJet };
});
