import { beforeAll, describe, expect, it } from 'vitest';
import { CITY, initPhysics, TUNNEL_RAMPS, tunnelRoadAt, viaductPose } from '@game/shared';
import { Room } from './room';
import { HIGHWAY_CARS, TRAFFIC_COUNT } from './traffic';

beforeAll(() => initPhysics());

const run = (room: Room, ticks: number, each?: () => void) => {
  for (let i = 0; i < ticks; i++) {
    room.step();
    each?.();
  }
};

/** Where each bore's lane comes out: the mainland (to-mainland) and the airport's south shore (to-airport). */
const exitOf = (id: string) => {
  const r = TUNNEL_RAMPS.find((q) => q.viaduct.id === id)!;
  return viaductPose(r.viaduct, r.laneTo);
};

describe('traffic through the Mudshark Tunnel', () => {
  for (const [bore, label] of [['tunnel-to-mainland', 'the mainland'], ['tunnel-to-airport', 'the airport']] as const) {
    it(`brings cars out of the tunnel at ${label} for a player standing at its portal, on the road all the way`, () => {
      const room = new Room(CITY, { traffic: TRAFFIC_COUNT, seed: 7 });
      const p = room.addPlayer();
      const end = exitOf(bore);
      // Standing on the street 30 m past the portal's end, off the lane.
      const stand = () => room.sim.setPlayer(p.id, { x: end.x + end.dx * 30 - end.dz * 8, y: 0, z: end.z + end.dz * 30 + end.dx * 8, vx: 0, vz: 0, yaw: 0, vehicle: 0 });
      stand();
      const deep = new Set<number>();
      const out = new Set<number>();
      let worst = 0;
      run(room, 30 * 90, () => {
        stand();
        for (const id of room.traffic.drivers.keys()) {
          if (!room.traffic.isHighwayCar(id)) continue;
          const v = room.sim.vehicles.get(id)!;
          const road = tunnelRoadAt(v.x, v.z, v.y + 1);
          if (road !== undefined && road < -1) {
            deep.add(id);
            worst = Math.max(worst, Math.abs(v.y - road));
          }
          if (deep.has(id) && Math.hypot(v.x - end.x, v.z - end.z) < 12 && v.y > -0.5) out.add(id);
        }
      });
      expect(out.size).toBeGreaterThan(1);
      expect(worst).toBeLessThan(0.4);
      expect([...room.traffic.drivers.keys()].filter((id) => room.traffic.isHighwayCar(id)).length).toBeLessThanOrEqual(HIGHWAY_CARS);
      room.dispose();
    });
  }
});
