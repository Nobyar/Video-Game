import { spawn, type ChildProcess } from 'node:child_process';
import { expect as baseExpect, test, type Page } from './fixtures';

const expect = baseExpect.configure({ timeout: 60_000 });

// A quiet world where the player starts 6 m over the first ring of Maravela Hop (a hoop 34 m up in the avenue beside the
// Hotel Maravela), falling: the canopy out at once, then down through the ring and onto the pad.
const PORT = 8860;
const SERVER = `http://127.0.0.1:${PORT}`;
let server: ChildProcess | undefined;

test.beforeAll(async () => {
  server = spawn('pnpm', ['--filter', '@game/server', 'exec', 'tsx', 'src/main.ts'], { env: { ...process.env, PORT: String(PORT), TRAFFIC: '0', PEDS: '0', DOGS: '0', MARINE: '0', POLICE: '0', SPAWN: '-2,-27,0,40' }, stdio: 'ignore' });
  await expect.poll(async () => (await fetch(`${SERVER}/healthz`).catch(() => null))?.ok ?? false, { timeout: 60_000, intervals: [250] }).toBe(true);
});

test.afterAll(() => {
  server?.kill('SIGTERM');
});

interface GameDebug {
  snapshots: number;
  skydive: { you: { phase: string; course: number; gate: number; medal: number; rank: number; lastTime: number } | null; board: { player: number; time: number }[]; text: string };
  press: (code: string, down: boolean) => void;
  /** The predicted local player: MoveMode.Fall is 6, and `side` is 1 under an open canopy (shared chute.ts). */
  self: { mode: number; side?: number } | null;
}

const game = <T>(page: Page, fn: (g: GameDebug) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

test('a player opens the canopy, falls through the first ring and lands on the pad: the run is timed, ranked and shown', async ({ browser }) => {
  test.setTimeout(240_000);
  const page = await (await browser.newContext({ viewport: { width: 480, height: 270 } })).newPage();
  await page.goto(`http://127.0.0.1:5173/?play&quality=low&server=${encodeURIComponent(SERVER)}`);
  // The fall starts the moment the player spawns, and 40 m of free fall to the street takes under three seconds: too
  // little for a test that polls the page from outside, round trip by round trip, on a loaded runner (CI's failures
  // were runs that hit the street before the canopy opened). So the page itself opens the canopy: from before the
  // Join, a timer in the page taps Space until the canopy is out, a third of a second into the fall (CHUTE_MIN_TICKS),
  // above the first ring. Under canopy with no stick the player sinks straight down through the ring and onto the pad.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __game?: GameDebug }).__game !== undefined), { timeout: 120_000 }).toBe(true);
  await page.evaluate(() => {
    const g = (window as unknown as { __game: GameDebug }).__game;
    // The same timer latches the run's start and the ring's prompt as the page sees them: a slow page's player can be
    // through the ring and down on the pad between two of the test's polls, so polling for them from outside raced.
    const seen = setInterval(() => {
      const w = window as unknown as { __sawRunning?: boolean; __sawRing?: boolean };
      if (g.skydive.you?.phase === 'running') w.__sawRunning = true;
      if (w.__sawRunning && g.skydive.text.includes('ring')) w.__sawRing = true;
      if (w.__sawRunning && w.__sawRing) clearInterval(seen);
    }, 10);
    const timer = setInterval(() => {
      const s = g.self;
      if (s && s.mode === 6 && s.side === 1) {
        (window as unknown as { __canopyOpen?: boolean }).__canopyOpen = true;
        return clearInterval(timer);
      }
      g.press('Space', true);
      setTimeout(() => g.press('Space', false), 16);
    }, 50);
  });
  await expect.poll(() => page.evaluate(() => (window as unknown as { __game?: GameDebug }).__game?.snapshots ?? 0), { timeout: 120_000 }).toBeGreaterThan(2);
  // The ring is 6 m below the start, so the run is on within a few seconds.
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sawRunning?: boolean }).__sawRunning ?? false), { timeout: 120_000 }).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __sawRing?: boolean }).__sawRing ?? false)).toBe(true);
  // The canopy opened (latched by the page's timer: by now a slow page's player may already be down on the pad).
  expect(await page.evaluate(() => (window as unknown as { __canopyOpen?: boolean }).__canopyOpen)).toBe(true);
  await expect.poll(() => game(page, (g) => g.skydive.you?.phase ?? ''), { timeout: 120_000 }).not.toBe('running');
  const you = await game(page, (g) => g.skydive.you);
  // Landed with the canopy near the first ring's line: inside the pad, a finished and ranked run.
  expect(you).toMatchObject({ phase: 'finished', course: 1, rank: 1 });
  expect(you!.lastTime).toBeGreaterThan(0);
  await expect.poll(() => game(page, (g) => g.skydive.text)).toContain('Maravela Hop');
});
