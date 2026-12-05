/**
 * The airliner (aircraft.ts AIRLINER): a narrow-body twinjet the size of a 737-700, painted in its hangar's airline's
 * colour (Shiett Airlines' yellow, client airliner-model.ts AIRLINER_LIVERIES) with no name or marks, that waits in the airline hangars (world/airport-hangars.ts HANGAR_AIRLINERS) to be stolen. Its shape
 * here is the client's code-built model's (client airliner-model.ts), in the same frame: metres, nose on -Z, +Y up,
 * wheels on y = 0.
 *
 * 33.6 m long with a 34.3 m span over the winglets and 12.5 m to the top of the fin (AIRLINER_ENVELOPE, which the
 * hangars are built to take): a fuselage 3.76 m across, low swept wings with an engine slung under each, a low-set
 * tailplane and a tall fin.
 */
export const AIRLINER_SHAPE = {
  /** The fuselage: its radius, the axis's height, and where the full-width cabin runs (nose and tail cones beyond). */
  radius: 1.88,
  axisY: 3.0,
  noseZ: -16.8,
  cabinFrontZ: -11.5,
  cabinBackZ: 8.5,
  tailZ: 16.8,
  /** The wings: root chord from z0 to z1 at the side of the fuselage, tips at `span` out, swept back by `sweep`. */
  wing: { y: 1.75, z0: -3.6, z1: 3.4, span: 17.15, tipChord: 1.6, sweep: 7.2, dihedral: 1.1, thickness: 0.45 },
  /** The engines: under the wings, their middle at (±x, y), from z0 to z1, this round. */
  engine: { x: 5.0, y: 1.55, z0: -7.2, z1: -2.6, radius: 0.95 },
  /** The fin (its top) and the tailplane low on the tail cone. */
  fin: { z0: 9.8, z1: 16.4, top: 12.5, sweep: 4.6 },
  tailplane: { y: 3.55, span: 7.2, chord: 3.4 },
  /** The legs: the nose leg's z and the main pair's x and z; the wheels' radius (their bottoms on y = 0). */
  gear: { noseZ: -13.6, mainX: 2.9, mainZ: 1.8, wheel: 0.56 },
} as const;

/** The corners of an axis-aligned box as a hull's vertex list (x, y, z after another). */
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] => {
  const out: number[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(x, y, z);
  return out;
};

/**
 * The airliner's collision shape: convex hulls in the model's frame (as aircraft-hulls.ts), by hand from
 * AIRLINER_SHAPE: the nose, the cabin, the tail cone, each wing, each engine, the fin and the tailplane.
 */
export function airlinerHull(): number[][] {
  const S = AIRLINER_SHAPE;
  const r = S.radius;
  const [lo, hi] = [S.axisY - r, S.axisY + r];
  const W = S.wing;
  const E = S.engine;
  const F = S.fin;
  const T = S.tailplane;
  const wing = (side: number): number[] => {
    const tipZ0 = W.z0 + W.sweep;
    const tipY = W.y + W.dihedral;
    return [
      side * r * 0.8, W.y, W.z0, side * r * 0.8, W.y, W.z1, side * r * 0.8, W.y + W.thickness, W.z0, side * r * 0.8, W.y + W.thickness, W.z1,
      side * W.span, tipY, tipZ0, side * W.span, tipY, tipZ0 + W.tipChord, side * W.span, tipY + 0.12, tipZ0, side * W.span, tipY + 0.12, tipZ0 + W.tipChord,
    ];
  };
  return [
    // The nose: from the cabin's front, tapering to the tip a little below the axis.
    [...box(-r, r, lo, hi, S.cabinFrontZ, S.cabinFrontZ), 0, S.axisY - 0.5, S.noseZ, -0.4, S.axisY - 0.2, S.noseZ + 0.6, 0.4, S.axisY - 0.2, S.noseZ + 0.6],
    box(-r, r, lo, hi, S.cabinFrontZ, S.cabinBackZ),
    // The tail cone: narrowing and rising to the fin's foot.
    [...box(-r, r, lo, hi, S.cabinBackZ, S.cabinBackZ), ...box(-0.4, 0.4, S.axisY + 0.5, S.axisY + 1.4, S.tailZ, S.tailZ)],
    wing(-1),
    wing(1),
    box(-E.x - E.radius, -E.x + E.radius, E.y - E.radius, E.y + E.radius, E.z0, E.z1),
    box(E.x - E.radius, E.x + E.radius, E.y - E.radius, E.y + E.radius, E.z0, E.z1),
    // The fin, swept back, from the tail cone's top.
    [-0.2, S.axisY + 1.2, F.z0, 0.2, S.axisY + 1.2, F.z0, -0.2, S.axisY + 1.2, F.z1, 0.2, S.axisY + 1.2, F.z1, -0.12, F.top, F.z0 + F.sweep, 0.12, F.top, F.z0 + F.sweep, -0.12, F.top, F.z1, 0.12, F.top, F.z1],
    box(-T.span, T.span, T.y - 0.12, T.y + 0.12, S.tailZ - 0.6 - T.chord, S.tailZ - 0.6),
  ];
}

/**
 * Seats (the model's frame): the captain on the left of the flight deck and the first officer beside them, then
 * seven in the cabin's front rows, either side of the aisle (the digits 1 to 9 pick them).
 */
export const AIRLINER_SEATS: readonly (readonly [number, number, number])[] = [
  [-0.55, 2.65, -13.9],
  [0.55, 2.65, -13.9],
  [-1.1, 2.5, -10.4],
  [-0.6, 2.5, -10.4],
  [0.6, 2.5, -10.4],
  [1.1, 2.5, -10.4],
  [-1.1, 2.5, -9.6],
  [-0.6, 2.5, -9.6],
  [0.6, 2.5, -9.6],
];
export const AIRLINER_SEAT_NAMES: readonly string[] = ['Captain', 'First officer', 'Cabin', 'Cabin', 'Cabin', 'Cabin', 'Cabin', 'Cabin', 'Cabin'];
