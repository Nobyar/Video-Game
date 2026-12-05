import type { StaticBox } from '../casino/geometry';
import { AIRPORT_APRON_Z, AIRPORT_ISLAND, AIRPORT_RUNWAY } from './isla-larga';
import { VehicleModel } from '../boat';

/**
 * The airport's airline hangars: four maintenance sheds in a row on the apron's west half, north of the apron road,
 * each an airline's own with its name and mark over the door. Plan (metres, x east, z south): a hangar is 64 wide and
 * 36 deep, its back to the island's north shore and its door (44 wide, 13.5 high, always open) looking south over the
 * apron road to the runway. Sized for a narrow-body airliner (AIRLINER_ENVELOPE, a 737-700's): it parks inside nose
 * to the door with room all round, and taxis straight out under the door's head. A walker, a car or a taxiing
 * aircraft that fits the door goes straight in.
 *
 * Everything solid is a collider (airlineHangarStatics), so the server, prediction and bullets agree on it; the client draws
 * the same parts (client airport-hangars-view.ts). The airlines are the airport's own invented carriers; their marks
 * are drawn in code on the client.
 */
export const AIRLINE_HANGAR = {
  width: 64,
  north: AIRPORT_ISLAND.north + 4,
  south: AIRPORT_ISLAND.north + 40,
  /** Wall thickness, the eaves' height and the ridge's (the gable above the eaves is drawn, and under the roof slab's collider). */
  wall: 0.5,
  eave: 15,
  ridge: 19,
  /** The door in the south wall: its width (centred) and its head. */
  door: 44,
  doorHead: 13.5,
  /** The roof slab's thickness (collision; the drawn roof is a shallow gable over it). */
  roof: 0.5,
} as const;

/**
 * The aircraft a hangar is built to take: a narrow-body twinjet the size of a 737-700 (33.6 m long, 34.3 m across the
 * winglets, 12.5 m to the top of the fin). The hangars' depth, door and head are checked against it.
 */
export const AIRLINER_ENVELOPE = { length: 33.6, span: 34.3, height: 12.5 } as const;

export interface AirlineHangar {
  /** The airline's name as painted over the door. */
  airline: string;
  /** The hangar's centre line (x). */
  x: number;
}

/** West to east along the apron. The terminal's end of the apron (east of x 600) is left clear for it and the tower. */
export const AIRPORT_HANGARS: readonly AirlineHangar[] = [
  { airline: 'Shiett Airlines', x: 232 },
  { airline: 'Deport Air', x: 332 },
  { airline: 'Divided Airlines', x: 432 },
  { airline: 'Unamerican Airlines', x: 532 },
];

/** Whether the layout has the airport (and so its hangars). */
export const hasAirport = (lands: readonly { name: string }[]): boolean => lands.some((l) => l.name === AIRPORT_ISLAND.name);

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): StaticBox => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2 });

/** One hangar's solids, in a fixed order: back wall, west wall, east wall, the two door piers, the lintel, the roof slab. */
export function airlineHangarBoxes(h: AirlineHangar): StaticBox[] {
  const { width, north: n, south: s, wall: t, eave, door, doorHead, roof } = AIRLINE_HANGAR;
  const [w, e] = [h.x - width / 2, h.x + width / 2];
  const [dw, de] = [h.x - door / 2, h.x + door / 2];
  return [
    box(w, e, 0, eave, n, n + t),
    box(w, w + t, 0, eave, n + t, s),
    box(e - t, e, 0, eave, n + t, s),
    box(w + t, dw, 0, eave, s - t, s),
    box(de, e - t, 0, eave, s - t, s),
    box(dw, de, doorHead, eave, s - t, s),
    box(w, e, eave, eave + roof, n, s),
  ];
}

/** Every hangar's solids. */
export function airlineHangarStatics(): StaticBox[] {
  return AIRPORT_HANGARS.flatMap(airlineHangarBoxes);
}

/** The row's bounds on the ground (for the client's draw range and the tests). */
export const AIRLINE_HANGAR_ROW = {
  west: AIRPORT_HANGARS[0]!.x - AIRLINE_HANGAR.width / 2,
  east: AIRPORT_HANGARS[AIRPORT_HANGARS.length - 1]!.x + AIRLINE_HANGAR.width / 2,
  north: AIRLINE_HANGAR.north,
  south: AIRLINE_HANGAR.south,
} as const;

/** The apron's south edge (the apron road's north kerb), which the hangars stand back from. */
export const AIRLINE_HANGAR_APRON_SOUTH = AIRPORT_APRON_Z - 5;

/**
 * The airliners waiting in the hangars to be stolen (aircraft.ts AIRLINER): one in each, on its centre line, nose to
 * the open door and just out of it (the shed is 35 m inside and the airliner 33.6 m long), so a pilot climbs in and
 * taxis straight out south over the apron to the runway.
 */
export const HANGAR_AIRLINER_NOSE_OUT = 0.6;
/** The hangar (AIRPORT_HANGARS index) nearest x: whose airliner one parked at x is, for its airline's colours. */
export const hangarAt = (x: number): number => {
  let best = 0;
  AIRPORT_HANGARS.forEach((h, i) => {
    if (Math.abs(h.x - x) < Math.abs(AIRPORT_HANGARS[best]!.x - x)) best = i;
  });
  return best;
};
export const HANGAR_AIRLINERS: readonly { x: number; z: number; yaw: number; model: number }[] = AIRPORT_HANGARS.map((h) => ({
  x: h.x,
  z: AIRLINE_HANGAR.south + HANGAR_AIRLINER_NOSE_OUT - AIRLINER_ENVELOPE.length / 2,
  yaw: Math.PI,
  model: VehicleModel.Airliner,
}));

/**
 * Each hangar's taxi lane: the strip, the door's width, from its door south across the apron road to the runway's
 * edge, which an airliner's wings sweep on the way out. Nothing stands in it (no street lamps).
 */
export const hangarTaxiLanes = (): { west: number; east: number; north: number; south: number }[] =>
  AIRPORT_HANGARS.map((h) => ({ west: h.x - AIRLINE_HANGAR.door / 2, east: h.x + AIRLINE_HANGAR.door / 2, north: AIRLINE_HANGAR.south, south: AIRPORT_RUNWAY.z - AIRPORT_RUNWAY.width / 2 }));

const TAXI_LANES = hangarTaxiLanes();

/** Whether (x, z) is in a hangar's taxi lane (or within a metre of its sides). */
export const inTaxiLane = (x: number, z: number): boolean => TAXI_LANES.some((l) => x > l.west - 1 && x < l.east + 1 && z > l.north && z < l.south);

/** Leave out whatever stands in a hangar's taxi lane (street lamps along the apron road). */
export function clearOfTaxiLanes<T extends { x: number; z: number }>(items: readonly T[]): T[] {
  return items.filter((p) => !inTaxiLane(p.x, p.z));
}
