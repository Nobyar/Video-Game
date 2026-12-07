/**
 * How fast this runner is at the room tick's kind of work, for the server perf checks (load.ts, rooms.ts): the time a
 * fixed Rapier character-controller workload takes (shared/physics-workload.ts), against the reference runner's. Half
 * the tick is that controller, and the rest is plain JS on the same CPU. The workload uses nothing from the game's
 * world, so game code that slows the tick doesn't slow it: only a slower runner gives the budget more room.
 *
 * A first calibration (2026-12-07) timed a JS microbenchmark, which didn't track the tick: a runner faster at it still
 * read a 2.1 ms tick. Runs on one runner agree within a few percent; runners differ by up to 50% (medians of 1.57 and
 * 2.16 ms on the same code).
 */
import { performance } from 'node:perf_hooks';
import { controllerWorkload, initPhysics } from '@game/shared';

/** The workload's time (ms per batch) on a reference CI runner; override with PERF_CALIBRATION_REF_MS. */
export const REFERENCE_CALIBRATION_MS = Number(process.env.PERF_CALIBRATION_REF_MS ?? 4.6);
const SWEEPS = 200;

/** The workload's median time over `batches` batches of SWEEPS sweeps, after a warm-up (ms per batch). */
export async function calibrationMs(batches = 31): Promise<number> {
  await initPhysics();
  const w = controllerWorkload();
  for (let i = 0; i < 20; i++) w.run(SWEEPS);
  const times: number[] = [];
  for (let i = 0; i < batches; i++) {
    const t = performance.now();
    w.run(SWEEPS);
    times.push(performance.now() - t);
  }
  w.dispose();
  times.sort((a, b) => a - b);
  return times[times.length >> 1]!;
}

/** How many times slower than the reference runner this one is (never below 1: a faster runner keeps the plain budget). */
export function slowdown(ms: number): number {
  return REFERENCE_CALIBRATION_MS > 0 ? Math.max(1, ms / REFERENCE_CALIBRATION_MS) : 1;
}
