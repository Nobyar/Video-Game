import type { StaticBox } from '../casino/geometry';
import type { Area } from './isla-districts';
import { ISLA_X } from './isla-larga';

/**
 * Isla Larga's courtyard, Plaza del Sol: the open middle of the downtown block south of the boulevard, closed in by
 * the backs of its shops and reached down the alleys between them. Paved in terracotta round a tiered fountain, with
 * raised planters in its corners, benches facing the fountain, café tables with umbrellas along its long sides, and
 * strings of lights overhead from end to end.
 *
 * The fountain's basin, the planters and the benches are solid; the tables and the lights are not (the tables stand
 * along the edges, out of the way).
 */
export const ISLA_COURTYARD: Area = { west: ISLA_X + 111, east: ISLA_X + 158, north: 21.6, south: 36.4 };
export const COURTYARD_NAME = 'Plaza del Sol';

/** The fountain: its basin (round, outer radius, rim height and thickness) and the tiers stacked on its pedestal. */
export const COURTYARD_FOUNTAIN = { radius: 2.6, rim: 0.55, rimThick: 0.3, tiers: [{ r: 1.3, y: 1.1 }, { r: 0.7, y: 1.9 }], top: 2.5 } as const;
/** A raised planter in each corner: square, with a hedge in it. */
export const COURTYARD_PLANTER = { size: 3, height: 0.6, inset: 1.2 } as const;
/** A bench: length, depth and seat height. */
export const COURTYARD_BENCH = { length: 2, depth: 0.55, height: 0.45, back: 0.85 } as const;

const mid = { x: (ISLA_COURTYARD.west + ISLA_COURTYARD.east) / 2, z: (ISLA_COURTYARD.north + ISLA_COURTYARD.south) / 2 };
export const COURTYARD_CENTRE = mid;

/** The planters' centres, one in from each corner. */
export const COURTYARD_PLANTERS: readonly { x: number; z: number }[] = (() => {
  const P = COURTYARD_PLANTER;
  const o = P.inset + P.size / 2;
  const c = ISLA_COURTYARD;
  return [
    { x: c.west + o, z: c.north + o },
    { x: c.east - o, z: c.north + o },
    { x: c.west + o, z: c.south - o },
    { x: c.east - o, z: c.south - o },
  ];
})();

/** Four benches round the fountain, each `yaw` turned to face it (0 faces +z). */
export const COURTYARD_BENCHES: readonly { x: number; z: number; yaw: number }[] = [
  { x: mid.x - 5.5, z: mid.z, yaw: Math.PI / 2 },
  { x: mid.x + 5.5, z: mid.z, yaw: -Math.PI / 2 },
  { x: mid.x, z: mid.z - 4.6, yaw: 0 },
  { x: mid.x, z: mid.z + 4.6, yaw: Math.PI },
];

/** Café tables (each with two chairs and an umbrella) in rows along the north and south sides, between the planters. */
export const COURTYARD_TABLES: readonly { x: number; z: number }[] = (() => {
  const c = ISLA_COURTYARD;
  const P = COURTYARD_PLANTER;
  const out: { x: number; z: number }[] = [];
  const from = c.west + P.inset + P.size + 2.5;
  const to = c.east - P.inset - P.size - 2.5;
  for (const z of [c.north + 1.6, c.south - 1.6]) {
    for (let x = from; x <= to + 1e-6; x += 3.4) {
      // Leave the middle clear: the fountain and the benches north and south of it.
      if (Math.abs(x - mid.x) < 3) continue;
      out.push({ x, z });
    }
  }
  return out;
})();

const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number): StaticBox => ({ x, y, z, hx, hy, hz });

/** The solids: the fountain's basin (an octagon of rim boxes and the pedestal), the planters and the benches. */
export function islaCourtyardStatics(): StaticBox[] {
  const F = COURTYARD_FOUNTAIN;
  const out: StaticBox[] = [];
  // The rim as eight boxes round the circle, each a chord of it.
  const sides = 8;
  const chord = 2 * F.radius * Math.sin(Math.PI / sides);
  for (let i = 0; i < sides; i++) {
    const a = ((i + 0.5) / sides) * Math.PI * 2;
    const r = F.radius * Math.cos(Math.PI / sides) - F.rimThick / 2;
    const x = mid.x + Math.cos(a) * r;
    const z = mid.z + Math.sin(a) * r;
    // Axis-aligned boxes can't turn, so each covers its chord's extent; the diagonal ones are squarer, which is fine for a
    // knee-high wall.
    const ex = Math.abs(Math.sin(a)) * chord / 2 + Math.abs(Math.cos(a)) * F.rimThick / 2;
    const ez = Math.abs(Math.cos(a)) * chord / 2 + Math.abs(Math.sin(a)) * F.rimThick / 2;
    out.push(box(x, F.rim / 2, z, ex, F.rim / 2, ez));
  }
  out.push(box(mid.x, F.top / 2, mid.z, 0.3, F.top / 2, 0.3));
  const P = COURTYARD_PLANTER;
  for (const p of COURTYARD_PLANTERS) out.push(box(p.x, P.height / 2, p.z, P.size / 2, P.height / 2, P.size / 2));
  const B = COURTYARD_BENCH;
  for (const b of COURTYARD_BENCHES) {
    const along = Math.abs(Math.cos(b.yaw)) > 0.5;
    out.push(box(b.x, B.height / 2, b.z, along ? B.length / 2 : B.depth / 2, B.height / 2, along ? B.depth / 2 : B.length / 2));
  }
  return out;
}
