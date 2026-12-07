/**
 * How fast this machine is running, so the perf gates measure the server's code and not the runner it landed on.
 *
 * The gates' millisecond budgets were set on an unthrottled CI runner, but runners differ: the same commit has read a
 * 1.6 ms and a 2.0 ms mean tick on two runners, every part of the tick (sea life, the outbreak, the rooms) slower
 * together. So each gate also times a fixed CPU workload (`calibrationWork`, the one the room unit tests use) through
 * each measurement, and scales its budgets by how long that workload took against `REFERENCE_CALIBRATION_MS`, its time on the
 * runner the budgets were set on. A slow runner gets proportionally more time; a fast one gets proportionally less; a
 * tick that really got slower still fails, because its cost against the workload went up.
 *
 *   PERF_CALIBRATION_REF_MS=0 pnpm --filter @game/server perf   # raw budgets, no scaling
 */
import { performance } from 'node:perf_hooks';
import { calibrationWork } from '../src/cpu-calibration';

/**
 * One `calibrationWork()` on the runner class the budgets were set on (GitHub's ubuntu-latest, the perf job's runner),
 * in ms. Measured on #85's first CI run (0.1386 ms), a runner as fast as the quickest recent ones at the step checks
 * (sea life 0.033 ms, outbreak 0.116 ms), so a runner like it keeps the raw budgets. A cloud dev container takes about
 * 0.23 ms, so it gets about 1.6 times the budgets.
 */
export const REFERENCE_CALIBRATION_MS = Number(process.env.PERF_CALIBRATION_REF_MS ?? 0.14);

let sink = 0;

const median = (xs: number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

/** One timed batch: the mean of `runs` back-to-back runs of the workload, in ms. */
function batch(runs: number): number {
  const t = performance.now();
  for (let k = 0; k < runs; k++) sink += calibrationWork();
  return (performance.now() - t) / runs;
}

/** The workload's time now, in ms: the median of `batches` batches after a JIT warm-up. */
export function calibrationMs(batches = 40, runs = 10): number {
  for (let i = 0; i < 50; i++) sink += calibrationWork();
  const out = Array.from({ length: batches }, () => batch(runs));
  if (Number.isNaN(sink)) throw new Error('calibration workload returned NaN');
  return median(out);
}

/**
 * The runner's speed around a load run: the workload timed just before and just after it, averaged. Timing it in the
 * gaps between ticks instead read about 20% slower than idle (the ticks' working set evicts it from the caches), which
 * would need a reference of its own; the runner's class, which is what differs between runs, shows either way.
 */
export function aroundRun(): { stop: () => number } {
  const before = calibrationMs();
  return { stop: () => (before + calibrationMs()) / 2 };
}

/** How many times slower than the reference runner this one ran: budgets are multiplied by it. 1 when scaling is off. */
export function slowdown(measuredMs: number): number {
  return REFERENCE_CALIBRATION_MS > 0 ? measuredMs / REFERENCE_CALIBRATION_MS : 1;
}
