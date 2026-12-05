import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { CITY } from './city';
import { ISLA_CLUBHOUSE, ISLA_COURTS, ISLA_FLOODLIGHTS, ISLA_GOAL, ISLA_GOALS, ISLA_PITCH, ISLA_SPORTS_BOUNDS, ISLA_STAND, ISLA_TENNIS, PITCH_RUNOFF, TENNIS_GATE_X, ISLA_AIRPORT_ROAD_CLEAR, islaSportsStatics } from './isla-sports';
import { ISLA_SPORTS, inland, overlaps, roadBand, type Area } from './isla-districts';
import { ISLA_ROADS } from './isla-larga';
import { ISLA_HOMES } from './isla-homes';
import { ISLA_BUSINESSES } from './isla-businesses';
import { islaStatics } from './isla-city';
import { mapPois } from './map';

beforeAll(() => initPhysics());

const corners = (a: Area): [number, number][] => [[a.west, a.north], [a.east, a.north], [a.west, a.south], [a.east, a.south]];

describe("Isla Larga's sports park", () => {
  it('keeps the east avenue\'s run south to the airport drawbridge clear: nets, run-off, masts and buildings stay out of it', () => {
    const { west, east } = ISLA_AIRPORT_ROAD_CLEAR;
    const clear = (x0: number, x1: number): boolean => x1 <= west || x0 >= east;
    expect(clear(ISLA_PITCH.west, ISLA_PITCH.east + Math.max(PITCH_RUNOFF, ISLA_GOAL.depth))).toBe(true);
    for (const m of ISLA_FLOODLIGHTS) expect(clear(m.x - 0.5, m.x + 0.5)).toBe(true);
    for (const a of [ISLA_TENNIS, ISLA_CLUBHOUSE, ISLA_STAND, ...ISLA_COURTS]) expect(clear(a.west, a.east)).toBe(true);
    for (const b of islaSportsStatics()) expect(clear(b.x - b.hx, b.x + b.hx)).toBe(true);
  });


  it('lays out a park-size pitch (82 by 46), two courts, a tennis court and a clubhouse in the sports district, on dry ground and apart', () => {
    expect(ISLA_PITCH.east - ISLA_PITCH.west).toBeGreaterThanOrEqual(82);
    expect(ISLA_PITCH.south - ISLA_PITCH.north).toBeGreaterThanOrEqual(45);
    const parts: Area[] = [
      { west: ISLA_PITCH.west - PITCH_RUNOFF, east: ISLA_PITCH.east + PITCH_RUNOFF, north: ISLA_PITCH.north - PITCH_RUNOFF, south: ISLA_PITCH.south + PITCH_RUNOFF },
      // The two courts side by side share one green surround, 1.5 m round both.
      { west: ISLA_COURTS[0]!.west - 1.5, east: ISLA_COURTS[1]!.east + 1.5, north: ISLA_COURTS[0]!.north - 1.5, south: ISLA_COURTS[0]!.south + 1.5 },
      ISLA_STAND,
      ISLA_TENNIS,
      ISLA_CLUBHOUSE,
    ];
    for (const p of parts) {
      expect(p.west >= ISLA_SPORTS.west && p.east <= ISLA_SPORTS.east && p.north >= ISLA_SPORTS.north && p.south <= ISLA_SPORTS.south).toBe(true);
      expect(p.west >= ISLA_SPORTS_BOUNDS.west && p.east <= ISLA_SPORTS_BOUNDS.east && p.north >= ISLA_SPORTS_BOUNDS.north && p.south <= ISLA_SPORTS_BOUNDS.south).toBe(true);
      for (const [x, z] of corners(p)) expect(inland(x, z), `${x} ${z}`).toBeGreaterThan(9);
      for (const r of ISLA_ROADS) expect(overlaps(p, roadBand(r))).toBe(false);
      for (const o of parts) if (o !== p && !(o === parts[0] && p === ISLA_STAND) && !(p === parts[0] && o === ISLA_STAND)) expect(overlaps(p, o), JSON.stringify([p, o])).toBe(false);
      for (const b of [...ISLA_HOMES, ...ISLA_BUSINESSES]) expect(overlaps(p, b)).toBe(false);
    }
    // The stand looks over the touchline from just outside the run-off's edge.
    expect(ISLA_STAND.east).toBeLessThanOrEqual(ISLA_PITCH.west - 3);
    expect(ISLA_COURTS[1]!.west).toBeGreaterThan(ISLA_COURTS[0]!.east);
  });

  it('makes the goals, stand, masts, hoops, fence and clubhouse solid, and leaves the pitch and the gate open', () => {
    expect(islaStatics()).toEqual(expect.arrayContaining(islaSportsStatics()));
    const physics = new PhysicsWorld(CITY);
    const [cx, cz] = [(ISLA_PITCH.west + ISLA_PITCH.east) / 2, (ISLA_PITCH.north + ISLA_PITCH.south) / 2];
    // A ball's-eye ray across the pitch from the centre spot hits the near post's line only past the goal mouth: straight
    // into the goal it finds nothing until the net's frame is behind it (the goal line is open).
    const g = ISLA_GOALS[1]!;
    expect(physics.raycast(cx, 1, cz, 1, 0, 0, g.x - cx - 0.05)).toBeNull();
    // Just outside the post it hits the post.
    const post = physics.raycast(cx, 1, g.z + ISLA_GOAL.width / 2 + ISLA_GOAL.post / 2, 1, 0, 0, 60);
    expect(post?.t).toBeCloseTo(g.x - cx, 1);
    // A ray at the stand from the pitch stops at its seats; one at a mast stops at it.
    expect(physics.raycast(ISLA_PITCH.west, 0.2, 100, -1, 0, 0, 10)?.t).toBeCloseTo(ISLA_PITCH.west - ISLA_STAND.east, 1);
    const m = ISLA_FLOODLIGHTS[0]!;
    expect(physics.raycast(m.x, 5, m.z + 5, 0, 0, -1, 10)?.t).toBeCloseTo(4.7, 1);
    // The tennis fence stops a ray, but its gate lets one through.
    expect(physics.raycast(TENNIS_GATE_X - 3, 1, ISLA_TENNIS.north - 3, 0, 0, 1, 10)).not.toBeNull();
    expect(physics.raycast(TENNIS_GATE_X + 1, 1, ISLA_TENNIS.north - 3, 0, 0, 1, 10)).toBeNull();
  });

  it('is on the map', () => {
    expect(mapPois(CITY).some((p) => p.id === 'isla-sports')).toBe(true);
  });
});
