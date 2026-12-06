import { describe, expect, it } from 'vitest';
import { LUCERO_BODIES } from '@game/shared';
import { CLUB_CAST } from './pedestrians-view';

describe('CLUB_CAST', () => {
  it('holds every body Club Lucero wears, once, with its skeleton clips (the soak warms these before counting)', () => {
    expect(new Set(CLUB_CAST.map((c) => c.model))).toEqual(new Set(LUCERO_BODIES.map((b) => b.model)));
    expect(CLUB_CAST.length).toBe(new Set(LUCERO_BODIES.map((b) => b.model)).size);
    for (const b of LUCERO_BODIES) expect(CLUB_CAST.find((c) => c.model === b.model)!.clips).toBe(b.female ? 'rocketbox/female' : 'rocketbox/male');
  });
});
