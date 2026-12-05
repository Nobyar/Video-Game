import { VehicleModel } from './boat';
import type { Ray, WeaponDef } from './combat';
import type { VehicleState } from './vehicle';

/**
 * A boat's deck gun: the patrol gunboat's .50 cal on a pintle at the bow, worked by whoever stands at it (seats.ts:
 * the gunboat's seat 1) while the helmsman drives. The gun swings toward the gunner's camera aim within its arc (well
 * round to either beam, not back over the cabin) and from a little below the horizon to well up. The boat's trim and
 * heel are a few degrees and left out: the gun turns about the hull's yaw only, so the server, the gunner's prediction
 * and every client fire and draw it from the same numbers.
 */
export interface DeckGun {
  /** The pintle the gun turns on, in the hull frame (m): right, up over the waterline, forward of amidships. */
  pivot: { right: number; up: number; forward: number };
  /** The muzzle's distance ahead of the pintle along the barrel (m). */
  barrel: number;
  /** How far the gun swings either side of dead ahead (rad). */
  arc: number;
  /** Lowest and highest the barrel goes from level (rad, up positive). */
  low: number;
  high: number;
  /** Half-angle of the rounds' scatter (rad). */
  spread: number;
}

/**
 * The M2's rounds: .50 BMG, hitscan, heavier than the minigun's and slower: one every three ticks (600 a minute, the
 * real gun's rate), long range, a light scatter from the pintle.
 */
export const HEAVY_MG: WeaponDef = { name: 'heavy-mg', kind: 'gun', damage: 34, headshot: 1, interval: 3, magazine: 0, reloadTicks: 0, range: 600 };

/** The gunboat's gunner's seat (seats.ts). */
export const GUNBOAT_GUNNER = 1;

/** The gunboat's .50 cal: on the foredeck, the pintle at a standing gunner's chest height. */
export const GUNBOAT_GUN: DeckGun = { pivot: { right: 0, up: 1.55, forward: 3.3 }, barrel: 1.55, arc: 2.3, low: -0.3, high: 0.65, spread: 0.012 };

/** The deck gun worked from seat `seat` of vehicle `v`, or null if that seat has none. */
export function deckGun(v: Pick<VehicleState, 'model'>, seat: number | undefined): DeckGun | null {
  return v.model === VehicleModel.Gunboat && seat === GUNBOAT_GUNNER ? GUNBOAT_GUN : null;
}

/** Every deck gun a vehicle carries, with the seat that works it. */
export function deckGuns(v: Pick<VehicleState, 'model'>): readonly { seat: number; gun: DeckGun }[] {
  return v.model === VehicleModel.Gunboat ? GUNBOAT_GUNS : [];
}
const GUNBOAT_GUNS = [{ seat: GUNBOAT_GUNNER, gun: GUNBOAT_GUN }];

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Where the gun points for a camera aim of world `yaw`, `pitch` (up positive): `yaw` relative to the hull's heading
 * (left positive, as world yaws are) and `pitch` up from level, each clamped to the gun's arc, so it stops at the edges
 * and the camera can look on past them.
 */
export function deckGunAim(v: Pick<VehicleState, 'yaw'>, gun: DeckGun, yaw: number, pitch: number): { yaw: number; pitch: number } {
  return { yaw: clamp(wrap(yaw - v.yaw), -gun.arc, gun.arc), pitch: clamp(pitch, gun.low, gun.high) };
}

/** The world point of a hull-frame point (right, up, forward) on a hull at `v`. */
function hullPoint(v: Pick<VehicleState, 'x' | 'y' | 'z' | 'yaw'>, right: number, up: number, forward: number): { x: number; y: number; z: number } {
  const [s, c] = [Math.sin(v.yaw), Math.cos(v.yaw)];
  // Forward is (-sin, -cos) in x/z, right is (cos, -sin).
  return { x: v.x - s * forward + c * right, y: v.y + up, z: v.z - c * forward - s * right };
}

/** A world direction for a world yaw and pitch. */
function direction(yaw: number, pitch: number): { x: number; y: number; z: number } {
  const cp = Math.cos(pitch);
  return { x: -Math.sin(yaw) * cp, y: Math.sin(pitch), z: -Math.cos(yaw) * cp };
}

/** The gun's pintle in the world. */
export function deckGunPivot(v: Pick<VehicleState, 'x' | 'y' | 'z' | 'yaw'>, gun: DeckGun): { x: number; y: number; z: number } {
  return hullPoint(v, gun.pivot.right, gun.pivot.up, gun.pivot.forward);
}

/**
 * The ray a round leaves the deck gun along, for a camera aim of world `yaw`, `pitch`. `jitter` is two numbers in
 * -1..1 (a seeded scatter). The muzzle swings with the barrel about the pintle.
 */
export function deckGunRay(v: Pick<VehicleState, 'x' | 'y' | 'z' | 'yaw'>, gun: DeckGun, yaw: number, pitch: number, jitter: readonly [number, number] = [0, 0]): Ray {
  const aim = deckGunAim(v, gun, yaw, pitch);
  const barrel = direction(v.yaw + aim.yaw, aim.pitch);
  const p = deckGunPivot(v, gun);
  const d = direction(v.yaw + aim.yaw + jitter[0] * gun.spread, aim.pitch + jitter[1] * gun.spread);
  return { ox: p.x + barrel.x * gun.barrel, oy: p.y + barrel.y * gun.barrel, oz: p.z + barrel.z * gun.barrel, dx: d.x, dy: d.y, dz: d.z };
}
