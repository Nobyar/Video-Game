import { islaSewerDryAt } from './isla-sewer';
import { tunnelDryAt } from './mudshark-tunnel';

/**
 * Whether (x, y, z) is in one of the world's dry volumes under the sea's level: the Mudshark Tunnel's bores
 * (mudshark-tunnel.ts) or Isla Larga's storm drain (isla-sewer.ts). The sea, swimming, sinking and the underwater
 * view leave them alone. (PhysicsWorld.dryAt asks only of those its layout has.)
 */
export const dryAt = (x: number, y: number, z: number): boolean => tunnelDryAt(x, y, z) || islaSewerDryAt(x, y, z);
