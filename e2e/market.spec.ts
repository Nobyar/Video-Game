import { spawn, type ChildProcess } from 'node:child_process';
import { expect as baseExpect, test, type Page } from './fixtures';

// Two software-rendered pages on a busy CI runner can stall for seconds between messages.
const expect = baseExpect.configure({ timeout: 30_000 });

// A world of its own, like the casino and bank tests: no traffic or pedestrians on the long walk to Harbor Key,
// police off, and $100 each to shop with. The shopkeepers are posted regardless of PEDS.
const PORT = 8790;
const SERVER = `http://127.0.0.1:${PORT}`;
let server: ChildProcess | undefined;

test.beforeAll(async () => {
  server = spawn('pnpm', ['--filter', '@game/server', 'exec', 'tsx', 'src/main.ts'], { env: { ...process.env, PORT: String(PORT), TRAFFIC: '0', PEDS: '0', POLICE: '0', STARTING_CASH: '100', BRIDGES: '0' }, stdio: 'ignore' });
  await expect.poll(async () => (await fetch(`${SERVER}/healthz`).catch(() => null))?.ok ?? false, { timeout: 60_000, intervals: [250] }).toBe(true);
});

test.afterAll(() => {
  server?.kill('SIGTERM');
});

interface Stock {
  snack: number;
  wrap: number;
  tape: number;
}
interface GameDebug {
  playerId: number;
  snapshots: number;
  cash: number;
  self: { x: number; z: number } | null;
  market: { stalls: { down: boolean; stock: Stock }[]; you: { items: Stock } } | null;
  marketPanel: { stall: number; title: string; buttons: { action: number; item: number }[] } | null;
  marketNotice: string;
  press(code: string, down: boolean): void;
  setYaw(yaw: number): void;
  marketAction(action: number, stall: number, item: number): void;
}

const game = <T>(page: Page, fn: (g: GameDebug) => T) => page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

async function join(page: Page): Promise<void> {
  await page.goto(`http://127.0.0.1:5173/?play&quality=low&server=${encodeURIComponent(SERVER)}`);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __game?: GameDebug }).__game?.snapshots ?? 0), { timeout: 90_000 }).toBeGreaterThan(2);
}

/**
 * Waits for the shopper to stand still and for the page to draw two frames after that. The counter panel is worked
 * out each frame from where the player stands, and a loaded page draws a frame only every few hundred milliseconds
 * and sends the released key a frame late: a fixed wait read a panel from before the shopper coasted on past the
 * counter (CI: "served" after the wait, then no panel a moment later).
 */
async function settle(page: Page): Promise<void> {
  await expect
    .poll(async () => {
      const a = (await game(page, (g) => g.self))!;
      await page.waitForTimeout(300);
      const b = (await game(page, (g) => g.self))!;
      return Math.hypot(b.x - a.x, b.z - a.z);
    }, { timeout: 20_000 })
    .toBeLessThan(0.02);
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
}

/**
 * Walks to within `reach` metres of each point in turn, steering at it as it goes. `arrived` ends the last leg early: it is
 * the game's own answer to "is the shopper at the counter", which a distance to a point can't give on a slow page that
 * reacts a few hundred milliseconds late and so rides back and forth along a counter 2.2 m wide.
 */
async function walk(page: Page, points: [number, number][], reach = 1, sprint = false, arrived?: (g: GameDebug) => boolean): Promise<void> {
  if (sprint) await game(page, (g) => g.press('ShiftLeft', true));
  await game(page, (g) => g.press('KeyW', true));
  for (const [i, [x, z]] of points.entries()) {
    const last = i === points.length - 1;
    await expect
      .poll(
        async () => {
          const s = (await game(page, (g) => g.self))!;
          await page.evaluate(([dx, dz]) => (window as unknown as { __game: GameDebug }).__game.setYaw(Math.atan2(-dx!, -dz!)), [x - s.x, z - s.z]);
          if (last && arrived && (await game(page, arrived))) {
            // Stop, let the shopper settle, and only then call it arrived: a lagging page sees "served" while still
            // walking past the counter's end, and a stop there coasts out of reach.
            await game(page, (g) => g.press('KeyW', false));
            await settle(page);
            if (await game(page, arrived)) return 0;
            await game(page, (g) => g.press('KeyW', true));
          }
          return Math.hypot(s.x - x, s.z - z);
        },
        { timeout: 120_000, intervals: [100] },
      )
      .toBeLessThan(last && (arrived || reach >= 1.5) ? reach : Math.max(reach, 1.5))
      .catch(async (e: Error) => {
        const s = (await game(page, (g) => g.self))!;
        throw new Error(`stuck at (${s.x.toFixed(2)}, ${s.z.toFixed(2)}) on the way to (${x}, ${z})\n${e.message}`);
      });
  }
  await game(page, (g) => g.press('KeyW', false));
  if (sprint) await game(page, (g) => g.press('ShiftLeft', false));
  await settle(page);
  const [x, z] = points[points.length - 1]!;
  if (!arrived && reach < 1.5) await step(page, x, z, reach);
}

/**
 * Closes the last metre or so to a point closer than running can stop at: short walked steps, each one ended and let
 * settle before the next is aimed. Running at it with the key held, a loaded page that steers a few hundred ms late
 * rides past by about a metre each way and circles the point without ever coming within 0.6 m of it (CI: stuck at
 * (5.97, -187.69) and (6.89, -185.78) on the way to (6.5, -186.7)).
 */
async function step(page: Page, x: number, z: number, reach: number): Promise<void> {
  let d = Infinity;
  for (let i = 0; i < 30; i++) {
    const s = (await game(page, (g) => g.self))!;
    d = Math.hypot(s.x - x, s.z - z);
    if (d < reach) return;
    await page.evaluate(([dx, dz]) => (window as unknown as { __game: GameDebug }).__game.setYaw(Math.atan2(-dx!, -dz!)), [x - s.x, z - s.z]);
    // Two frames so the turn is drawn and sent before the key goes down.
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(null)))));
    await game(page, (g) => g.press('AltLeft', true));
    await game(page, (g) => g.press('KeyW', true));
    // About half the way at walking pace (1.6 m/s), so a late release still stops short rather than past.
    await page.waitForTimeout(Math.max(60, Math.min(400, (d / 1.6) * 500)));
    await game(page, (g) => g.press('KeyW', false));
    await game(page, (g) => g.press('AltLeft', false));
    await settle(page);
  }
  throw new Error(`still ${d.toFixed(2)} m from (${x}, ${z}) after 30 steps`);
}

/**
 * Makes sure the shopper ends up served at `stall`, standing at (x, z) in front of its counter. The walk can stop with the
 * shopper served and then see a loaded page coast them on out of reach, frames after its stillness check (CI: the walk
 * done, then no panel at all for 30 s). Each try lets them settle, reads the panel, and if it isn't that stall closes the
 * gap again in short walked steps. (11.5, -186.65) is 0.4 m in front of Nora's counter, as near as a 0.3 m body gets,
 * and within 0.3 of it Nora's front is always nearer than Isabel's across the alley.
 */
async function serve(page: Page, stall: number, x: number, z: number): Promise<void> {
  for (let i = 0; i < 5; i++) {
    await settle(page);
    if ((await game(page, (g) => g.marketPanel?.stall)) === stall) return;
    await step(page, x, z, 0.3);
  }
  await expect.poll(() => game(page, (g) => g.marketPanel?.stall)).toBe(stall).catch(async (e: Error) => {
    const s = (await game(page, (g) => g.self))!;
    throw new Error(`not served at stall ${stall}: at (${s.x.toFixed(2)}, ${s.z.toFixed(2)})\n${e.message}`);
  });
}

// MarketActionCode in shared/market: Buy 1, Take 2, TakeAll 3, Use 4. Goods in order: snack 0, wrap 1, tape 2.
const BUY = 1;
const USE = 4;
const SNACK = 0;

test('a shopper walks over the causeway to Harbor Key Market and buys a snack, and the other player sees the stock go', async ({ browser }) => {
  test.setTimeout(360_000);
  const viewport = { width: 480, height: 270 };
  const a = await (await browser.newContext({ viewport })).newPage();
  const b = await (await browser.newContext({ viewport })).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(a), join(b)]);
  // Both clients have the four counters as the server stocks them.
  for (const page of [a, b]) await expect.poll(() => game(page, (g) => g.market?.stalls.map((s) => s.stock.snack))).toEqual([0, 2, 6, 0]);

  // North up avenue 0's east sidewalk, over the causeway onto Harbor Key, and into the alley between the market halls
  // to the counter on its south side (stall 2, Nora's).
  // Sprint up the sidewalk to just short of the alley's mouth, walk the last metres to the alley's line, then walk
  // straight in along z -186.7 until the game serves the shopper at Nora's counter (stall 2).
  // - That line keeps clear of both halls' corners (x 8, z -185 and -189), and runs 0.45 m in front of Nora's counter
  //   front (z -186.25), so nothing on it can lead round the counter's ends. A leg aimed into the counter from the
  //   side let a lagging page slip past the counter's end into the gap behind it (0.75 m to the wall), where it pushed
  //   on the counter's back from the keeper's side and was never served (at 6x CPU throttling, stuck at (11.50, -185.43);
  //   CI's two-minute failures 1.51 m and 1.12 m short were most likely this or the halls' corners).
  // - On it, Nora's front is 0.45 m off and Isabel's (z -187.75) 1.05 m, so Nora serves; drift north toward Isabel's
  //   just isn't "arrived", and the walk steers back.
  // - The walk ends when the game serves the shopper, not at a distance from a point: a slow runner steering with a few
  //   hundred ms of lag rides on past any point by a metre, but stays in front of a 2.2 m counter.
  await walk(a, [[6.5, -150], [6.5, -183]], 2.5, true);
  await walk(a, [[6.5, -186.7]], 0.6);
  await walk(a, [[11.5, -186.7]], 0.6, false, (g) => g.marketPanel?.stall === 2);
  await serve(a, 2, 11.5, -186.65);
  const title = await game(a, (g) => g.marketPanel!.title);
  expect(title).toContain('Nora');

  await a.evaluate(([action, stall, item]) => (window as unknown as { __game: GameDebug }).__game.marketAction(action!, stall!, item!), [BUY, 2, SNACK]);
  await expect.poll(() => game(a, (g) => g.market?.you.items.snack)).toBe(1);
  await expect.poll(() => game(a, (g) => g.cash), { timeout: 20_000 }).toBe(92);
  expect(await game(a, (g) => g.marketNotice)).toBe('Bought it.');
  // B, back at the spawn, sees Nora's stall one snack down; B's own pockets are still empty.
  await expect.poll(() => game(b, (g) => g.market?.stalls[2]!.stock.snack)).toBe(5);
  expect(await game(b, (g) => g.market?.you.items.snack)).toBe(0);

  // At full health the snack stays in the pocket, with the reason shown.
  await a.evaluate(([action, stall, item]) => (window as unknown as { __game: GameDebug }).__game.marketAction(action!, stall!, item!), [USE, 0, SNACK]);
  await expect.poll(() => game(a, (g) => g.marketNotice)).toBe('You already have full health.');
  expect(await game(a, (g) => g.market?.you.items.snack)).toBe(1);

  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});
