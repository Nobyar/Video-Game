import type { StaticBox } from '../casino/geometry';
import { islaBarStatics } from './isla-bars';
import { islaBeachStatics } from './isla-beach';
import { islaBoardwalkStatics } from './isla-boardwalk';
import { islaBusinessStatics } from './isla-businesses';
import { islaCourtyardStatics } from './isla-courtyard';
import { islaCasinoStatics } from './isla-casinos';
import { islaHomeStatics } from './isla-homes';
import { islaResortStatics } from './isla-resorts';
import { islaRestaurantStatics } from './isla-restaurants';
import { islaSportsStatics } from './isla-sports';
import { islaStageStatics } from './isla-stage';
import { islaYachtStatics } from './isla-yachts';

/**
 * Every solid that Isla Larga's city adds (docs/FORK-ROADMAP.md, line A), gathered in one place so physics adds them
 * with the island's ground: each district's module lists its own.
 */
export function islaStatics(): StaticBox[] {
  return [...islaHomeStatics(), ...islaBusinessStatics(), ...islaSportsStatics(), ...islaBeachStatics(), ...islaBoardwalkStatics(), ...islaCasinoStatics(), ...islaResortStatics(), ...islaRestaurantStatics(), ...islaCourtyardStatics(), ...islaStageStatics(), ...islaBarStatics(), ...islaYachtStatics()];
}
