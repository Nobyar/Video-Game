import { describe, expect, it } from 'vitest';
import { slowdown } from '../perf/runner-speed';

/** The server perf check's tick budget at a runner's calibration reading (perf/load.ts). */
const meanBudget = (calibrationMs: number): number => 2 * slowdown(calibrationMs);

describe('runner speed calibration', () => {
  it('scales the budget with runners slower than the reference', () => {
    // PR 69's two full runs on the same code: a 2.81 ms runner read a 1.50 ms tick, a 4.64 ms runner 2.32 ms.
    expect(meanBudget(2.81)).toBeGreaterThan(1.5);
    expect(meanBudget(4.64)).toBeGreaterThan(2.32);
    // The same tick-to-calibration ratio is held on both runners.
    expect(meanBudget(4.64) / 4.64).toBeCloseTo(meanBudget(6) / 6, 6);
  });

  it('keeps the plain budget on a runner faster than the reference', () => {
    expect(slowdown(2)).toBe(1);
    expect(meanBudget(2.5)).toBe(2);
  });
});
