import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { ISLA_STAGE_SITE, STAGE_DECK, STAGE_DESK, STAGE_LAWN, STAGE_NAME, STAGE_SPEAKER, STAGE_STAIRS, STAGE_WALL, islaStageStatics, stageSteps, stageTowers } from './isla-stage';
import { inland, overlaps, roadBand } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { ISLA_BUSINESSES } from './isla-businesses';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_CASINOS } from './isla-casinos';
import { BOARDWALK_BOUNDS } from './isla-boardwalk';
import { ISLA_BEACH_SETS, LIFEGUARD_STANDS } from './isla-beach';
import { islaStatics } from './isla-city';
import { mapPois } from './map';

beforeAll(() => initPhysics());

const inside = (p: { x: number; z: number }, a: { west: number; east: number; north: number; south: number }) => p.x >= a.west && p.x <= a.east && p.z >= a.north && p.z <= a.south;

describe("Isla Larga's music stage", () => {
  it('stands in the north-east corner on dry ground, clear of streets, homes, shops, casinos, the boardwalk and the beach sets', () => {
    const s = ISLA_STAGE_SITE;
    for (const [x, z] of [[s.west, s.north], [s.east, s.north], [s.west, s.south], [s.east, s.south]] as const) expect(inland(x, z), `${x} ${z}`).toBeGreaterThan(3);
    for (const r of ISLA_ROADS) expect(overlaps(s, roadBand(r, 3)), `${r.axis} ${r.at}`).toBe(false);
    for (const b of [...ISLA_HOMES, ...ISLA_BUSINESSES, ...ISLA_CASINOS]) expect(overlaps(s, b), JSON.stringify(b)).toBe(false);
    expect(overlaps(s, BOARDWALK_BOUNDS)).toBe(false);
    for (const p of [...ISLA_BEACH_SETS, ...LIFEGUARD_STANDS]) expect(inside(p, s)).toBe(false);
    for (const a of [STAGE_DECK, STAGE_DESK, STAGE_LAWN]) expect(a.west >= s.west && a.east <= s.east && a.north >= s.north && a.south <= s.south).toBe(true);
    expect(mapPois(CITY).some((p) => p.name === STAGE_NAME)).toBe(true);
  });

  it('faces south over the lawn: speakers between the deck and the lawn, the desk out on the lawn with a clear view of the deck', () => {
    expect(STAGE_LAWN.north).toBeGreaterThan(STAGE_DECK.south + STAGE_SPEAKER.depth);
    expect(STAGE_LAWN.south - STAGE_LAWN.north).toBeGreaterThan(12);
    expect(STAGE_LAWN.east - STAGE_LAWN.west).toBeGreaterThan(15);
    expect(inside({ x: STAGE_DESK.east, z: STAGE_DESK.south }, STAGE_LAWN) && inside({ x: STAGE_DESK.west, z: STAGE_DESK.north }, STAGE_LAWN)).toBe(true);
    const physics = new PhysicsWorld(CITY);
    // From the desk, at eye height, straight at the middle of the deck: nothing until the deck's back wall.
    const x = (STAGE_DESK.west + STAGE_DESK.east) / 2;
    const hit = physics.raycast(x, 2.2, STAGE_DESK.north - 0.1, 0, 0, -1, 40);
    expect(hit?.t).toBeCloseTo(STAGE_DESK.north - 0.1 - (STAGE_DECK.north + STAGE_WALL.thick), 1);
  });

  it('makes the deck solid and climbable by steps no higher than a walker\'s autostep', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaStageStatics()));
    expect(STAGE_STAIRS.rise).toBeLessThanOrEqual(0.3);
    for (const side of [-1, 1] as const) {
      const steps = stageSteps(side);
      expect(steps.length).toBeGreaterThanOrEqual(3);
      let last = 0;
      for (const s of steps) {
        expect(s.top - last).toBeLessThanOrEqual(0.3);
        last = s.top;
        expect(s.x1 - s.x0).toBeGreaterThanOrEqual(0.3);
      }
      expect(STAGE_DECK.height - last).toBeLessThanOrEqual(0.3);
      // The top step meets the deck's edge.
      expect(side < 0 ? steps[steps.length - 1]!.x1 : steps[steps.length - 1]!.x0).toBeCloseTo(side < 0 ? STAGE_DECK.west : STAGE_DECK.east, 6);
      // Inside the site, clear of the towers.
      for (const s of steps) expect(s.x0 >= ISLA_STAGE_SITE.west && s.x1 <= ISLA_STAGE_SITE.east).toBe(true);
      for (const s of steps) for (const t of stageTowers()) expect(s.x1 <= t.x0 || s.x0 >= t.x1 || s.z1 <= t.z0 || s.z0 >= t.z1).toBe(true);
    }
    const physics = new PhysicsWorld(CITY);
    const down = physics.raycast((STAGE_DECK.west + STAGE_DECK.east) / 2, 5, (STAGE_DECK.north + STAGE_DECK.south) / 2, 0, -1, 0, 10);
    expect(5 - down!.t).toBeCloseTo(STAGE_DECK.height, 2);
  });
});
