import type { StaticBox } from '../casino/geometry';
import { AIRPORT_ISLAND, AIRPORT_ORIGIN } from './isla-larga';

/**
 * The airport's control tower: a concrete shaft on a low base building, on the apron between the hangars and the
 * terminal's end, with a glazed cab leaning out over the top and a mast above it. Plan (metres, x east, z south): the
 * shaft is 8 m square 462 m east and 24 m south of the airport's origin, 30 m high; the cab on top is 13 m across and 5 m high, its floor a walkway ring
 * that oversails the shaft; the base building is 20 x 14 m and 5 m high around the shaft's foot.
 *
 * It is solid (no way up inside yet): the base, the shaft and the cab are colliders (towerStatics), and the cab's
 * roof and the base's roof hold whoever lands on them. The client draws the same parts (client airport-tower-view.ts).
 */
export const AIRPORT_TOWER = {
  x: AIRPORT_ORIGIN.x + 462,
  z: AIRPORT_ISLAND.north + 24,
  /** The shaft's half-width and its top (the cab's floor). */
  shaft: 4,
  shaftTop: 30,
  /** The cab's half-width at its floor, and its roof's height. */
  cab: 6.5,
  cabTop: 35.6,
  /** The base building's half-sizes and height. */
  baseX: 10,
  baseZ: 7,
  baseTop: 5,
  /** The mast's top (drawn; too thin to collide). */
  mastTop: 44,
} as const;

/** The tower's solids, in a fixed order: the base building, the shaft above it, the cab. */
export function airportTowerStatics(): StaticBox[] {
  const t = AIRPORT_TOWER;
  return [
    { x: t.x, y: t.baseTop / 2, z: t.z, hx: t.baseX, hy: t.baseTop / 2, hz: t.baseZ },
    { x: t.x, y: (t.baseTop + t.shaftTop) / 2, z: t.z, hx: t.shaft, hy: (t.shaftTop - t.baseTop) / 2, hz: t.shaft },
    { x: t.x, y: (t.shaftTop + t.cabTop) / 2, z: t.z, hx: t.cab, hy: (t.cabTop - t.shaftTop) / 2, hz: t.cab },
  ];
}
