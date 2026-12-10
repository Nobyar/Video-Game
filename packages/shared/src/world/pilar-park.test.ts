import { describe, expect, it } from 'vitest';
import { CITY } from './city';
import { SIDEWALK } from './mainland';
import { PILAR_BUILDINGS } from './pilar-buildings';
import { PILAR_COLONNADE_COLUMNS, inPilarPark, PILAR_PARK_BENCHES, PILAR_OBELISK, PILAR_PLAZA, PILAR_PARK_TREES, PILAR_PARK_WALKS, PILAR_PARK, pilarParkStatics, parkWalkDistance } from './pilar-park';
import { palmTrees } from './trees';
import { villaPalms } from './pilar-villas';

describe('Parque Pilar', () => {
  it('is a park of trees: palms and shade trees, well spaced, on the lawn and off the walks', () => {
    const shade = PILAR_PARK_TREES.filter((t) => t.kind === 'shade');
    expect(shade.length).toBeGreaterThan(30);
    expect(PILAR_PARK_TREES.length - shade.length).toBeGreaterThan(10);
    for (const t of PILAR_PARK_TREES) {
      expect(inPilarPark(t.x, t.z, 4), `${t.x},${t.z}`).toBe(true);
      for (const w of PILAR_PARK_WALKS) expect(parkWalkDistance(w, t.x, t.z), `${t.x},${t.z}`).toBeGreaterThan(w.width / 2 + 0.5);
    }
    for (const a of shade) for (const b of PILAR_PARK_TREES) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(5.9);
  });

  it('keeps its walks, plaza and monuments on the island, inside the park', () => {
    for (const w of PILAR_PARK_WALKS) for (const [x, z] of w.points) expect(inPilarPark(x, z, 2) || z > PILAR_PARK.south - 2, `${x},${z}`).toBe(true);
    expect(inPilarPark(PILAR_PLAZA.x, PILAR_PLAZA.z, PILAR_PLAZA.radius)).toBe(true);
    expect(inPilarPark(PILAR_OBELISK.x, PILAR_OBELISK.z, PILAR_OBELISK.steps[0]!.half + 1)).toBe(true);
    for (const c of PILAR_COLONNADE_COLUMNS) expect(inPilarPark(c.x, c.z, 3)).toBe(true);
  });

  it('keeps off the street and its sidewalk, and no building stands in it', () => {
    const street = CITY.roads.filter((r) => r.axis === 'ew' && r.at === -165)[0]!;
    for (const b of pilarParkStatics()) expect(b.z + Math.max(b.hx, b.hz), `${b.x},${b.z}`).toBeLessThan(street.at - street.width / 2 - SIDEWALK);
    for (const b of PILAR_BUILDINGS) {
      const hit = b.x + b.w / 2 > PILAR_PARK.west && b.x - b.w / 2 < PILAR_PARK.east && b.z + b.d / 2 > PILAR_PARK.north && b.z - b.d / 2 < PILAR_PARK.south;
      expect(hit, b.id).toBe(false);
    }
  });

  it('has benches round the plaza, the obelisk and in the colonnade, off the walks', () => {
    expect(PILAR_PARK_BENCHES.length).toBeGreaterThan(12);
    for (const b of PILAR_PARK_BENCHES) for (const w of PILAR_PARK_WALKS) expect(parkWalkDistance(w, b.x, b.z)).toBeGreaterThan(w.width / 2);
  });

  it("plants its palms with the street palms, after all the others but the canal villas' (so no earlier palm's prop id moves)", () => {
    const all = palmTrees(CITY);
    const palms = PILAR_PARK_TREES.filter((t) => t.kind === 'palm');
    const after = villaPalms().length;
    expect(all.slice(-palms.length - after, -after).map((p) => [p.x, p.z])).toEqual(palms.map((p) => [p.x, p.z]));
  });
});
