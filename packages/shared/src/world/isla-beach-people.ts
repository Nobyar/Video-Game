import { PartyAct } from '../leisure/club-party';
import { loungerAt } from '../leisure/beach';
import { ISLA_BEACH_SETS, LIFEGUARD_STAND, LIFEGUARD_STANDS } from './isla-beach';

/**
 * Isla Larga's beachgoers and lifeguards (docs/FORK-ROADMAP.md, A6): people on the sand by the umbrella sets, chatting
 * in twos or standing with a drink, and a lifeguard on each stand's deck looking out to sea. They are real pedestrians
 * posted by the server (server/isla-beach-people.ts): they can be shot or run over, they crouch when something
 * frightens them and go back to their places after, and someone killed is replaced a minute later. Pure: the same
 * sets give the same people.
 */
export interface BeachPerson {
  role: 'beachgoer' | 'lifeguard';
  /** Where they stand (y is the floor under their feet), and which way they face (pedestrian yaw: 0 faces -Z). */
  x: number;
  y: number;
  z: number;
  yaw: number;
  act: PartyAct;
  look: number;
}

/** Facing from (x, z) towards (tx, tz), as pedestrians turn. */
const face = (x: number, z: number, tx: number, tz: number): number => Math.atan2(-(tx - x), -(tz - z));

/** Civilian looks for the beachgoers, and the lifeguards'. */
const LOOKS = [1, 3, 4, 6, 8, 9, 12, 14, 16, 18, 20, 22];
const LIFEGUARD_LOOKS = [5, 11, 17];

function people(): BeachPerson[] {
  const out: BeachPerson[] = [];
  // Every third set has company: two chatting at the foot of its loungers, or one with a drink beside its umbrella.
  ISLA_BEACH_SETS.forEach((s, i) => {
    if (i % 3 !== 1) return;
    // The seaward side of the set: past the loungers' feet (local +x, which turns to (cos yaw, -sin yaw)).
    const [fx, fz] = [Math.cos(s.yaw), -Math.sin(s.yaw)];
    const [sx, sz] = [-fz, fx];
    const foot = { x: s.x + fx * 1.9, z: s.z + fz * 1.9 };
    if ((i / 3) % 2 < 1) {
      const a = { x: foot.x + sx * 0.6, z: foot.z + sz * 0.6 };
      const b = { x: foot.x - sx * 0.6, z: foot.z - sz * 0.6 };
      out.push({ role: 'beachgoer', x: a.x, y: 0, z: a.z, yaw: face(a.x, a.z, b.x, b.z), act: PartyAct.Chat, look: LOOKS[out.length % LOOKS.length]! });
      out.push({ role: 'beachgoer', x: b.x, y: 0, z: b.z, yaw: face(b.x, b.z, a.x, a.z), act: PartyAct.Chat, look: LOOKS[out.length % LOOKS.length]! });
    } else {
      const l = loungerAt(s, 1);
      const p = { x: l.x + fx * 1.4 + sx * 0.7, z: l.z + fz * 1.4 + sz * 0.7 };
      out.push({ role: 'beachgoer', x: p.x, y: 0, z: p.z, yaw: face(p.x, p.z, p.x + fx, p.z + fz), act: PartyAct.Drink, look: LOOKS[out.length % LOOKS.length]! });
    }
  });
  // A lifeguard on each stand's deck, in front of the hut, looking out to sea.
  LIFEGUARD_STANDS.forEach((g, i) => {
    const [fx, fz] = [Math.cos(g.yaw), -Math.sin(g.yaw)];
    const at = { x: g.x + fx * (LIFEGUARD_STAND.depth / 2 + 0.55), z: g.z + fz * (LIFEGUARD_STAND.depth / 2 + 0.55) };
    out.push({ role: 'lifeguard', x: at.x, y: LIFEGUARD_STAND.deck + 0.06, z: at.z, yaw: face(at.x, at.z, at.x + fx, at.z + fz), act: PartyAct.None, look: LIFEGUARD_LOOKS[i % LIFEGUARD_LOOKS.length]! });
  });
  return out;
}

export const ISLA_BEACH_PEOPLE: readonly BeachPerson[] = people();

/** Someone killed is replaced after this long (s), once nobody is near their place. */
export const BEACH_PERSON_RETURN_SECONDS = 60;
