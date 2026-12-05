import { beforeAll, describe, expect, it } from 'vitest';
import { BRIDGE_RISE, bridgesOf, CITY, initPhysics, ISLAND_PEOPLE, PhysicsWorld } from '@game/shared';
import { pedFloor } from './ped-height';

beforeAll(() => initPhysics());

describe('pedestrian heights on the client', () => {
  it('stand people on a raised bridge deck, not under it at street height', () => {
    const physics = new PhysicsWorld(CITY);
    const b = bridgesOf(CITY.lands)[0]!;
    // On the deck, clear of the ramps and the opening.
    const z = b.openNorth - 3;
    expect(pedFloor(physics, b.x, z)).toBeCloseTo(BRIDGE_RISE, 1);
    // And on the street off the bridge.
    expect(pedFloor(physics, 0, 0)).toBe(0);
    physics.dispose();
  });

  it('stands Cayo Sereno\'s party where the server holds them: the DJ on the stage, dancers on the floor', () => {
    const physics = new PhysicsWorld(CITY);
    for (const p of ISLAND_PEOPLE) expect(pedFloor(physics, p.x, p.z), p.role).toBeCloseTo(p.y, 1);
    physics.dispose();
  });
});
