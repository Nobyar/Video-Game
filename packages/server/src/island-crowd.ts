import { ISLAND_PARTY_CENTRE, ISLAND_PEOPLE, PRIVATE_ISLAND_NAME, type Simulation } from '@game/shared';
import { MarkedCrowd, type CrowdHooks } from './marked-crowd';

/** Players this close to the party are sent its people; the rest get the snapshot without them (m). */
export const ISLAND_SEND_RANGE = 120;

/**
 * Cayo Sereno's party (shared/world/private-island-people.ts): the dancers, the DJ, the bartender and the bar's patrons,
 * held at their marks (MarkedCrowd). None without the island in the layout.
 */
export class IslandCrowd extends MarkedCrowd {
  constructor(sim: Simulation, hooks: CrowdHooks) {
    super(sim.layout.lands.some((l) => l.name === PRIVATE_ISLAND_NAME) ? ISLAND_PEOPLE : [], hooks);
  }

  /** Whether a player at (x, z) is near enough to the party to be sent its people. */
  static sees(x: number, z: number): boolean {
    return Math.hypot(x - ISLAND_PARTY_CENTRE.x, z - ISLAND_PARTY_CENTRE.z) < ISLAND_SEND_RANGE;
  }
}
