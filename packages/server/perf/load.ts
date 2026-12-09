/**
 * Server load check: 16 bot players on a real game server for a fixed time. Fifteen walk
 * laps of the block; one gets in the Cheetah and drives it into the café, so the run
 * includes a crash and a collapse. Reports tick cost (p50, p99, max), snapshot size and
 * memory, and exits non-zero over budget.
 *
 *   pnpm --filter @game/server perf            # 20 s
 *   PERF_SECONDS=120 pnpm --filter @game/server perf
 *   PERF_RUNS=1 pnpm --filter @game/server perf            # one bot run, for a quick look
 *   PERF_WARMUP_TICKS=0 pnpm --filter @game/server perf   # without production's warm-up room (warmup.ts), to see cold JIT
 *
 * Budgets (docs/PLAN.md) are for Render's 0.5 CPU. Unthrottled CI runs about twice as fast,
 * so the gate here is half the budget: mean tick under 2 ms and p99 under 4 ms.
 *
 * The bot run repeats PERF_RUNS times (default 3), each on a fresh server, and the tick, p99 and heap checks gate on
 * the median run: one run on the same machine swings about 15% with no code change (1.52 to 1.79 ms in four runs), so
 * a single run near the budget passed or failed by luck. Runners differ by far more than runs do (medians of 1.57 and
 * 2.16 ms on the same code), so the tick budgets are also scaled by this runner's speed at a fixed Rapier
 * character-controller workload against the reference runner's (runner-speed.ts); a faster runner keeps the plain budget.
 * The sea life and outbreak checks are best-of-batches timings and stay unscaled.
 *
 * Only runs that include the café crash count (one without it
 * reads about a quarter cheaper), and more than half of them must.
 *
 * It also times the whole bay's sea life alone (Marine.step) against MARINE_BUDGET_MS. That check lived in the unit
 * tests, where a shared runner's noise (0.04 to 0.10 ms whatever the code) swamped a real cost near 0.01 ms; here it
 * runs on the perf job's runner, before the bots start.
 */
import { performance } from 'node:perf_hooks';
import { CRASH_CAR } from './run-in';
import { startBot } from './bots';
import { startGameServer } from '../src/game-server';
import { TRAFFIC_COUNT } from '../src/traffic';
import { PED_COUNT } from '../src/pedestrians';
import { CITY, createRng, initPhysics, MAX_HEALTH, ZOMBIE_ZONE } from '@game/shared';
import { Marine } from '../src/marine';
import { Room } from '../src/room';
import { WARM_UP_TICKS } from '../src/warmup';
import { calibrationMs, REFERENCE_CALIBRATION_MS, slowdown } from './runner-speed';

const SECONDS = Number(process.env.PERF_SECONDS ?? 20);
/** Bot runs, each on a fresh server; the tick, p99 and heap checks gate on their median. */
const RUNS = Number(process.env.PERF_RUNS ?? 3);
const BOTS = 16;
const MEAN_BUDGET_MS = Number(process.env.PERF_MEAN_MS ?? 2);
const HEAP_GROWTH_MB = 5;
const P99_BUDGET_MS = Number(process.env.PERF_P99_MS ?? 4);
const MARINE_BUDGET_MS = Number(process.env.PERF_MARINE_MS ?? 0.05);
/** The outbreak's own share of a Zombie Survival room's tick (Zombies.step) with the infected at their cap. */
const OUTBREAK_BUDGET_MS = Number(process.env.PERF_OUTBREAK_MS ?? 0.25);

/**
 * One Marine.step for the whole bay, in ms: the best of five 600-tick batches after 100 s of game time, so the JIT has
 * compiled the hot paths (a server runs for hours) and another process stealing a batch says nothing about the bay.
 */
async function marineStepMs(): Promise<number> {
  await initPhysics();
  const room = new Room(CITY);
  const marine = new Marine(room.sim, createRng(9));
  for (let t = 1; t < 3000; t++) marine.step(t);
  let ms = Infinity;
  let t = 3000;
  for (let batch = 0; batch < 5; batch++) {
    const start = performance.now();
    for (let i = 0; i < 600; i++) marine.step(t++);
    ms = Math.min(ms, (performance.now() - start) / 600);
  }
  room.sim.dispose();
  return ms;
}
/**
 * Sea life's cost: the best reading of one taken now and one after each bot run. A single reading at the start of the
 * process read 0.0508 ms on a CI runner whose first warm-up ran 1.7 times slower than its later ones (the same code reads
 * 0.017-0.031 ms on CI and 0.022 locally): a busy patch on the machine, not the bay's cost.
 */
const marineReadings: number[] = [await marineStepMs()];

/**
 * One Zombies.step in a Zombie Survival room with the whole city (traffic, pedestrians, police) and four players held
 * up at the plaza while the waves are kept full, so the infected sit at their cap, biting and turning people: the best
 * of five 600-tick batches after a minute of game time.
 */
function outbreakStepMs(): { ms: number; alive: number } {
  const room = new Room(CITY, { traffic: TRAFFIC_COUNT, peds: PED_COUNT, police: true, mode: 'zombies', seed: 3 });
  const ids = [0, 1, 2, 3].map(() => room.addPlayer().id);
  ids.forEach((id, i) => room.sim.setPlayer(id, { ...room.state(id)!, x: ZOMBIE_ZONE.x + i * 3, y: 0, z: ZOMBIE_ZONE.z, vx: 0, vz: 0, vehicle: 0 }));
  const zombies = room.zombies;
  let spent = 0;
  const step = zombies.step.bind(zombies);
  zombies.step = (tick: number) => {
    const t = performance.now();
    step(tick);
    spent += performance.now() - t;
  };
  const tick = (): void => {
    for (const id of ids) room.sim.players.get(id)!.health = MAX_HEALTH;
    if (zombies.waves.phase === 'wave') {
      zombies.waves.wave = 8;
      zombies.waves.toSpawn = 200;
    }
    room.step();
  };
  for (let i = 0; i < 1800; i++) tick();
  let ms = Infinity;
  for (let batch = 0; batch < 5; batch++) {
    spent = 0;
    for (let i = 0; i < 600; i++) tick();
    ms = Math.min(ms, spent / 600);
  }
  const alive = [...zombies.zombies.values()].filter((z) => z.health > 0).length;
  room.dispose();
  return { ms, alive };
}
const outbreak = outbreakStepMs();

/** What one bot run measured. */
interface Run { ticks: number; meanTickMs: number; p50TickMs: number; p99TickMs: number; maxTickMs: number; chunksDestroyed: number; meanSnapshotBytes: number; rssMb: number; heapGrowthMb: number; driverAtEnd: string }

/**
 * One bot run: a fresh server, one room holding every bot. This measures a full room's tick, not the room manager's
 * spread. It warms up first as production does (main.ts), so the run measures the tick, not V8 compiling it.
 */
async function botRun(): Promise<Run> {
  const server = await startGameServer({ carAt: CRASH_CAR, port: 0, host: '127.0.0.1', traffic: TRAFFIC_COUNT, peds: Number(process.env.PEDS ?? PED_COUNT), police: true, marine: true, roomCapacity: BOTS, roomReserve: 0, maxRooms: 1, warmUpTicks: Number(process.env.PERF_WARMUP_TICKS ?? WARM_UP_TICKS) });
  const samples: number[] = [];
  const step = server.room.step.bind(server.room);
  server.room.step = () => {
    const t = performance.now();
    step();
    samples.push(performance.now() - t);
  };

  let snapshotBytes = 0;
  let snapshotCount = 0;
  const wsUrl = server.url.replace('http', 'ws') + '/ws';
  const bots = await Promise.all(Array.from({ length: BOTS }, (_, i) =>
    startBot(wsUrl, i === 0 ? 'driver' : i, i === 1 ? (_m, bytes) => { snapshotBytes += bytes; snapshotCount++; } : undefined)));
  // Let the room warm up (Rapier, JIT) before taking the memory baseline.
  await new Promise((r) => setTimeout(r, 3000));
  const heapStart = heap();
  await new Promise((r) => setTimeout(r, SECONDS * 1000));
  /** Where the driver bot ended up, printed if it never broke the café (to tell a missed run from a stuck car). */
  const driverAtEnd = bots[0]!.describe();
  for (const b of bots) b.stop();
  const heapEnd = heap();
  const rssEnd = process.memoryUsage().rss;
  await server.close();

  const sorted = samples.slice(Math.floor(samples.length * 0.1)).sort((a, b) => a - b); // skip warm-up
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]!;
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  return {
    ticks: samples.length,
    meanTickMs: +mean.toFixed(3),
    p50TickMs: +pct(0.5).toFixed(3),
    p99TickMs: +pct(0.99).toFixed(3),
    maxTickMs: +sorted.at(-1)!.toFixed(3),
    chunksDestroyed: server.room.sim.destruction.destroyedCount,
    meanSnapshotBytes: Math.round(snapshotBytes / Math.max(1, snapshotCount)),
    rssMb: +(rssEnd / 1e6).toFixed(1), // includes the 16 bot clients in this process
    heapGrowthMb: +((heapEnd - heapStart) / 1e6).toFixed(2),
    driverAtEnd,
  };
}
const gc = (globalThis as { gc?: () => void }).gc;
const heap = (): number => { gc?.(); return process.memoryUsage().heapUsed; };

const all: Run[] = [];
/** The runner's speed (runner-speed.ts), timed before each bot run and once after the last. */
const calibrations: number[] = [await calibrationMs()];
for (let i = 0; i < RUNS; i++) {
  all.push(await botRun());
  calibrations.push(await calibrationMs());
  marineReadings.push(await marineStepMs());
}
const calibration = calibrations.slice().sort((a, b) => a - b)[calibrations.length >> 1]!;
const scale = slowdown(calibration);
const marineMs = Math.min(...marineReadings);
/** A budget at this runner's speed: the reference runner's budget times how much slower this runner is (never less). */
const budget = (ms: number): number => +(ms * scale).toFixed(3);
// A run where the driver missed the café has no collapse in it and reads cheap (1.34 ms against 1.8 beside two that
// crashed), so only the runs with the crash count.
const runs = all.filter((r) => r.chunksDestroyed > 0);
/** The middle value of one measure across the counted runs (the upper middle, so the dearer one, for an even count). */
const median = (pick: (r: Run) => number): number => runs.map(pick).sort((a, b) => a - b)[Math.floor(runs.length / 2)] ?? NaN;
const result = {
  bots: BOTS,
  seconds: SECONDS,
  runs: RUNS,
  runsWithCrash: runs.length,
  // Each gated measure is the median of the runs: one run swings about 15% on the same machine with no code change.
  meanTickMs: median((r) => r.meanTickMs),
  p50TickMs: median((r) => r.p50TickMs),
  p99TickMs: median((r) => r.p99TickMs),
  maxTickMs: Math.max(...runs.map((r) => r.maxTickMs)),
  meanSnapshotBytes: median((r) => r.meanSnapshotBytes),
  rssMb: Math.max(...runs.map((r) => r.rssMb)),
  heapGrowthMb: median((r) => r.heapGrowthMb),
  marineStepMs: +marineMs.toFixed(4),
  marineReadingsMs: marineReadings.map((m) => +m.toFixed(4)),
  outbreakStepMs: +outbreak.ms.toFixed(4),
  outbreakAlive: outbreak.alive,
  calibrationMs: { median: +calibration.toFixed(3), each: calibrations.map((c) => +c.toFixed(3)), reference: REFERENCE_CALIBRATION_MS },
  slowdown: +scale.toFixed(3),
  perRun: all.map((r) => ({ meanTickMs: r.meanTickMs, p99TickMs: r.p99TickMs, maxTickMs: r.maxTickMs, ticks: r.ticks, chunksDestroyed: r.chunksDestroyed, heapGrowthMb: r.heapGrowthMb })),
};
console.log(JSON.stringify(result, null, 2));
const failures: string[] = [];
if (result.meanTickMs > budget(MEAN_BUDGET_MS)) failures.push(`mean tick ${result.meanTickMs} ms > ${budget(MEAN_BUDGET_MS)} ms (${MEAN_BUDGET_MS} ms at the reference runner's speed)`);
if (result.p99TickMs > budget(P99_BUDGET_MS)) failures.push(`p99 tick ${result.p99TickMs} ms > ${budget(P99_BUDGET_MS)} ms (${P99_BUDGET_MS} ms at the reference runner's speed)`);
if (gc && result.heapGrowthMb > HEAP_GROWTH_MB) failures.push(`heap grew ${result.heapGrowthMb} MB after GC (> ${HEAP_GROWTH_MB} MB): something is leaking`);
if (result.marineStepMs > MARINE_BUDGET_MS) failures.push(`sea life ${result.marineStepMs} ms a tick > ${MARINE_BUDGET_MS} ms`);
if (result.outbreakStepMs > OUTBREAK_BUDGET_MS) failures.push(`zombie outbreak ${result.outbreakStepMs} ms a tick > ${OUTBREAK_BUDGET_MS} ms`);
if (result.outbreakAlive < 10) failures.push(`only ${result.outbreakAlive} infected alive in the outbreak check: it did not load the server`);
const missed = all.filter((r) => r.chunksDestroyed === 0);
if (runs.length * 2 <= RUNS) failures.push(`the driver bot never hit the café in ${missed.length} of ${RUNS} runs, so too few runs included destruction to measure (driver at the end: ${missed.map((r) => r.driverAtEnd).join('; ')})`);
if (failures.length) {
  console.error('Server perf over budget:\n- ' + failures.join('\n- '));
  process.exit(1);
}
