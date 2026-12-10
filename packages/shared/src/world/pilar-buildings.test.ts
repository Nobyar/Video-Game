import { describe, expect, it } from 'vitest';
import { insideLand, polygonDistance } from './block';
import { CAYO_PILAR, PILAR_FRONTAGE_NORTH, PILAR_FRONTAGE_SOUTH, PILAR_LOBE_STREETS, PILAR_STREET_WIDTH, UNDER_DECK } from './cayo-pilar';
import { CITY } from './city';
import { sides } from './kit-plan';
import { SIDEWALK } from './mainland';
import { PILAR_BUILDINGS, PILAR_INFILL, PILAR_RESERVED } from './pilar-buildings';
import { EPHUE_BANK_FOOTPRINT } from '../bank/sites';

/** The town's street lots and the infill behind and beyond them. */
const ALL = [...PILAR_BUILDINGS, ...PILAR_INFILL];
const rect = (b: { x: number; z: number; w: number; d: number }) => ({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2 });

describe("Cayo Pilar's buildings", () => {
  it('make a town of every size: houses, shops, cafés, garages, apartments and towers', () => {
    expect(PILAR_BUILDINGS.length).toBeGreaterThan(150);
    const kinds = new Set(PILAR_BUILDINGS.map((b) => b.kind));
    for (const k of ['house', 'storefront', 'cafe', 'garage', 'apartments', 'tower'] as const) expect(kinds, k).toContain(k);
    const heights = PILAR_BUILDINGS.map((b) => b.h);
    expect(Math.min(...heights)).toBeLessThan(7);
    expect(Math.max(...heights)).toBeGreaterThan(30);
  });

  it('fill the corners the streets left: flats, offices, bayfront cafés, shops and garages, each fronting the way its zone says', () => {
    expect(PILAR_INFILL.length).toBeGreaterThan(50);
    const kinds = new Set(PILAR_INFILL.map((b) => b.kind));
    for (const k of ['apartments', 'cafe', 'storefront', 'garage'] as const) expect(kinds, k).toContain(k);
    for (const b of PILAR_INFILL) expect(b.front, b.id).toBeDefined();
    // The bayfront cafés on the north shore look out over the bay.
    expect(PILAR_INFILL.filter((b) => b.kind === 'cafe' && b.z < -185).every((b) => b.front === 'n')).toBe(true);
    expect(PILAR_INFILL.filter((b) => b.kind === 'cafe' && b.z < -185).length).toBeGreaterThan(8);
  });

  it('are in the game, after every other building (the infill after the street lots), with ids of their own', () => {
    const at = CITY.buildings.findIndex((b) => b.id === PILAR_BUILDINGS[0]!.id);
    expect(CITY.buildings.slice(at)).toEqual(ALL);
    expect(new Set(CITY.buildings.map((b) => b.id)).size).toBe(CITY.buildings.length);
  });

  it("stand on the island's grass, clear of the shore", () => {
    for (const b of ALL) {
      const r = rect(b);
      for (const [x, z] of [[r.x0, r.z0], [r.x1, r.z0], [r.x0, r.z1], [r.x1, r.z1]] as const) {
        expect(insideLand(CAYO_PILAR, x, z), b.id).toBe(true);
        expect(polygonDistance(CAYO_PILAR.outline!, x, z), b.id).toBeLessThan(-5);
      }
    }
  });

  it('keep off every street and sidewalk, and off each other', () => {
    for (const b of ALL) {
      const r = rect(b);
      for (const road of CITY.roads) {
        const h = road.width / 2 + SIDEWALK;
        const c = road.axis === 'ew' ? { x0: road.from, x1: road.to, z0: road.at - h, z1: road.at + h } : { x0: road.at - h, x1: road.at + h, z0: road.from, z1: road.to };
        const hit = r.x0 < c.x1 && r.x1 > c.x0 && r.z0 < c.z1 && r.z1 > c.z0;
        expect(hit, `${b.id} on the road at ${road.at}`).toBe(false);
      }
    }
    for (let i = 0; i < ALL.length; i++) {
      const a = rect(ALL[i]!);
      for (let j = i + 1; j < ALL.length; j++) {
        const b = rect(ALL[j]!);
        expect(a.x0 < b.x1 + 1.5 && a.x1 > b.x0 - 1.5 && a.z0 < b.z1 + 1.5 && a.z1 > b.z0 - 1.5, `${ALL[i]!.id} and ${ALL[j]!.id}`).toBe(false);
      }
    }
  });

  it('leave the highway, its ramps and the camps their strip, and the bank its lot', () => {
    for (const b of ALL) {
      const r = rect(b);
      // Out past the frontage streets' far sidewalks (beyond the end streets, where the frontage streets don't run, a
      // house may come that close to the deck).
      const sidewalk = PILAR_STREET_WIDTH / 2 + SIDEWALK;
      expect(r.z1 <= PILAR_FRONTAGE_NORTH + sidewalk || r.z0 >= PILAR_FRONTAGE_SOUTH - sidewalk, b.id).toBe(true);
      expect(r.z1 < UNDER_DECK.north || r.z0 > UNDER_DECK.south, b.id).toBe(true);
      for (const v of PILAR_RESERVED) expect(r.x0 < v.east && r.x1 > v.west && r.z0 < v.south && r.z1 > v.north, b.id).toBe(false);
    }
  });

  it("keep the lot that Ephue Bank stands on: the bank's footprint is inside it", () => {
    const r = rect(EPHUE_BANK_FOOTPRINT);
    expect(PILAR_RESERVED.some((v) => r.x0 >= v.west && r.x1 <= v.east && r.z0 >= v.north && r.z1 <= v.south)).toBe(true);
  });

  it('keep low under the airliners’ approach over the south-east lobe', () => {
    for (const b of ALL) if (b.x - b.w / 2 > 820 && b.z + b.d / 2 > PILAR_LOBE_STREETS[0]! - 30) expect(b.h, b.id).toBeLessThanOrEqual(8);
  });

  it('each face a street (the street lots), so the kit gives them a front door and shopfronts', () => {
    for (const b of PILAR_BUILDINGS) expect(sides(b, CITY).some((s) => s.street), b.id).toBe(true);
  });
});
