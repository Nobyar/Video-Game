import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HAIR_COLOURS, MARCH_BODIES, MARCH_LOOK, MARCH_LOOKS } from '@game/shared';
import { marchCast, marchHair } from './pedestrians-view';
import tones from './body-tones.json';

const source = (model: string): string => fileURLToPath(new URL(`../../../assets/models/${model}.glb`, import.meta.url));

describe('the Cayo Pilar march is drawn in real bodies', () => {
  it('every march body has a source model and measured tones (so the asset build ships it and it can be dyed)', () => {
    for (const b of MARCH_BODIES) {
      expect(existsSync(source(b.model)), b.model).toBe(true);
      expect((tones as Record<string, unknown>)[b.model], b.model).toBeDefined();
    }
  });

  it('a marcher whose body the asset build lacks wears another march body, never a capsule', () => {
    const missing = MARCH_BODIES[2]!.model;
    for (let look = MARCH_LOOK; look < MARCH_LOOK + MARCH_LOOKS; look++) {
      const cast = marchCast(look, (m) => m !== missing);
      expect(cast.model).not.toBe(missing);
      expect(MARCH_BODIES.some((b) => b.model === cast.model)).toBe(true);
    }
    // With everything there, each look keeps its own body.
    expect(new Set(Array.from({ length: MARCH_LOOKS }, (_, k) => marchCast(MARCH_LOOK + k).model)).size).toBe(MARCH_BODIES.length);
  });

  it('some marchers have pink hair and some blue, most keep their own', () => {
    const hair = Array.from({ length: 200 }, (_, id) => marchHair(id + 1));
    const pink = hair.filter((h) => h === HAIR_COLOURS[9]).length;
    const blue = hair.filter((h) => h === HAIR_COLOURS[10]).length;
    expect(pink).toBeGreaterThan(20);
    expect(blue).toBeGreaterThan(20);
    expect(hair.filter((h) => h === null).length).toBeGreaterThan(100);
  });
});
