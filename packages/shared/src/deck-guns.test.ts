import { describe, expect, it } from 'vitest';
import { boatSpec, createBoat, GUNBOAT, VehicleModel } from './boat';
import { deckGun, deckGunAim, deckGunPivot, deckGunRay, deckGuns, GUNBOAT_GUN, GUNBOAT_GUNNER } from './deck-guns';
import { gunnerSeat, preferredSeat, seatCount, seatName, seatPoint } from './seats';
import { openWater } from './marine';
import { CITY_WITH_BASE } from './world/military';
import { GUNBOAT_BERTHS } from './world/naval-port';

const boat = createBoat(99, 100, -200, 0.7, VehicleModel.Gunboat);

describe('the gunboat and its deck gun', () => {
  it('is a boat with a helm, a gunner at the bow and two crew places', () => {
    expect(boatSpec(boat)).toBe(GUNBOAT);
    expect(seatCount(boat)).toBe(4);
    expect(seatName(boat, 0)).toBe('Helm');
    expect(seatName(boat, GUNBOAT_GUNNER)).toBe('Gunner');
    expect(deckGun(boat, GUNBOAT_GUNNER)).toBe(GUNBOAT_GUN);
    for (const s of [0, 2, 3]) expect(deckGun(boat, s)).toBeNull();
    expect(deckGuns(boat).map((g) => g.seat)).toEqual([GUNBOAT_GUNNER]);
    expect(gunnerSeat(boat, GUNBOAT_GUNNER) && preferredSeat(boat, GUNBOAT_GUNNER)).toBe(true);
    // The gunner stands just behind the pintle, inside the hull.
    const [x, , z] = seatPoint(boat, GUNBOAT_GUNNER).at;
    expect(Math.abs(x)).toBeLessThan(GUNBOAT.halfWidth);
    expect(-z).toBeLessThan(GUNBOAT_GUN.pivot.forward);
    expect(GUNBOAT_GUN.pivot.forward - -z).toBeLessThan(1.2);
    expect(GUNBOAT_GUN.pivot.forward + GUNBOAT_GUN.barrel).toBeLessThan(GUNBOAT.halfLength + 0.5);
  });

  it('turns to the aim inside its arc and stops at the edges', () => {
    expect(deckGunAim(boat, GUNBOAT_GUN, boat.yaw + 0.5, 0.2)).toEqual({ yaw: expect.closeTo(0.5, 9), pitch: 0.2 });
    // Straight astern is past its arc: it stops at the edge on the side nearer the aim.
    expect(Math.abs(deckGunAim(boat, GUNBOAT_GUN, boat.yaw + Math.PI - 0.1, 0).yaw)).toBeCloseTo(GUNBOAT_GUN.arc, 9);
    expect(deckGunAim(boat, GUNBOAT_GUN, boat.yaw, -1).pitch).toBe(GUNBOAT_GUN.low);
    expect(deckGunAim(boat, GUNBOAT_GUN, boat.yaw, 1.2).pitch).toBe(GUNBOAT_GUN.high);
  });

  it('fires from the muzzle along the aim', () => {
    const r = deckGunRay(boat, GUNBOAT_GUN, boat.yaw + 0.3, 0.1);
    const p = deckGunPivot(boat, GUNBOAT_GUN);
    expect(Math.hypot(r.ox - p.x, r.oy - p.y, r.oz - p.z)).toBeCloseTo(GUNBOAT_GUN.barrel, 6);
    expect(r.dx).toBeCloseTo(-Math.sin(boat.yaw + 0.3) * Math.cos(0.1), 9);
    expect(r.dz).toBeCloseTo(-Math.cos(boat.yaw + 0.3) * Math.cos(0.1), 9);
    expect(r.dy).toBeCloseTo(Math.sin(0.1), 9);
    // The pintle is ahead of amidships along her heading.
    expect((p.x - boat.x) * -Math.sin(boat.yaw) + (p.z - boat.z) * -Math.cos(boat.yaw)).toBeCloseTo(GUNBOAT_GUN.pivot.forward, 6);
  });

  it('lies moored at the naval port in open water, clear of each other', () => {
    expect(GUNBOAT_BERTHS.length).toBe(3);
    for (const b of GUNBOAT_BERTHS) {
      expect(b.model).toBe(VehicleModel.Gunboat);
      expect(openWater(CITY_WITH_BASE.lands, b.x + GUNBOAT.halfWidth + 1, b.z, 1, 0.5)).toBe(true);
      expect(CITY_WITH_BASE.boats).toContainEqual(b);
    }
    for (let i = 1; i < GUNBOAT_BERTHS.length; i++) expect(Math.abs(GUNBOAT_BERTHS[i]!.z - GUNBOAT_BERTHS[i - 1]!.z)).toBeGreaterThan(GUNBOAT.halfLength * 2 + 4);
  });
});
