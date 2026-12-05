import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY, CITY_WITH_BASE } from '../index';
import { BAY_BOUNDS, WATER_LEVEL, seabedY } from '../water';
import { openWater } from '../marine';
import { CROSSING_Z } from './isla-larga';
import { CHANNEL } from './isla-highway';
import { mapPois } from './map';
import {
  BATTLESHIP_BERTH,
  SHIPPING_CONTAINER,
  CONTAINER_STACKS,
  GUNBOAT_BERTH,
  hasNavalPort,
  NAVAL_PORT,
  navalPortStatics,
  PORT_BLOCKS,
  PORT_CRANES,
  PORT_HELIPAD,
} from './naval-port';

beforeAll(() => initPhysics());

const layout = CITY_WITH_BASE;
const P = NAVAL_PORT;

describe('the naval port island', () => {
  it('is in every room, out in the crossing on its own, inside the sea walls', () => {
    expect(hasNavalPort(CITY.lands)).toBe(true);
    expect(hasNavalPort(layout.lands)).toBe(true);
    // Well north of the highway and well west of the cruise channel under the high bridge.
    expect(P.south).toBeLessThan(CROSSING_Z - 250);
    expect(P.east).toBeLessThan(CHANNEL.west - 500);
    // Inside the sea, with room to sail round it.
    expect(P.north).toBeGreaterThan(BAY_BOUNDS.north + 250);
    // Far from every other land (and the Mudshark Tunnel's island at x 30..200, z 40..245).
    for (const l of layout.lands.filter((k) => k !== P)) {
      const apart = Math.max(l.west - P.east, P.west - l.east, l.north - P.south, P.north - l.south);
      expect(apart, l.name).toBeGreaterThan(400);
    }
  });

  it('stands in deep water with an open berth for the battleship and the patrol boats', () => {
    const B = BATTLESHIP_BERTH;
    expect(B.z - B.beam / 2 - P.south).toBeCloseTo(B.gap, 6);
    expect(B.x - B.length / 2).toBeGreaterThan(P.west);
    expect(B.x + B.length / 2).toBeLessThan(P.east);
    // Deep enough under the whole hull for a battleship's draft, and open water all round it.
    for (let x = B.x - B.length / 2; x <= B.x + B.length / 2; x += 10) {
      for (const z of [B.z - B.beam / 2, B.z, B.z + B.beam / 2]) expect(WATER_LEVEL - seabedY(layout.lands, x, z), `${x},${z}`).toBeGreaterThan(12);
    }
    expect(openWater(layout.lands, B.x, B.z + B.beam / 2 + 20, 3)).toBe(true);
    for (let z = GUNBOAT_BERTH.north; z <= GUNBOAT_BERTH.south; z += 10) expect(openWater(layout.lands, GUNBOAT_BERTH.x + GUNBOAT_BERTH.off + 3, z, 2)).toBe(true);
  });

  it('keeps every building, crane, container and the helipad on the island, clear of each other', () => {
    const statics = navalPortStatics();
    expect(statics.length).toBe(PORT_BLOCKS.length + PORT_CRANES.xs.length * 6 + CONTAINER_STACKS.length);
    for (const b of statics) {
      expect(b.x - b.hx).toBeGreaterThanOrEqual(P.west);
      expect(b.x + b.hx).toBeLessThanOrEqual(P.east);
      expect(b.z - b.hz).toBeGreaterThanOrEqual(P.north);
      expect(b.z + b.hz).toBeLessThanOrEqual(P.south);
    }
    // Buildings and stacks never overlap (the stacks in a block only touch).
    const ground = [...PORT_BLOCKS.map((b) => [b.west, b.east, b.north, b.south]), ...CONTAINER_STACKS.map((s) => [s.x - SHIPPING_CONTAINER.length / 2 + 0.01, s.x + SHIPPING_CONTAINER.length / 2 - 0.01, s.z - SHIPPING_CONTAINER.width / 2 + 0.01, s.z + SHIPPING_CONTAINER.width / 2 - 0.01])];
    for (let i = 0; i < ground.length; i++) {
      for (let j = i + 1; j < ground.length; j++) {
        const [a, b] = [ground[i]!, ground[j]!];
        expect(a[1]! <= b[0]! || b[1]! <= a[0]! || a[3]! <= b[2]! || b[3]! <= a[2]!, `${i} ${j}`).toBe(true);
      }
    }
    // The helipad is clear of the cranes and the yard.
    const H = PORT_HELIPAD;
    for (const b of statics) {
      const dx = Math.max(b.x - b.hx - H.x, 0, H.x - b.x - b.hx);
      const dz = Math.max(b.z - b.hz - H.z, 0, H.z - b.z - b.hz);
      expect(Math.hypot(dx, dz)).toBeGreaterThan(H.r + 2);
    }
    expect(CONTAINER_STACKS.length).toBeGreaterThan(40);
    expect(new Set(CONTAINER_STACKS.map((s) => s.tiers))).toEqual(new Set([1, 2, 3]));
  });

  it('is solid: a walker stops at a warehouse wall and walks under a crane between its legs', () => {
    const physics = new PhysicsWorld(layout);
    const walk = (id: number, x: number, z: number, dx: number, dz: number): { x: number; z: number } => {
      physics.addCharacter(id, x, 1, z);
      let at = { x, y: 1, z };
      for (let i = 0; i < 80; i++) at = physics.moveCharacter(id, dx / 80, dz / 80);
      physics.removeCharacter(id);
      return at;
    };
    const w = PORT_BLOCKS[0]!;
    // North from the open quay into the first warehouse's south wall.
    expect(walk(1, (w.west + w.east) / 2, w.south + 4, 0, -10).z).toBeGreaterThan(w.south);
    // East along the quay, through the first crane's portal between its legs.
    const x = PORT_CRANES.xs[0]!;
    const z = (PORT_CRANES.land + PORT_CRANES.water) / 2;
    expect(walk(2, x - 12, z, 24, 0).x).toBeGreaterThan(x + 10);
    // A container stack's top is ground to stand on.
    const s = CONTAINER_STACKS.find((k) => k.tiers === 3)!;
    physics.addCharacter(3, s.x, 20, s.z);
    expect(20 - physics.groundBelow(3, 30)!).toBeCloseTo(3 * SHIPPING_CONTAINER.height, 0);
    physics.removeCharacter(3);
  });

  it('is on the map', () => {
    const poi = mapPois(layout).find((p) => p.id === 'naval-port')!;
    expect(poi.name).toContain('Naval Port');
    expect(poi.x).toBeGreaterThan(P.west);
    expect(poi.x).toBeLessThan(P.east);
    expect(poi.z).toBeGreaterThan(P.north);
    expect(poi.z).toBeLessThan(P.south);
  });
});
