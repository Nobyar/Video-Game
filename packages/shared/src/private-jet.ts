/**
 * The private jet (aircraft.ts PRIVATE_JET): a small twin-engined business jet that parks on the jet centre's stands
 * (world/private-aviation.ts). Its shape here is the client's code-built model's (client private-jet-model.ts), in the
 * same frame: metres, nose on -Z, +Y up, wheels on y = 0.
 *
 * About 16 m long with a 15.4 m span: a fuselage 1.9 m across, low swept wings, two engines on the tail and a T-tail.
 */
export const PRIVATE_JET_SHAPE = {
  /** The fuselage: its half-width, floor and roof heights, and where the cylinder runs (nose and tail cones beyond). */
  radius: 0.95,
  axisY: 1.75,
  noseZ: -8,
  cabinFrontZ: -5.6,
  cabinBackZ: 4.6,
  tailZ: 8,
  /** The wings: root chord from z0 to z1 at the side of the fuselage, tips at `span` out, swept back by `sweep`. */
  wing: { y: 1.15, z0: -0.6, z1: 3.0, span: 7.7, tipChord: 1.2, sweep: 2.6, dihedral: 0.35, thickness: 0.22 },
  /** The engines: either side of the tail, their middle at (±x, y), from z0 to z1, this round. */
  engine: { x: 1.6, y: 2.25, z0: 3.4, z1: 6.4, radius: 0.5 },
  /** The fin (its top) and the tailplane on top of it. */
  fin: { z0: 4.8, z1: 7.9, top: 4.6, sweep: 1.6 },
  tailplane: { span: 3.1, chord: 1.4 },
  /** The legs: the nose leg's z and the main pair's x and z; the wheels' radius (their bottoms on y = 0). */
  gear: { noseZ: -5.4, mainX: 1.35, mainZ: 1.6, wheel: 0.33 },
} as const;

/** The corners of an axis-aligned box as a hull's vertex list (x, y, z after another). */
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] => {
  const out: number[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(x, y, z);
  return out;
};

/**
 * The jet's collision shape: convex hulls in the model's frame (as aircraft-hulls.ts), by hand from PRIVATE_JET_SHAPE:
 * the nose, the cabin, the tail cone, each wing, each engine, the fin and the tailplane.
 */
export function privateJetHull(): number[][] {
  const S = PRIVATE_JET_SHAPE;
  const r = S.radius;
  const [lo, hi] = [S.axisY - r, S.axisY + r];
  const W = S.wing;
  const E = S.engine;
  const F = S.fin;
  const wing = (side: number): number[] => {
    const tipZ0 = W.z0 + W.sweep;
    const tipY = W.y + W.dihedral;
    return [
      side * r, W.y, W.z0, side * r, W.y, W.z1, side * r, W.y + W.thickness, W.z0, side * r, W.y + W.thickness, W.z1,
      side * W.span, tipY, tipZ0, side * W.span, tipY, tipZ0 + W.tipChord, side * W.span, tipY + 0.08, tipZ0, side * W.span, tipY + 0.08, tipZ0 + W.tipChord,
    ];
  };
  return [
    // The nose: from the cockpit's front, tapering to the tip a little below the axis.
    [...box(-r, r, lo, hi, S.cabinFrontZ, S.cabinFrontZ), 0, S.axisY - 0.25, S.noseZ, -0.2, S.axisY - 0.1, S.noseZ + 0.3, 0.2, S.axisY - 0.1, S.noseZ + 0.3],
    box(-r, r, lo, hi, S.cabinFrontZ, S.cabinBackZ),
    // The tail cone: narrowing and rising to the fin's foot.
    [...box(-r, r, lo, hi, S.cabinBackZ, S.cabinBackZ), ...box(-0.3, 0.3, S.axisY + 0.1, S.axisY + 0.7, S.tailZ, S.tailZ)],
    wing(-1),
    wing(1),
    box(-E.x - E.radius, -E.x + E.radius, E.y - E.radius, E.y + E.radius, E.z0, E.z1),
    box(E.x - E.radius, E.x + E.radius, E.y - E.radius, E.y + E.radius, E.z0, E.z1),
    // The fin, swept back, and the tailplane across its top.
    [-0.12, S.axisY + 0.5, F.z0, 0.12, S.axisY + 0.5, F.z0, -0.12, S.axisY + 0.5, F.z1, 0.12, S.axisY + 0.5, F.z1, -0.1, F.top, F.z0 + F.sweep, 0.1, F.top, F.z0 + F.sweep, -0.1, F.top, F.z1, 0.1, F.top, F.z1],
    box(-S.tailplane.span, S.tailplane.span, F.top - 0.12, F.top + 0.05, F.z1 - S.tailplane.chord, F.z1),
  ];
}

/**
 * Seats (the model's frame): the pilot on the left of the cockpit and the co-pilot beside them, then four club seats
 * in the cabin, two facing two.
 */
export const PRIVATE_JET_SEATS: readonly (readonly [number, number, number])[] = [
  [-0.42, 1.35, -5.1],
  [0.42, 1.35, -5.1],
  [-0.48, 1.3, -2.9],
  [0.48, 1.3, -2.9],
  [-0.48, 1.3, -0.9],
  [0.48, 1.3, -0.9],
];
export const PRIVATE_JET_SEAT_NAMES: readonly string[] = ['Pilot', 'Co-pilot', 'Cabin', 'Cabin', 'Cabin', 'Cabin'];
