import { beforeAll, describe, expect, it } from 'vitest';
import { BOAT_ID_BASE, Buttons, CITY_WITH_BASE, deckGun, deckGunRay, GUNBOAT_BERTHS, GUNBOAT_GUNNER, HEAVY_MG, initPhysics, isBoat, MAX_HEALTH, NAVAL_PORT, VEHICLE_HEALTH, VehicleModel, type InputCommand } from '@game/shared';
import { Room } from './room';

beforeAll(async () => {
  await initPhysics();
});

/** A room with two players on the east quay beside the first gunboat. */
function scene() {
  const room = new Room(CITY_WITH_BASE);
  const ids = [room.addPlayer().id, room.addPlayer().id, room.addPlayer().id];
  const index = (CITY_WITH_BASE.boats ?? []).findIndex((b) => b.model === VehicleModel.Gunboat);
  const v = room.sim.vehicles.get(BOAT_ID_BASE + index)!;
  room.step();
  const seqs = new Map<number, number>();
  const send = (id: number, input: Partial<Omit<InputCommand, 'seq'>>, ticks = 1) => {
    for (let i = 0; i < ticks; i++) {
      const seq = (seqs.get(id) ?? 0) + 1;
      seqs.set(id, seq);
      room.receiveInputs(id, [{ moveX: 0, moveZ: 0, yaw: v.yaw, buttons: 0, ...input, seq, view: room.tick }]);
      room.step();
    }
  };
  /** Stands player `id` on the quay beside her and presses E. */
  const board = (id: number) => {
    room.sim.setPlayer(id, { x: NAVAL_PORT.east - 0.3, y: 0, z: v.z, vx: 0, vz: 0, yaw: 0, vehicle: 0, health: MAX_HEALTH });
    send(id, { buttons: Buttons.Use });
  };
  const [helm, gunner, crew] = ids as [number, number, number];
  return { room, v, send, board, helm, gunner, crew };
}

describe('the patrol gunboat', () => {
  it('lies at the naval port with a helm, a gunner at the bow and crew aft', () => {
    const { room, v, board, helm, gunner, crew } = scene();
    expect(isBoat(v)).toBe(true);
    expect(GUNBOAT_BERTHS.every((b) => b.model === VehicleModel.Gunboat)).toBe(true);
    board(helm);
    expect(v.driver).toBe(helm);
    // The next aboard takes the gun before the crew places, the third a crew place.
    board(gunner);
    expect(room.state(gunner)).toMatchObject({ vehicle: v.id, seat: GUNBOAT_GUNNER });
    board(crew);
    expect(room.state(crew)!.seat).toBeGreaterThan(GUNBOAT_GUNNER);
  });

  it("the gunner's .50 cal fires toward their aim while the helmsman drives, and wrecks a car", () => {
    const { room, v, send, board, helm, gunner } = scene();
    board(helm);
    board(gunner);
    const gun = deckGun(v, GUNBOAT_GUNNER)!;
    // A car parked on the quay ahead and to port of the bow, between the container yard and the wall.
    const car = room.sim.parkVehicle({ x: NAVAL_PORT.east - 12, z: v.z - 35, yaw: 0 });
    const target = room.sim.vehicles.get(car)!;
    const r0 = deckGunRay(v, gun, v.yaw, 0);
    const yaw = Math.atan2(-(target.x - r0.ox), -(target.z - r0.oz));
    const pitch = Math.atan2(1 - r0.oy, Math.hypot(target.x - r0.ox, target.z - r0.oz));
    room.combat.takeShots();
    send(gunner, { yaw, pitch, buttons: Buttons.Fire }, 60);
    const shots = room.combat.takeShots().filter((s) => s.shooter === gunner);
    // One round every three ticks, from the bow.
    expect(shots.length).toBeGreaterThanOrEqual(18);
    expect(shots.length).toBeLessThanOrEqual(21);
    for (const s of shots) expect(Math.hypot(s.from[0] - r0.ox, s.from[2] - r0.oz)).toBeLessThan(1);
    expect(target.health ?? VEHICLE_HEALTH).toBeLessThan(VEHICLE_HEALTH * 0.7);
    expect(HEAVY_MG.damage).toBeGreaterThan(20);
    // The helmsman's own trigger fires nothing from the gun, and the boat itself is unhurt.
    expect(room.combat.takeShots().filter((s) => s.shooter === helm)).toEqual([]);
    expect(v.health ?? VEHICLE_HEALTH).toBe(VEHICLE_HEALTH);
    // The gunner's yaw is their aim, so others see the gun swing.
    const seen = room.snapshotPlayers().find((p) => p.id === gunner)!.yaw;
    expect(Math.abs(Math.atan2(Math.sin(seen - yaw), Math.cos(seen - yaw)))).toBeLessThan(0.01);
  });

  it('fires on the move: the gunner shoots from the bow while the helmsman takes her out', () => {
    const { room, v, board, helm, gunner } = scene();
    board(helm);
    board(gunner);
    const gun = deckGun(v, GUNBOAT_GUNNER)!;
    const start = { x: v.x, z: v.z };
    room.combat.takeShots();
    let seq = 100;
    let far = 0;
    for (let i = 0; i < 90; i++) {
      // Ahead (north, out past the island's end) at the helm; the gunner aims off the starboard bow.
      room.receiveInputs(helm, [{ moveX: 0, moveZ: -1, yaw: v.yaw, buttons: 0, seq: ++seq, view: room.tick }]);
      room.receiveInputs(gunner, [{ moveX: 0, moveZ: 0, yaw: v.yaw - 0.8, pitch: 0.05, buttons: Buttons.Fire, seq: ++seq, view: room.tick }]);
      room.step();
      for (const s of room.combat.takeShots().filter((k) => k.shooter === gunner)) {
        const r = deckGunRay(v, gun, v.yaw - 0.8, 0.05);
        far = Math.max(far, Math.hypot(s.from[0] - r.ox, s.from[2] - r.oz));
      }
    }
    expect(Math.hypot(v.x - start.x, v.z - start.z)).toBeGreaterThan(5);
    // Every round left from the gun where it was that tick (within a tick's travel).
    expect(far).toBeLessThan(1.5);
    expect(room.state(gunner)).toMatchObject({ vehicle: v.id, seat: GUNBOAT_GUNNER });
  });

  it('a crewman aft has no deck gun to fire', () => {
    const { room, v, send, board, helm, gunner, crew } = scene();
    board(helm);
    board(gunner);
    board(crew);
    expect(deckGun(v, room.state(crew)!.seat)).toBeNull();
    room.combat.takeShots();
    send(crew, { yaw: v.yaw, buttons: Buttons.Fire }, 10);
    const shots = room.combat.takeShots().filter((s) => s.shooter === crew);
    // (They may fire their own sidearm over the side, as any passenger can; never the .50 cal.)
    for (const s of shots) expect(Math.hypot(s.from[0] - deckGunRay(v, deckGun(v, GUNBOAT_GUNNER)!, v.yaw, 0).ox, s.from[2] - deckGunRay(v, deckGun(v, GUNBOAT_GUNNER)!, v.yaw, 0).oz)).toBeGreaterThan(2);
  });
});
