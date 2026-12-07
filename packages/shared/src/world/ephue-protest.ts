import { BANK_DOOR, MAIN_DOOR } from '../bank/geometry';
import { EPHUE_BANK } from '../bank/sites';
import { PROTEST_LOOK } from '../net/codec';

/**
 * The protest outside Ephue Bank on Cayo Pilar: a dozen angry people on the sidewalk in front of the bank's doors,
 * dressed in black, some with blue or pink hair, holding up placards against the bank. They are posted server
 * pedestrians (server/src/protest.ts), so they cower, can be shot and run over like anyone on the street; the client
 * draws each one's body, dye and placard from their `look` (PROTEST_LOOK + an index into PROTESTERS).
 *
 * They stand in two loose rows either side of the doors, leaving the doorway clear (the heist goes in through it), most
 * facing the bank and a few turned to the street.
 */

/** The placards' slogans, aimed at the bank. */
export const PROTEST_SIGNS: readonly string[] = [
  'BANKS ROB US FIRST',
  'EPHUE = GREED',
  'HANDS OFF OUR HOMES',
  'NO MORE BAILOUTS',
  'FEES ARE THEFT',
  'PEOPLE OVER PROFIT',
  'CANCEL THE DEBT',
  'YOUR PROFIT, OUR DEBT',
  'SHAME ON EPHUE',
  'STOP THE FORECLOSURES',
  'BREAK UP THE BANKS',
  'WHO BAILS US OUT?',
];

export type ProtestHair = 'own' | 'blue' | 'pink';

export interface Protester {
  x: number;
  z: number;
  yaw: number;
  /** Index into PLAYER_BODIES (shared/look.ts): an everyday body, re-dyed black. */
  body: number;
  hair: ProtestHair;
  /** Index into PROTEST_SIGNS. */
  sign: number;
}

/** The sidewalk in front of the doors (x): the bank's face is 1 m behind its inner edge, the kerb at its outer edge. */
const DOOR_X = BANK_DOOR.x + EPHUE_BANK.dx;
const DOOR_Z = MAIN_DOOR.z + EPHUE_BANK.dz;
/** Facing the bank (-X), and facing the street (+X). */
const AT_BANK = Math.PI / 2;
const AT_STREET = -Math.PI / 2;

/** [dx from the door line, dz from the door, yaw jitter, body, hair, facing the street]. */
const SPOTS: readonly (readonly [number, number, number, number, ProtestHair, boolean])[] = [
  // North of the doors: a front row 1.5 m apart, and two behind its gaps.
  [-0.5, -1.9, 0.1, 0, 'pink', false],
  [-0.4, -3.4, -0.15, 1, 'own', false],
  [-0.6, -4.9, 0.05, 4, 'blue', false],
  [-0.5, -6.4, 0.2, 7, 'own', false],
  [0.9, -2.65, -0.1, 6, 'blue', true],
  [0.9, -5.65, 0.15, 11, 'pink', false],
  // South of the doors.
  [-0.5, 1.9, -0.1, 12, 'blue', false],
  [-0.4, 3.4, 0.15, 3, 'own', false],
  [-0.6, 4.9, -0.05, 10, 'pink', false],
  [-0.5, 6.4, -0.2, 18, 'own', false],
  [0.9, 2.65, 0.1, 19, 'pink', true],
  [0.9, 5.65, -0.15, 20, 'blue', false],
];

export const PROTESTERS: readonly Protester[] = SPOTS.map(([dx, dz, jitter, body, hair, street], i) => ({
  x: DOOR_X + dx,
  z: DOOR_Z + dz,
  yaw: (street ? AT_STREET : AT_BANK) + jitter,
  body,
  hair,
  sign: i % PROTEST_SIGNS.length,
}));

/** A protester's snapshot look, and back: their index in PROTESTERS, or -1 for anyone else. */
export const protestLook = (index: number): number => PROTEST_LOOK + index;
export const protesterOf = (look: number): number => (look >= PROTEST_LOOK && look < PROTEST_LOOK + PROTESTERS.length ? look - PROTEST_LOOK : -1);
