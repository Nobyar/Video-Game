import { VehicleModel } from './boat';
import type { LandShape } from './armor';
import type { CarSpec } from './vehicle';

/**
 * The golf cart: Cayo Sereno's runabout (world/private-island.ts), parked in its garage by the residents' dock. A
 * VehicleState on the car path like the Humvee (seats, snapshots, prediction, damage), told apart by `model`: the
 * car's tyre model with a cart's weight, its small electric motor and a governed top speed. Two on a bench seat, open
 * sides, no glass. The client builds it in code (golf-cart-model.ts).
 */

/** 2.5 m long, 1.24 m wide, 1.9 m to the canopy. */
export const GOLF_CART: LandShape = { halfWidth: 0.62, halfLength: 1.25, halfHeight: 0.95, boardRange: 2, exitSide: 1.1 };

/** Inertia for a mass spread over a footprint, scaled from the Cheetah's (as armor.ts). */
const inertia = (mass: number, s: LandShape): number => (2600 * mass * (s.halfLength ** 2 + s.halfWidth ** 2)) / (1450 * (2.283 ** 2 + 0.979 ** 2));

/** 520 kg with its batteries, a 4 kW motor geared for pull, governed to 24 km/h; the cars' brakes per kilogram. */
export const GOLF_CART_SPEC: CarSpec = { id: 'golf-cart', mass: 520, inertia: inertia(520, GOLF_CART), driveForce: 2400, power: 4000, brakeForce: (43500 * 520) / 1450, maxSpeed: 6.7, spinAt: Infinity };

export const isGolfCart = (v: { model?: number }): boolean => v.model === VehicleModel.GolfCart;

/** The driver's hip on the bench (body frame: nose -Z, left -X, ground at y 0); the passenger sits opposite. */
export const GOLF_CART_DRIVER: readonly [number, number, number] = [-0.3, 0.78, 0.2];
