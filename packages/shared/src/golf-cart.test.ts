import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics } from './physics';
import { Simulation } from './sim';
import { TICK_DT } from './constants';
import { Buttons } from './movement';
import type { InputCommand } from './input';
import { VehicleModel } from './boat';
import { carSpec, landShape } from './vehicle';
import { seatCount } from './seats';
import { armorFactor, hasLandModel, isArmor } from './armor';
import { GOLF_CART, GOLF_CART_SPEC, isGolfCart } from './golf-cart';
import { CITY_WITH_BASE } from './world/military';
import { CART_GARAGE, GOLF_CART_SPOTS, PRIVATE_ISLAND, cartGarageStatics } from './world/private-island';
import { insideLand } from './world/block';

beforeAll(() => initPhysics());

const cartIds = (): number[] => GOLF_CART_SPOTS.map((s) => CITY_WITH_BASE.vehicles.indexOf(s) + 1);

function garage() {
  const sim = new Simulation(CITY_WITH_BASE);
  sim.spawnVehicles();
  const id = cartIds()[0]!;
  const cart = sim.vehicles.get(id)!;
  // In front of the garage's open side, by the first cart's nose.
  sim.setPlayer(1, { x: cart.x - GOLF_CART.halfLength - 0.8, y: 0, z: cart.z, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
  let seq = 0;
  const run = (input: Omit<InputCommand, 'seq'>, ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      sim.applyInput(1, { seq: ++seq, ...input }, TICK_DT);
      sim.stepUnoccupied(TICK_DT);
    }
    return sim.players.get(1)!;
  };
  return { sim, cart, id, run };
}

describe('the golf cart', () => {
  it('is a small electric car on the car path, open, with a bench for two and no armour', () => {
    const v = { id: 50, model: VehicleModel.GolfCart };
    expect(isGolfCart(v)).toBe(true);
    expect(hasLandModel(v)).toBe(true);
    expect(isArmor(v)).toBe(false);
    expect(carSpec(v)).toBe(GOLF_CART_SPEC);
    expect(landShape(v)).toBe(GOLF_CART);
    expect(seatCount({ ...v, police: false })).toBe(2);
    expect(armorFactor(v, 'bullet')).toBe(1);
    // Governed to about 24 km/h.
    expect(GOLF_CART_SPEC.maxSpeed * 3.6).toBeGreaterThan(20);
    expect(GOLF_CART_SPEC.maxSpeed * 3.6).toBeLessThan(28);
  });

  it('parks two in the garage on the island, after every other vehicle so no id moves', () => {
    const ids = cartIds();
    expect(ids).toEqual([CITY_WITH_BASE.vehicles.length - 1, CITY_WITH_BASE.vehicles.length]);
    for (const s of GOLF_CART_SPOTS) {
      expect(insideLand(PRIVATE_ISLAND, s.x, s.z)).toBe(true);
      // Inside the garage, clear of its walls.
      expect(s.x - GOLF_CART.halfLength).toBeGreaterThan(CART_GARAGE.west);
      expect(s.x + GOLF_CART.halfLength).toBeLessThan(CART_GARAGE.east - CART_GARAGE.wall);
      expect(s.z - GOLF_CART.halfWidth).toBeGreaterThan(CART_GARAGE.north + CART_GARAGE.wall);
      expect(s.z + GOLF_CART.halfWidth).toBeLessThan(CART_GARAGE.south - CART_GARAGE.wall);
    }
    expect(Math.abs(GOLF_CART_SPOTS[0]!.z - GOLF_CART_SPOTS[1]!.z)).toBeGreaterThan(GOLF_CART.halfWidth * 2 + 0.8);
  });

  it('boards, drives out of the garage at its governed speed, and stops at the garage\'s walls', () => {
    const { sim, cart, id, run } = garage();
    expect(cart.model).toBe(VehicleModel.GolfCart);
    expect(run({ moveX: 0, moveZ: 0, yaw: 0, buttons: Buttons.Use }, 1).vehicle).toBe(id);
    // Nose west out of the open side, onto the grass (short of the beach house further west).
    run({ moveX: 0, moveZ: -1, yaw: 0, buttons: 0 }, 30 * 5);
    expect(cart.x).toBeLessThan(CART_GARAGE.west - 10);
    expect(cart.speed).toBeGreaterThan(GOLF_CART_SPEC.maxSpeed * 0.9);
    expect(cart.speed).toBeLessThan(GOLF_CART_SPEC.maxSpeed + 0.2);
    sim.dispose();
  });

  it('can\'t be driven through the garage\'s back wall', () => {
    const { sim, cart, run } = garage();
    run({ moveX: 0, moveZ: 0, yaw: 0, buttons: Buttons.Use }, 1);
    // Reverse into the back wall for a few seconds.
    run({ moveX: 0, moveZ: 1, yaw: 0, buttons: 0 }, 30 * 5);
    const back = cartGarageStatics()[0]!;
    expect(cart.x + GOLF_CART.halfLength).toBeLessThan(back.x - back.hx + 0.15);
    sim.dispose();
  });
});
