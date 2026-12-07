import { describe, expect, it } from 'vitest';
import { CAYO_PILAR_ROADS, CAYO_PILAR_LANDS } from './cayo-pilar';
import { CITY } from './city';
import { PILAR_RAMP_ROADS } from './pilar-ramps';
import { palmPoses } from './trees';
import { CAR_PARK } from './airport-car-park';
import { CITY_WITH_BASE } from './military';

describe('curb palms', () => {
  it("are the same along the city's streets with Cayo Pilar's streets laid out or not", () => {
    // Pilar's streets once counted as crossings on any mainland road on the same line, however far off, and took the
    // palm by Hotel Maravela's door (which the hotel e2e walk had always gone round).
    const pilar = new Set([...CAYO_PILAR_ROADS, ...PILAR_RAMP_ROADS]);
    const without = palmPoses({ ...CITY, roads: CITY.roads.filter((r) => !pilar.has(r)), lands: CITY.lands.filter((l) => !CAYO_PILAR_LANDS.includes(l)) });
    const withPilar = palmPoses(CITY);
    const key = (p: { x: number; z: number; yaw: number; scale: number }) => `${p.x.toFixed(2)},${p.z.toFixed(2)},${p.yaw.toFixed(4)},${p.scale.toFixed(4)}`;
    const all = new Set(withPilar.map(key));
    const missing = without.filter((p) => !all.has(key(p)));
    expect(missing).toEqual([]);
    expect(withPilar.some((p) => Math.abs(p.x + 6.6) < 0.01 && Math.abs(p.z + 29) < 0.01)).toBe(true);
  });

  it("leave the airport car park's way out onto the spur road clear for its buses", () => {
    // Cayo Pilar's spur road starts 4 m further north, which spaced a palm onto the sidewalk the buses cross (at z 280,
    // right in the first bus's way out), and bus.test's drive west stopped against it.
    const inExit = palmPoses(CITY_WITH_BASE).filter((p) => p.x > CAR_PARK.west - 6 && p.x < CAR_PARK.west && p.z > CAR_PARK.north && p.z < CAR_PARK.south);
    expect(inExit).toEqual([]);
  });
});
