import { beforeAll, describe, expect, it } from 'vitest';
import { initPhysics, PhysicsWorld } from '../physics';
import { palmTrees } from './trees';
import { canalGround, insideLand, polygonDistance, type Bounds } from './block';
import { CAYO_PILAR, PILAR_CANALS } from './cayo-pilar';
import { CITY } from './city';
import { SIDEWALK } from './mainland';
import { footbridgeBounds, PILAR_CANAL_DISTRICT, PILAR_FOOTBRIDGES } from './pilar-canals';
import { PILAR_VILLA, PILAR_VILLAS, pilarVillaHeight, pilarVillaStatics, VILLA_LANDING_CLEAR, villaPalms } from './pilar-villas';

const corners = (r: Bounds): [number, number][] => [[r.west, r.north], [r.east, r.north], [r.west, r.south], [r.east, r.south], [(r.west + r.east) / 2, (r.north + r.south) / 2]];
const overlaps = (a: Bounds, b: Bounds, gap = 0): boolean => a.west < b.east + gap && b.west < a.east + gap && a.north < b.south + gap && b.north < a.south + gap;
/** Every cell of a box on a 0.5 m grid (the canals' edges are 6 m apart at their narrowest). */
function samples(r: Bounds): [number, number][] {
  const out: [number, number][] = [];
  for (let x = r.west; x <= r.east; x += 0.5) for (let z = r.north; z <= r.south; z += 0.5) out.push([x, z]);
  return out;
}

beforeAll(async () => {
  await initPhysics();
});

describe("Cayo Pilar's canal villas", () => {
  it('are eleven two-storey villas under the airliners, every floor and pool on dry ground in the canal quarter', () => {
    expect(PILAR_VILLAS.length).toBe(11);
    expect(pilarVillaHeight()).toBeLessThanOrEqual(PILAR_VILLA.maxHeight);
    expect(new Set(PILAR_VILLAS.map((v) => v.id)).size).toBe(PILAR_VILLAS.length);
    for (const v of PILAR_VILLAS) {
      for (const r of [v.ground, v.upper, ...(v.pool ? [v.pool] : [])]) {
        expect(r.east - r.west).toBeGreaterThan(3);
        expect(r.south - r.north).toBeGreaterThan(2.5);
      }
      expect(v.ground.east - v.ground.west).toBeGreaterThan(9);
      for (const r of [v.ground, ...(v.pool ? [v.pool] : [])]) {
        for (const [x, z] of corners(r)) {
          expect(x).toBeGreaterThan(PILAR_CANAL_DISTRICT.west);
          expect(x).toBeLessThan(PILAR_CANAL_DISTRICT.east);
          expect(z).toBeGreaterThan(PILAR_CANAL_DISTRICT.north);
          expect(z).toBeLessThan(PILAR_CANAL_DISTRICT.south);
          expect(insideLand(CAYO_PILAR, x, z)).toBe(true);
          // Well inside the coast (off the beach), by 6 m.
          expect(polygonDistance(CAYO_PILAR.outline!, x, z), `villa ${v.id}`).toBeLessThan(-6);
        }
        // Nothing stands in a canal.
        for (const [x, z] of samples(r)) expect(canalGround(PILAR_CANALS, x, z), `villa ${v.id} at ${x},${z}`).toBeUndefined();
      }
      // The upper floor rests on the ground floor (it overhangs by no more than 1.5 m anywhere).
      expect(v.upper.west).toBeGreaterThan(v.ground.west - 1.51);
      expect(v.upper.east).toBeLessThan(v.ground.east + 1.51);
      expect(v.upper.north).toBeGreaterThan(v.ground.north - 1.51);
      expect(v.upper.south).toBeLessThan(v.ground.south + 1.51);
      // The pool is in the garden and off the house.
      if (v.pool) expect(overlaps(v.pool, v.ground)).toBe(false);
    }
  });

  it("keep apart, off the street's sidewalk, and clear of every footbridge's landing", () => {
    const solids = PILAR_VILLAS.flatMap((v) => [v.ground, v.upper, ...(v.pool ? [v.pool] : [])].map((r) => ({ id: v.id, r })));
    for (const a of solids) for (const b of solids) if (a.id < b.id) expect(overlaps(a.r, b.r, 2), `villas ${a.id} and ${b.id}`).toBe(false);
    for (const { id, r } of solids) {
      for (const f of PILAR_FOOTBRIDGES) {
        const fb = footbridgeBounds(f);
        expect(overlaps(r, fb, VILLA_LANDING_CLEAR - 0.01), `villa ${id} by the footbridge at ${f.x},${f.z}`).toBe(false);
      }
      for (const road of CITY.roads) {
        const h = road.width / 2 + SIDEWALK;
        const c: Bounds = road.axis === 'ew' ? { west: road.from, east: road.to, north: road.at - h, south: road.at + h } : { west: road.at - h, east: road.at + h, north: road.from, south: road.to };
        expect(overlaps(r, c), `villa ${id} on a road`).toBe(false);
      }
    }
  });

  it('are solid: their floors and the pools stop a walker, and the cantilevers leave the terrace open under them', () => {
    const statics = pilarVillaStatics();
    expect(statics.length).toBe(PILAR_VILLAS.length * 2 + PILAR_VILLAS.filter((v) => v.pool).length);
    const world = new PhysicsWorld(CITY);
    for (const v of PILAR_VILLAS) {
      // A ball dropped on the upper floor lands on its roof, and one dropped on the ground floor's open end on its slab.
      const [ux, uz] = [(v.upper.west + v.upper.east) / 2, (v.upper.north + v.upper.south) / 2];
      expect(20 - world.sphereCast(ux, 20, uz, 0, -1, 0, 30, 0.1) - 0.1, `villa ${v.id}'s roof`).toBeCloseTo(pilarVillaHeight(), 1);
      if (v.pool) {
        const [px, pz] = [(v.pool.west + v.pool.east) / 2, (v.pool.north + v.pool.south) / 2];
        expect(20 - world.sphereCast(px, 20, pz, 0, -1, 0, 30, 0.1) - 0.1, `villa ${v.id}'s pool`).toBeCloseTo(PILAR_VILLA.poolWall, 1);
      }
    }
    world.dispose();
    // The upper floor's box starts at its own slab, not the ground: walking out under the overhang is free.
    const uppers = statics.filter((q) => Math.abs(q.y - q.hy - PILAR_VILLA.ground) < 1e-6);
    expect(uppers.length).toBe(PILAR_VILLAS.length);
  });

  it('plant their palms on the lots, out of the water and off the houses, appended after every other palm', () => {
    const palms = villaPalms();
    expect(palms.length).toBeGreaterThan(20);
    for (const p of palms) {
      expect(canalGround(PILAR_CANALS, p.x, p.z), `palm at ${p.x},${p.z}`).toBeUndefined();
      expect(insideLand(CAYO_PILAR, p.x, p.z), `palm at ${p.x},${p.z}`).toBe(true);
      for (const v of PILAR_VILLAS) for (const r of [v.ground, v.upper, ...(v.pool ? [v.pool] : [])]) expect(overlaps(r, { west: p.x, east: p.x, north: p.z, south: p.z }, 0.6), `palm at ${p.x},${p.z} by villa ${v.id}`).toBe(false);
      for (const f of PILAR_FOOTBRIDGES) expect(overlaps(footbridgeBounds(f), { west: p.x, east: p.x, north: p.z, south: p.z }, 1), `palm at ${p.x},${p.z} by a footbridge`).toBe(false);
    }
    const all = palmTrees(CITY);
    expect(all.slice(-palms.length).map((p) => [p.x, p.z])).toEqual(palms.map((p) => [p.x, p.z]));
  });
});
