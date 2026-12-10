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
