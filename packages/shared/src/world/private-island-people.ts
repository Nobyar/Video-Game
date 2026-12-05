import { PartyAct } from '../leisure/club-party';
import { ISLAND_BAR, ISLAND_DANCE_FLOOR, ISLAND_DJ_BOOTH, ISLAND_STAGE } from './private-island';

/**
 * Cayo Sereno's party (docs/FORK-ROADMAP.md C10): a crowd dancing on the floor facing the stage, the DJ at the decks,
 * the bartender behind the beach bar and patrons along its counter with drinks. They are real pedestrians (the
 * server's IslandCrowd posts them and holds them at their marks), in the street cast's bodies (`look` 0 to 14).
 */
export interface IslandPerson {
  role: 'dancer' | 'dj' | 'bartender' | 'patron';
  x: number;
  /** The floor under their feet. */
  y: number;
  z: number;
  /** Heading (yaw 0 faces -Z, as on the wire). */
  yaw: number;
  look: number;
  /** PartyAct. */
  act: number;
}

/** The street cast's size (server pedestrians.ts PED_LOOKS). */
const LOOKS = 15;
const FACE_WEST = Math.PI / 2;
const FACE_EAST = -Math.PI / 2;
const FACE_NORTH = 0;
const FACE_SOUTH = Math.PI;

function build(): IslandPerson[] {
  const out: IslandPerson[] = [];
  const f = ISLAND_DANCE_FLOOR;
  // Dancers: a loose grid on the floor, four rows of four, each nudged off the grid so the crowd doesn't read as one.
  let n = 0;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      const jitterX = (((i * 7 + j * 3) % 5) - 2) * 0.3;
      const jitterZ = (((i * 3 + j * 5) % 5) - 2) * 0.3;
      const x = f.west + 1.8 + i * 2.6 + jitterX;
      const z = f.north + 2.2 + j * 3.6 + jitterZ;
      // Most face the stage; a few turn to their neighbours.
      const yaw = FACE_WEST + (n % 5 === 0 ? 0.9 : n % 7 === 0 ? -0.8 : 0);
      out.push({ role: 'dancer', x, y: f.top, z, yaw, look: (n * 4 + 1) % LOOKS, act: PartyAct.Dance });
      n++;
    }
  }
  const booth = ISLAND_DJ_BOOTH;
  out.push({ role: 'dj', x: booth.west - 0.6, y: ISLAND_STAGE.rise, z: (booth.north + booth.south) / 2, yaw: FACE_EAST, look: 9, act: PartyAct.Dance });
  const bar = ISLAND_BAR;
  out.push({ role: 'bartender', x: (bar.west + bar.east) / 2, y: 0, z: bar.north - 0.8, yaw: FACE_SOUTH, look: 6, act: PartyAct.None });
  [0.8, 2.3, 3.9, 5.6, 7.2].forEach((dx, i) => out.push({ role: 'patron', x: bar.west + dx, y: 0, z: bar.south + 0.55, yaw: FACE_NORTH + (i % 2 ? 0.25 : -0.2), look: (i * 6 + 2) % LOOKS, act: i === 2 ? PartyAct.Chat : PartyAct.Drink }));
  return out;
}

export const ISLAND_PEOPLE: readonly IslandPerson[] = build();
/** Where the party is, for who gets sent it: the dance floor's middle. */
export const ISLAND_PARTY_CENTRE = { x: (ISLAND_DANCE_FLOOR.west + ISLAND_DANCE_FLOOR.east) / 2, z: (ISLAND_DANCE_FLOOR.north + ISLAND_DANCE_FLOOR.south) / 2 } as const;
