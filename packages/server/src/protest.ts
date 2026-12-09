import { PROTESTERS, protestLook, TICK_DT } from '@game/shared';

const SECOND = Math.round(1 / TICK_DT);
/** The crowd is looked at this often (ticks): it only replaces the fallen, so it costs nothing in between. */
const EVERY = SECOND;
/** Someone killed (or gone) is replaced this long later, once no player is near the doors. */
export const PROTEST_RETURN_TICKS = 90 * SECOND;
const CLEAR_OF_PLAYERS = 25;

/** What the protest needs from the room: its people are posted pedestrians, like the bank's staff. */
export interface ProtestHooks {
  post(x: number, z: number, yaw: number, look: number): number;
  alive(id: number): boolean;
  take(id: number): void;
  players(): Iterable<{ x: number; z: number }>;
}

/**
 * The protest outside Ephue Bank (shared/world/ephue-protest.ts): a dozen posted pedestrians on the sidewalk in front of
 * the doors. They stand, cower when shots ring out, and can be shot or run over like anyone. Each one killed is
 * replaced a minute and a half later, once nobody is near (the protest comes back).
 */
export class Protest {
  private readonly ids: number[];
  /** By index into PROTESTERS: the tick a fallen protester may be replaced (0 while they stand). */
  private readonly back: number[];

  constructor(private readonly hooks: ProtestHooks) {
    this.ids = PROTESTERS.map((p, i) => hooks.post(p.x, p.z, p.yaw, protestLook(i)));
    this.back = PROTESTERS.map(() => 0);
  }

  /** The protesters' pedestrian ids, by index into PROTESTERS. */
  get people(): readonly number[] {
    return this.ids;
  }

  step(tick: number): void {
    if (tick % EVERY) return;
    const [x0, z0] = [PROTESTERS[0]!.x, PROTESTERS[0]!.z];
    for (let i = 0; i < this.ids.length; i++) {
      if (this.hooks.alive(this.ids[i]!)) continue;
      if (!this.back[i]) {
        this.back[i] = tick + PROTEST_RETURN_TICKS;
        continue;
      }
      if (tick < this.back[i]!) continue;
      let near = false;
      for (const p of this.hooks.players()) if (Math.hypot(p.x - x0, p.z - z0) < CLEAR_OF_PLAYERS) near = true;
      if (near) continue;
      const spot = PROTESTERS[i]!;
      this.hooks.take(this.ids[i]!);
      this.ids[i] = this.hooks.post(spot.x, spot.z, spot.yaw, protestLook(i));
      this.back[i] = 0;
    }
  }
}
