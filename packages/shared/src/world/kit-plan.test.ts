import { describe, expect, it } from 'vitest';
import type { BlockLayout, Footprint, Road } from './block';
import { sides } from './kit-plan';

describe('a building\'s facades', () => {
  const b: Footprint = { id: 'test', kind: 'storefront', x: 0, z: 0, w: 20, d: 8, h: 9 };
  const layout = (roads: Road[]) => ({ roads }) as unknown as BlockLayout;

  it('face a street only where one runs past them, not one the same distance off somewhere else in the bay', () => {
    // A street 8 m off the south face, running past it: a street front.
    expect(sides(b, layout([{ axis: 'ew', at: 12, width: 10, from: -40, to: 40 }]))[2]!.street).toBe(true);
    // The same line half a kilometre east (an island's street): not this building's.
    expect(sides(b, layout([{ axis: 'ew', at: 12, width: 10, from: 500, to: 900 }]))[2]!.street).toBe(false);
    expect(sides(b, layout([{ axis: 'ns', at: 18, width: 10, from: 300, to: 600 }]))[1]!.street).toBe(false);
  });
});
