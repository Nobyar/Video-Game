import { BEACH_PERSON_RETURN_SECONDS, ISLA_BEACH_PEOPLE, ISLA_LARGA, TICK_DT, type BeachPerson, type Simulation } from '@game/shared';

const SECOND = Math.round(1 / TICK_DT);
/** A person is looked at every this many ticks. */
const EVERY = 6;
/** A replacement waits until no player is this near the place (m). */
const CLEAR_OF_PLAYERS = 15;

/** What the beach's people need from the room: they are partiers (frightened like anyone, held at their marks with stage()). */
export interface BeachPeopleHooks {
  postPartier(x: number, z: number, yaw: number, look: number, y: number): number;
  stage(id: number, x: number, z: number, yaw: number, speed: number, act: number, y: number): void;
  hunker(id: number, tick: number, ticks: number): void;
  fright(id: number, tick: number): { until: number; x: number; z: number } | null;
  where(id: number): { x: number; z: number; free: boolean } | null;
  isAlive(id: number): boolean;
  players(): Iterable<{ x: number; z: number }>;
}

interface Slot {
  person: BeachPerson;
  id: number;
  back: number;
  restage: boolean;
}

/**
 * Isla Larga's beachgoers and lifeguards (shared/world/isla-beach-people.ts): posted pedestrians at their marks, chatting,
 * drinking or keeping watch. Shot, run over or scared like anyone: a frightened one crouches where they are, then goes
 * back to their mark; one killed is replaced a minute later, once nobody is near. None without Isla Larga in the layout.
 */
export class IslaBeachPeople {
  private readonly slots: Slot[];

  constructor(sim: Simulation, private readonly hooks: BeachPeopleHooks) {
    const here = sim.layout.lands.some((l) => l.name === ISLA_LARGA.name);
    this.slots = here ? ISLA_BEACH_PEOPLE.map((person) => ({ person, id: 0, back: 0, restage: false })) : [];
    for (const s of this.slots) s.id = this.post(s.person);
  }

  /** The people's ids, in ISLA_BEACH_PEOPLE order (0 while one is gone). */
  get ids(): number[] {
    return this.slots.map((s) => s.id);
  }

  private post(p: BeachPerson): number {
    const id = this.hooks.postPartier(p.x, p.z, p.yaw, p.look, p.y);
    this.hooks.stage(id, p.x, p.z, p.yaw, 0, p.act, p.y);
    return id;
  }

  private watched(p: BeachPerson): boolean {
    for (const q of this.hooks.players()) if (Math.hypot(q.x - p.x, q.z - p.z) < CLEAR_OF_PLAYERS) return true;
    return false;
  }

  step(tick: number): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i]!;
      if ((tick + i) % EVERY !== 0) continue;
      if (!s.id) {
        if (tick >= s.back && !this.watched(s.person)) {
          s.id = this.post(s.person);
          s.restage = false;
        }
        continue;
      }
      if (!this.hooks.isAlive(s.id)) {
        s.id = 0;
        s.back = tick + BEACH_PERSON_RETURN_SECONDS * SECOND;
        continue;
      }
      const fright = this.hooks.fright(s.id, tick);
      if (fright) {
        s.restage = true;
        this.hooks.hunker(s.id, tick, fright.until - tick);
        continue;
      }
      if (s.restage && this.hooks.where(s.id)?.free) {
        const p = s.person;
        this.hooks.stage(s.id, p.x, p.z, p.yaw, 0, p.act, p.y);
        s.restage = false;
      }
    }
  }
}
