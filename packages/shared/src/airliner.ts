import { VehicleModel } from './boat';

/**
 * The airliners waiting in the airline hangars to be stolen (world/airport-hangars.ts HANGAR_AIRLINERS), one per
 * airline and each its own type, painted in that airline's colours with its mark on the fin (client airliner-model.ts):
 *
 * - Shiett Airlines: a narrow-body twinjet the size of a 737-700, engines slung under low swept wings, winglets.
 * - Deport Air: a rear-engined twinjet, its two engines on the tail cone's sides under a T-tail, clean wings.
 * - Divided Airlines: a high-wing twin turboprop, smaller and slower, propellers on nacelles under the wing, a T-tail.
 * - Unamerican Airlines: a trijet, one engine each side of the tail cone and a third in the tail under the fin, a T-tail.
 *
 * All are the game's own designs, not any maker's. Each shape here is its client model's (in the same frame: metres,
 * nose on -Z, +Y up, wheels on y = 0), so the collision hulls (airlinerHull) match what's drawn. Every one fits the
 * hangars' AIRLINER_ENVELOPE (33.6 m long, 34.3 m span, 12.5 m to the top of the fin).
 */

/** An engine: a nacelle round (x, y) from z0 to z1, hung under the wing, on a stub off the fuselage, or in the tail. */
export interface AirlinerEngine {
  x: number;
  y: number;
  z0: number;
  z1: number;
  radius: number;
  mount: 'wing' | 'fuselage' | 'tail';
  /** A turboprop's propeller: its radius (its disc just ahead of the nacelle). */
  prop?: number;
}

export interface AirlinerShape {
  /** The fuselage: its radius, the axis's height, and where the full-width cabin runs (nose and tail cones beyond). */
  radius: number;
  axisY: number;
  noseZ: number;
  cabinFrontZ: number;
  cabinBackZ: number;
  tailZ: number;
  /** How far the tail cone's centreline sweeps up from the cabin's to its tip. */
  tailRise: number;
  /**
   * The wings: their underside's height at the root (low on the belly, or high across the top), the root's x (0 for a
   * high wing that runs across the roof), root chord z0 to z1, tips at `span` out, swept back by `sweep`, with winglets
   * or without.
   */
  wing: { y: number; root: number; z0: number; z1: number; span: number; tipChord: number; sweep: number; dihedral: number; thickness: number; winglets: boolean };
  engines: readonly AirlinerEngine[];
  /** The fin: its root from z0 to z1 on the tail, its top's height, and how far its leading edge sweeps back to it. */
  fin: { z0: number; z1: number; top: number; sweep: number };
  /** The tailplane: its height (low on the tail cone, or on top of the fin), half span, chord, and its trailing edge's z. */
  tailplane: { y: number; span: number; chord: number; z1: number };
  /** The legs: the nose leg's z and the main pair's x and z; the wheels' radius; how high each leg folds up into its bay. */
  gear: { noseZ: number; mainX: number; mainZ: number; wheel: number; noseBay: number; mainBay: number };
  /** The pilots' seats' z on the flight deck. */
  deckZ: number;
}

/** An airliner type: its vehicle model, the hangar (AIRPORT_HANGARS index) it waits in, and its shape and handling. */
export interface AirlinerType {
  model: number;
  hangar: number;
  /** What it's called on the controls card. */
  name: string;
  shape: AirlinerShape;
  mass: number;
  maxSpeed: number;
  wing: { stall: number; rotate: number; thrust: number; maxG: number; rollRate: number };
  eye: number;
  exitSide: number;
}

/** Shiett Airlines' twinjet (the 737-700-sized one). */
const TWINJET: AirlinerShape = {
  radius: 1.88,
  axisY: 3.0,
  noseZ: -16.8,
  cabinFrontZ: -11.5,
  cabinBackZ: 8.5,
  tailZ: 16.8,
  tailRise: 1.0,
  wing: { y: 1.75, root: 1.5, z0: -3.6, z1: 3.4, span: 17.15, tipChord: 1.6, sweep: 7.2, dihedral: 1.1, thickness: 0.45, winglets: true },
  engines: [
    { x: -5.0, y: 1.55, z0: -7.2, z1: -2.6, radius: 0.95, mount: 'wing' },
    { x: 5.0, y: 1.55, z0: -7.2, z1: -2.6, radius: 0.95, mount: 'wing' },
  ],
  fin: { z0: 9.8, z1: 16.4, top: 12.5, sweep: 4.6 },
  tailplane: { y: 3.55, span: 7.2, chord: 3.4, z1: 16.2 },
  gear: { noseZ: -13.6, mainX: 2.9, mainZ: 1.8, wheel: 0.56, noseBay: 1.2, mainBay: 1.85 },
  deckZ: -13.9,
};

/** Deport Air's rear-engined twinjet: a slimmer, lower fuselage, clean wings set further back, engines on the tail. */
const REAR_JET: AirlinerShape = {
  radius: 1.66,
  axisY: 2.6,
  noseZ: -16.7,
  cabinFrontZ: -11.8,
  cabinBackZ: 7.4,
  tailZ: 16.7,
  tailRise: 0.75,
  wing: { y: 1.35, root: 1.3, z0: -1.6, z1: 4.8, span: 16.2, tipChord: 1.5, sweep: 6.2, dihedral: 1.0, thickness: 0.42, winglets: false },
  engines: [
    { x: -2.75, y: 3.4, z0: 8.0, z1: 12.6, radius: 0.82, mount: 'fuselage' },
    { x: 2.75, y: 3.4, z0: 8.0, z1: 12.6, radius: 0.82, mount: 'fuselage' },
  ],
  fin: { z0: 10.2, z1: 15.8, top: 9.8, sweep: 3.8 },
  tailplane: { y: 9.62, span: 6.2, chord: 2.9, z1: 16.4 },
  gear: { noseZ: -13.9, mainX: 2.55, mainZ: 2.9, wheel: 0.5, noseBay: 1.05, mainBay: 1.55 },
  deckZ: -14.0,
};

/** Divided Airlines' high-wing twin turboprop: shorter and narrower, the wing across the roof, propellers out front. */
const TURBOPROP: AirlinerShape = {
  radius: 1.42,
  axisY: 2.35,
  noseZ: -13.6,
  cabinFrontZ: -9.4,
  cabinBackZ: 6.2,
  tailZ: 13.6,
  tailRise: 0.95,
  wing: { y: 3.5, root: 0, z0: -3.1, z1: -0.5, span: 13.5, tipChord: 1.5, sweep: 0.6, dihedral: 0.1, thickness: 0.38, winglets: false },
  engines: [
    { x: -4.1, y: 3.12, z0: -4.6, z1: 1.2, radius: 0.55, mount: 'wing', prop: 1.95 },
    { x: 4.1, y: 3.12, z0: -4.6, z1: 1.2, radius: 0.55, mount: 'wing', prop: 1.95 },
  ],
  fin: { z0: 8.4, z1: 13.2, top: 7.9, sweep: 2.8 },
  tailplane: { y: 7.72, span: 3.9, chord: 1.9, z1: 13.6 },
  gear: { noseZ: -11.6, mainX: 1.75, mainZ: 0.6, wheel: 0.45, noseBay: 0.95, mainBay: 1.2 },
  deckZ: -11.4,
};

/** Unamerican Airlines' trijet: steeply swept wings, an engine each side of the tail and the third in it, a T-tail. */
const TRIJET: AirlinerShape = {
  radius: 1.86,
  axisY: 2.95,
  noseZ: -16.7,
  cabinFrontZ: -11.6,
  cabinBackZ: 6.8,
  tailZ: 16.4,
  tailRise: 1.1,
  wing: { y: 1.75, root: 1.5, z0: -4.4, z1: 2.8, span: 16.4, tipChord: 1.4, sweep: 8.6, dihedral: 0.9, thickness: 0.45, winglets: false },
  engines: [
    { x: -2.95, y: 3.9, z0: 9.0, z1: 13.4, radius: 0.8, mount: 'fuselage' },
    { x: 2.95, y: 3.9, z0: 9.0, z1: 13.4, radius: 0.8, mount: 'fuselage' },
    { x: 0, y: 4.55, z0: 11.4, z1: 16.85, radius: 0.72, mount: 'tail' },
  ],
  fin: { z0: 11.0, z1: 16.2, top: 11.7, sweep: 4.4 },
  tailplane: { y: 11.52, span: 5.6, chord: 2.7, z1: 16.6 },
  gear: { noseZ: -13.9, mainX: 2.9, mainZ: 1.4, wheel: 0.56, noseBay: 1.2, mainBay: 1.85 },
  deckZ: -13.9,
};

/** The four, in hangar order (west to east): Shiett Airlines, Deport Air, Divided Airlines, Unamerican Airlines. */
export const AIRLINER_TYPES: readonly AirlinerType[] = [
  {
    model: VehicleModel.Twinjet,
    hangar: 0,
    name: 'Twinjet',
    shape: TWINJET,
    mass: 40000,
    maxSpeed: 110,
    wing: { stall: 46, rotate: 56, thrust: 7, maxG: 2.5, rollRate: 0.9 },
    eye: 5.5,
    exitSide: 2.4,
  },
  {
    model: VehicleModel.RearJet,
    hangar: 1,
    name: 'Rear-engined jet',
    shape: REAR_JET,
    mass: 36000,
    maxSpeed: 112,
    wing: { stall: 47, rotate: 57, thrust: 7.2, maxG: 2.5, rollRate: 0.95 },
    eye: 5.0,
    exitSide: 2.2,
  },
  {
    model: VehicleModel.Turboprop,
    hangar: 2,
    name: 'Turboprop',
    shape: TURBOPROP,
    mass: 20000,
    maxSpeed: 85,
    wing: { stall: 34, rotate: 42, thrust: 7.5, maxG: 2.8, rollRate: 1.0 },
    eye: 4.4,
    exitSide: 1.9,
  },
  {
    model: VehicleModel.Trijet,
    hangar: 3,
    name: 'Trijet',
    shape: TRIJET,
    mass: 42000,
    maxSpeed: 115,
    wing: { stall: 48, rotate: 58, thrust: 8, maxG: 2.5, rollRate: 0.85 },
    eye: 5.4,
    exitSide: 2.4,
  },
];

const BY_MODEL = new Map(AIRLINER_TYPES.map((t) => [t.model, t]));

/** The airliner type of vehicle model `model`, or undefined if it isn't one. */
export const airlinerType = (model: number | undefined): AirlinerType | undefined => (model === undefined ? undefined : BY_MODEL.get(model));
/** Whether a vehicle is one of the airliners. */
export const isAirliner = (v: { model?: number }): boolean => BY_MODEL.has(v.model ?? -1);

/** The Shiett Airlines twinjet's shape, the largest: the hangars are built round it. */
export const AIRLINER_SHAPE = TWINJET;

/** The fuselage's centreline height at z: the nose droops a little, the tail cone sweeps up to the fin. */
export function airlinerAxisAt(s: AirlinerShape, z: number): number {
  const droopFrom = s.cabinFrontZ - 1.5;
  if (z < droopFrom) return s.axisY - 0.24 * s.radius * ((droopFrom - z) / (droopFrom - s.noseZ)) ** 1.5;
  if (z > s.cabinBackZ) return s.axisY + s.tailRise * ((z - s.cabinBackZ) / (s.tailZ - s.cabinBackZ)) ** 1.3;
  return s.axisY;
}

/** The corners of an axis-aligned box as a hull's vertex list (x, y, z after another). */
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] => {
  const out: number[] = [];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(x, y, z);
  return out;
};

/** A wing's height at x out from the centreline (its underside, dihedral included). */
export const wingYAt = (s: AirlinerShape, x: number): number => s.wing.y + (Math.abs(x) / s.wing.span) * s.wing.dihedral;

/**
 * An airliner's collision shape: convex hulls in the model's frame (as aircraft-hulls.ts), by hand from its shape: the
 * nose, the cabin, the tail cone, each wing, each engine nacelle, the fin and the tailplane.
 */
export function airlinerHull(s: AirlinerShape): number[][] {
  const r = s.radius;
  const [lo, hi] = [s.axisY - r, s.axisY + r];
  const W = s.wing;
  const F = s.fin;
  const T = s.tailplane;
  const tip = airlinerAxisAt(s, s.tailZ);
  const wing = (side: number): number[] => {
    const tipZ0 = W.z0 + W.sweep;
    const tipY = wingYAt(s, W.span);
    const root = side * Math.max(W.root, 0.01);
    return [
      root, W.y, W.z0, root, W.y, W.z1, root, W.y + W.thickness, W.z0, root, W.y + W.thickness, W.z1,
      side * W.span, tipY, tipZ0, side * W.span, tipY, tipZ0 + W.tipChord, side * W.span, tipY + 0.12, tipZ0, side * W.span, tipY + 0.12, tipZ0 + W.tipChord,
    ];
  };
  const finFoot = airlinerAxisAt(s, F.z0) + r * 0.6;
  return [
    // The nose: from the cabin's front, tapering to the tip a little below the axis.
    [...box(-r, r, lo, hi, s.cabinFrontZ, s.cabinFrontZ), 0, s.axisY - 0.5, s.noseZ, -0.4, s.axisY - 0.2, s.noseZ + 0.6, 0.4, s.axisY - 0.2, s.noseZ + 0.6],
    box(-r, r, lo, hi, s.cabinFrontZ, s.cabinBackZ),
    // The tail cone: narrowing and rising to its tip.
    [...box(-r, r, lo, hi, s.cabinBackZ, s.cabinBackZ), ...box(-0.4, 0.4, tip - 0.45, tip + 0.45, s.tailZ, s.tailZ)],
    wing(-1),
    wing(1),
    ...s.engines.map((e) => box(e.x - e.radius, e.x + e.radius, e.y - e.radius, e.y + e.radius, e.z0, e.z1)),
    // The fin, swept back, from the tail cone's top.
    [-0.2, finFoot, F.z0, 0.2, finFoot, F.z0, -0.2, finFoot, F.z1, 0.2, finFoot, F.z1, -0.12, F.top, F.z0 + F.sweep, 0.12, F.top, F.z0 + F.sweep, -0.12, F.top, F.z1, 0.12, F.top, F.z1],
    box(-T.span, T.span, T.y - 0.12, T.y + 0.12, T.z1 - T.chord, T.z1),
  ];
}

/**
 * Seats (the model's frame): the captain on the left of the flight deck and the first officer beside them, then
 * seven in the cabin's front rows, either side of the aisle (the digits 1 to 9 pick them).
 */
export function airlinerSeats(s: AirlinerShape): (readonly [number, number, number])[] {
  const [deck, floor] = [s.axisY - 0.35, s.axisY - 0.5];
  const [outer, inner] = [s.radius * 0.585, s.radius * 0.32];
  const [row1, row2] = [s.cabinFrontZ + 1.1, s.cabinFrontZ + 1.9];
  return [
    [-0.55, deck, s.deckZ],
    [0.55, deck, s.deckZ],
    [-outer, floor, row1],
    [-inner, floor, row1],
    [inner, floor, row1],
    [outer, floor, row1],
    [-outer, floor, row2],
    [-inner, floor, row2],
    [inner, floor, row2],
  ];
}

const SEAT_NAMES: readonly string[] = ['Captain', 'First officer'];
/** A seat's name on the seat panel. */
export const airlinerSeatName = (seat: number): string => SEAT_NAMES[seat] ?? 'Cabin';
