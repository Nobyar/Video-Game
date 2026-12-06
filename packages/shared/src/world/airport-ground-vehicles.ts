import type { StaticBox } from '../casino/geometry';
import { AIRLINE_HANGAR, AIRPORT_HANGARS } from './airport-hangars';
import { GATE_SHELTER, GATE_STAND, TERMINAL_GATE_X } from './airport-terminal';
import type { Pose } from './block';
import { VehicleModel } from '../boat';
import { BAGGAGE_TRUCK } from '../baggage-truck';
import { AIRPORT_BUS_ID_BASE, AIRPORT_BUSES } from './airport-car-park';

/**
 * The airport's ground service vehicles, parked (scenery with colliders; none of them drive). On the terminal's gate
 * stand: classic boarding stairs on a truck and a fuel truck by its west side, a baggage tug pulling three carts and a
 * second stair truck by its east side, clear of the boarding shelter and of the runway's edge lights. And a pushback
 * tug in front of a hangar's doors. Each lies along x (its front to +x or -x, `facing`). Plan (metres, x east,
 * z south): `x0..x1` its length, `z` its centre line. The client draws them (client airport-ground-vehicles-view.ts);
 * the solids here are their bodies, so cars, people and bullets meet them.
 */
export type GroundVehicleKind = 'stairs' | 'fuel' | 'tug' | 'cart' | 'pushback';

export interface GroundVehicle {
  kind: GroundVehicleKind;
  x0: number;
  x1: number;
  z: number;
  /** Which way its front faces along x. */
  facing: 1 | -1;
}

/** Each kind's width and body height (m); lengths are in the placements. */
export const GROUND_VEHICLE_SIZE: Record<GroundVehicleKind, { width: number; height: number }> = {
  stairs: { width: 2.3, height: 3.6 },
  fuel: { width: 2.5, height: 3.1 },
  tug: { width: 1.5, height: 1.5 },
  cart: { width: 1.5, height: 1.8 },
  pushback: { width: 2.6, height: 1.4 },
};

const G = GATE_STAND;
/** Rows on the stand: south of the shelter, with room in front of the runway's edge (its lights stand 1.5 m out). */
const ROW_A = GATE_SHELTER.south + 4;
const ROW_B = G.south - 5;
/** The baggage train: the tug, then three carts with a short drawbar between each. */
const TRAIN_X = G.east - 13;

export const AIRPORT_GROUND_VEHICLES: readonly GroundVehicle[] = [
  { kind: 'stairs', x0: G.west + 2, x1: G.west + 8.5, z: ROW_A, facing: 1 },
  { kind: 'fuel', x0: G.west + 2, x1: G.west + 10.5, z: ROW_B, facing: 1 },
  // A second stair truck, waiting at the stand's east end for the next arrival.
  { kind: 'stairs', x0: G.east - 9, x1: G.east - 2.5, z: ROW_B, facing: -1 },
  { kind: 'tug', x0: TRAIN_X, x1: TRAIN_X + 2.6, z: ROW_A, facing: -1 },
  ...[0, 1, 2].map((k): GroundVehicle => ({ kind: 'cart', x0: TRAIN_X + 3.2 + k * 2.8, x1: TRAIN_X + 5.4 + k * 2.8, z: ROW_A, facing: -1 })),
  // In front of the third hangar's doors (off their centre line), on the strip between them and the apron road.
  { kind: 'pushback', x0: AIRPORT_HANGARS[2]!.x + 12, x1: AIRPORT_HANGARS[2]!.x + 17, z: AIRLINE_HANGAR.south + 2.6, facing: 1 },
];

/**
 * The drivable baggage trucks (shared baggage-truck.ts), loaded with suitcases: two on the stand's front row, either
 * side of the boarding shelter's middle, nose south to the open stand so they drive straight out. Their ids follow the
 * car park's buses, still below the showroom's (40).
 */
export const AIRPORT_BAGGAGE_ID_BASE = AIRPORT_BUS_ID_BASE + AIRPORT_BUSES.length;
/** Nose south (yaw pi: a vehicle's front is -Z turned by its yaw). */
export const AIRPORT_BAGGAGE_TRUCKS: readonly (Pose & { id: number; model: number })[] = [-1, 1].map((side, i) => ({
  id: AIRPORT_BAGGAGE_ID_BASE + i,
  x: TERMINAL_GATE_X + side * 4,
  z: GATE_SHELTER.south + 0.8 + BAGGAGE_TRUCK.halfLength,
  yaw: Math.PI,
  model: VehicleModel.BaggageTruck,
}));

/** The vehicles' solids: one box each, its body from the ground up (wheels and rails are drawn, not collided). */
export function airportGroundVehicleStatics(): StaticBox[] {
  return AIRPORT_GROUND_VEHICLES.map((v) => {
    const { width, height } = GROUND_VEHICLE_SIZE[v.kind];
    return { x: (v.x0 + v.x1) / 2, y: height / 2, z: v.z, hx: (v.x1 - v.x0) / 2, hy: height / 2, hz: width / 2 };
  });
}
