import { spawn, type ChildProcess } from 'node:child_process';
import { createConnection, createServer, type Server } from 'node:net';
import { expect, test, type Page } from './fixtures';

interface GameDebug {
  playerId: number;
  status: string;
  snapshots: number;
  pending: number;
  backend: string;
  self: { x: number; z: number } | null;
  remotes: { id: number; x: number; z: number }[];
  hour: number;
  dayClock: { length: number; start: number } | null;
  press(code: string, down: boolean): void;
}

const game = <T>(page: Page, fn: (g: GameDebug) => T) =>
  page.evaluate(`(${fn.toString()})(window.__game)`) as Promise<T>;

// A slow runner (its server perf ticks about 1.7 times as long as a fast one's) took a page past 30 s to its third
// snapshot, in tests that don't share its server (CI on PR 93): the join waits 45 s.
async function join(page: Page, server?: string, timeout = 45_000, extra = ''): Promise<number> {
  await page.goto(`http://127.0.0.1:5173/?play&quality=low${server ? `&server=${server}` : ''}${extra}`);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __game?: GameDebug }).__game?.snapshots ?? 0), { timeout }).toBeGreaterThan(2);
  return game(page, (g) => g.playerId);
}

/**
 * The two pages as [mover, watcher]: the mover is the one further down the spawn line (-Z), so its walk north never runs
 * into the other. Joiners stand 1.2 m apart along +Z by id, wrapping every eight ids, so a later joiner can stand 8 m
 * ahead of an earlier one: walking into them, the server stopped the mover where its prediction (which leaves remote
 * players out) walked on, and the drawn pose jumped back 0.2 m (CI, "A jumped back 0.205 m in z at sample 11").
 */
async function moverFirst(a: Page, b: Page): Promise<[Page, Page]> {
  const [sa, sb] = [(await game(a, (g) => g.self))!, (await game(b, (g) => g.self))!];
  return sa.z <= sb.z ? [a, b] : [b, a];
}

test('two players in a room share one time of day from the room clock', async ({ browser }) => {
  // Two joins of up to 45 s each (join above) and the checks after them.
  test.setTimeout(150_000);
  const a = await (await browser.newContext()).newPage();
  // B gets a browser of its own, as a second player has a machine of their own. Pages of one browser share its GPU
  // process, and on CI that is a software renderer: B's first frame queued behind every frame A kept drawing, which
  // took B's join from ~12 s (alone) to 30-33 s and past the 30 s wait. Its own browser joins in ~17 s.
  const other = await browser.browserType().launch();
  const b = await (await other.newContext()).newPage();
  // Sequential on purpose: B joins 1.5 s after A, to show a late joiner gets the same clock.
  await join(a);
  await b.waitForTimeout(1500);
  await join(b);
  const [clockA, clockB] = [await game(a, (g) => g.dayClock), await game(b, (g) => g.dayClock)];
  expect(clockA).not.toBeNull();
  expect(clockB).toEqual(clockA);
  // Read the hours back to back: they follow the same server tick, so they differ only by the gap between the reads.
  const hourA = await game(a, (g) => g.hour);
  const hourB = await game(b, (g) => g.hour);
  const gap = Math.abs(hourA - hourB);
  // The e2e servers hold the clock (DAY_MINUTES=0, playwright.config.ts): the same hour exactly. A running clock moves
  // 24 / length hours a second.
  const slack = clockA!.length > 0 ? (24 / clockA!.length) * 2 : 1e-9;
  expect(Math.min(gap, 24 - gap)).toBeLessThan(slack);
  expect(hourA).toBeCloseTo(clockA!.length > 0 ? hourA : clockA!.start, 6);
  // Leave the room empty: the next test counts exactly one remote, and open pages keep rendering in the background.
  await a.context().close();
  await other.close();
});

test('two players see each other move, with no snapback for the mover', async ({ browser }) => {
  // A fresh server's first joins take longer than the warm shared one's.
  test.setTimeout(180_000);
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [first, second]) page.on('pageerror', (e) => errors.push(e.message));

  // On a server of its own with no traffic or people: this is the walk's own prediction. On the shared server the
  // mover walked into a passer-by on the sidewalk 4 m up from the spawn (CI on PR 124: held at z 30.8, then put back
  // 0.44 m and slid 0.68 m aside), whom the server has and the mover's prediction doesn't.
  const server = await startOwnServer({ TRAFFIC: '0', PEDS: '0', DOGS: '0', MARINE: '0' });
  const [idA, idB] = await Promise.all([join(first, server, 90_000), join(second, server, 90_000)]);
  expect(idA).not.toBe(idB);
  const [a, b] = await moverFirst(first, second);

  // Each sees the other. Up to 30 s: the two pages share one browser's GPU process, a software renderer on CI, and
  // right after joining a page can be busy building pipelines for longer than the default 5 s, so the poll's own
  // evaluate doesn't come back (on CI the predicate timed out without ever returning a count).
  await expect.poll(() => game(b, (g) => g.remotes.length), { timeout: 30_000 }).toBe(1);
  await expect.poll(() => game(a, (g) => g.remotes.length), { timeout: 30_000 }).toBe(1);

  const startOnB = await game(b, (g) => g.remotes[0]!);
  const startSelf = (await game(a, (g) => g.self))!;

  // A walks forward (-Z) for 1.5 s while we sample where A is drawn: the prediction plus the reconcile error still being
  // blended out, which is what the player sees. The raw prediction may shift by a few millimetres on a reconcile
  // (quantized velocity and yaw in snapshots): CI read it 4.2 mm back once (25.7999 -> 25.8042), which nobody can see.
  await game(a, (g) => g.press('KeyW', true));
  const track: number[] = [];
  for (let i = 0; i < 15; i++) {
    await a.waitForTimeout(100);
    track.push((await game(a, (g) => (g as unknown as { visual: { z: number } }).visual))!.z);
  }
  await game(a, (g) => g.press('KeyW', false));

  // The drawn pose never jumps backwards while walking straight. A snapback a player would notice is at least one tick
  // of walking (about 11 cm); a centimetre is the same line the turning test below draws.
  const VISIBLE = 0.01;
  for (let i = 1; i < track.length; i++) {
    if (track[i]! > track[i - 1]! + VISIBLE) {
      const corrections = await game(a, (g) => (g as unknown as { corrections: unknown }).corrections);
      throw new Error(`A jumped back ${(track[i]! - track[i - 1]!).toFixed(3)} m in z at sample ${i}\ntrack: ${JSON.stringify(track.map((z) => +z.toFixed(4)))}\ncorrections: ${JSON.stringify(corrections)}`);
    }
  }
  expect(startSelf.z - track.at(-1)!).toBeGreaterThan(3);

  // B sees A arrive within half a metre of where A predicted itself.
  await a.waitForTimeout(500);
  const finalSelf = (await game(a, (g) => g.self))!;
  await expect.poll(async () => {
    const r = await game(b, (g) => g.remotes[0]!);
    return Math.hypot(r.x - finalSelf.x, r.z - finalSelf.z);
  }).toBeLessThan(0.5);
  expect((await game(b, (g) => g.remotes[0]!)).z).toBeLessThan(startOnB.z - 3);
  expect(await game(a, (g) => g.pending)).toBeLessThan(15);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

// On a server of its own with no traffic, people or police, so the Cheetah is parked behind the spawn and the line of
// fire is clear every run. On the shared server it was wherever an earlier test left it: after the drive-by test (one
// shard runs it first) it stood 54 m off up the avenue, behind traffic and passers-by, and the rounds never reached it.
test('a player shoots the Cheetah until it burns and explodes, and both players see the blast', async ({ browser }) => {
  // A fresh server's first joins take longer than the warm shared one's, then the shooting, the burn and the blast.
  test.setTimeout(180_000);
  type Car = { id: number; x: number; z: number; health: number; wrecked: boolean };
  type Debug = GameDebug & { vehicles: Car[]; blasts: number; puffs: number; ammo: number; setYaw(v: number): void; setPitch(v: number): void };
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  // Both load at once: on a slow runner two joins one after the other took most of the 60 s, leaving too little for the
  // shooting, the four-second burn and the blast (the car was taking hits when the clock ran out).
  const server = await startOwnServer({ TRAFFIC: '0', PEDS: '0', DOGS: '0', MARINE: '0' });
  await Promise.all([join(a, server, 90_000), join(b, server, 90_000)]);
  const car = () => game(a, (g) => (g as unknown as Debug).vehicles.find((v) => v.id === 1)!);
  await expect.poll(async () => (await car())?.wrecked).toBe(false);

  // Aim at the body over the right shoulder, the same solve as the duel test. Hold fire while
  // another car is in the line (traffic passes; shooting it would leave wrecks in the way).
  // The whole aim is one round trip into the page: on a slow runner each evaluate waits out a software-rendered frame,
  // and five a poll left the aim stale for seconds at a time.
  /** What the shooter saw each poll, printed if the car never goes down. */
  const trail: string[] = [];
  const aim = () => a.evaluate(() => {
    const g = (window as unknown as { __game: Debug & { self: { x: number; z: number; health?: number } | null; wanted: { stars: number } | null; peds: { x: number; z: number; health: number }[] } }).__game;
    const me = g.self;
    const c = g.vehicles.find((v) => v.id === 1);
    if (!me || !c) return { health: -1, line: `me ${me ? 'ok' : 'none'} car ${c ? 'ok' : 'none'}` };
    const len = Math.hypot(c.x - me.x, c.z - me.z);
    const blocked = g.vehicles.some((v) => {
      if (v.id === 1) return false;
      const along = ((v.x - me.x) * (c.x - me.x) + (v.z - me.z) * (c.z - me.z)) / len;
      const side = Math.abs((v.x - me.x) * (c.z - me.z) - (v.z - me.z) * (c.x - me.x)) / len;
      return along > 0 && along < len - 3 && side < 2.6;
    }) || g.peds.some((p) => {
      // A living passer-by in the line takes the rounds instead (and brings the police): a run where one stood there
      // fired for 30 s without touching the car.
      if (p.health <= 0) return false;
      const along = ((p.x - me.x) * (c.x - me.x) + (p.z - me.z) * (c.z - me.z)) / len;
      const side = Math.abs((p.x - me.x) * (c.z - me.z) - (p.z - me.z) * (c.x - me.x)) / len;
      return along > 0 && along < len - 2 && side < 1.2;
    });
    let yaw = Math.atan2(-(c.x - me.x), -(c.z - me.z));
    for (let i = 0; i < 3; i++) yaw = Math.atan2(-(c.x - (me.x + Math.cos(yaw) * 0.55)), -(c.z - (me.z - Math.sin(yaw) * 0.55)));
    g.setYaw(yaw);
    g.setPitch(Math.atan2(0.6 - 1.5, len - 1));
    g.press('Mouse0', !blocked);
    const line = `me ${me.x.toFixed(1)},${me.z.toFixed(1)} hp ${me.health ?? '?'} stars ${g.wanted?.stars ?? '-'} car ${c.x.toFixed(1)},${c.z.toFixed(1)} hp ${c.health} snaps ${g.snapshots} ${blocked ? 'blocked' : 'firing'}`;
    return { health: c.health, line };
  });
  await expect.poll(async () => {
    const seen = await aim();
    trail.push(seen.line);
    return seen.health;
  }, { timeout: 30_000, intervals: [250] }).toBe(0).catch((e: unknown) => {
    console.log(trail.filter((_, i) => i % Math.max(1, Math.ceil(trail.length / 15)) === 0 || i === trail.length - 1).join('\n'));
    throw e;
  });
  await game(a, (g) => g.press('Mouse0', false));

  // It burns for four seconds, then goes up. Both players see the wreck and the blast.
  for (const page of [a, b]) {
    await expect.poll(() => game(page, (g) => (g as unknown as Debug).vehicles.find((v) => v.id === 1)!.wrecked), { timeout: 15_000 }).toBe(true);
    await expect.poll(() => game(page, (g) => (g as unknown as Debug).blasts), { timeout: 5_000 }).toBeGreaterThan(0);
  }
  expect(await game(b, (g) => (g as unknown as Debug).puffs)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

test('a player shoots another: the target loses health and both see the shots', async ({ browser }) => {
  // Two joins, up to 30 s for A to see B, then up to 40 s of firing: past the default 60 s on a loaded runner, where
  // the test's own timeout cut the firing short (CI: killed at 1.0 m, B's health still 100).
  test.setTimeout(150_000);
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(a), join(b)]);
  // Up to 30 s, as in the walking test above: right after joining, a page on a loaded runner can be busy building
  // pipelines for longer than the default 5 s (CI: the poll timed out with A still seeing nobody).
  await expect.poll(() => game(a, (g) => g.remotes.length), { timeout: 30_000 }).toBe(1);

  // B walks a few metres up the sidewalk, away from A, until B stands at least 4 m off. Not for a set time: CI renders
  // at a frame or two a second, so a 1.2 s hold could move B half a metre, and A's aim ray (over A's right shoulder)
  // starts past a target that close (CI: B 0.48 m from A, 113 rounds fired, B's health still 100).
  const apart = async () => {
    const pa = (await game(a, (g) => g.self))!;
    const pb = (await game(b, (g) => g.self))!;
    return Math.hypot(pa.x - pb.x, pa.z - pb.z);
  };
  await game(b, (g) => g.press('KeyW', true));
  await b.waitForTimeout(1200);
  await expect.poll(apart, { timeout: 20_000, intervals: [250] }).toBeGreaterThan(4);
  await game(b, (g) => g.press('KeyW', false));
  await b.waitForTimeout(600);

  // A aims at B's chest as A sees B. The aim ray starts over A's right shoulder, so solve for yaw twice.
  const aim = async () => {
    const me = (await game(a, (g) => g.self))!;
    const them = await game(a, (g) => g.remotes[0]!);
    let yaw = Math.atan2(-(them.x - me.x), -(them.z - me.z));
    for (let i = 0; i < 3; i++) {
      const ox = me.x + Math.cos(yaw) * 0.55;
      const oz = me.z - Math.sin(yaw) * 0.55;
      yaw = Math.atan2(-(them.x - ox), -(them.z - oz));
    }
    const ox = me.x + Math.cos(yaw) * 0.55;
    const oz = me.z - Math.sin(yaw) * 0.55;
    const pitch = Math.atan2(1.0 - 1.5, Math.hypot(them.x - ox, them.z - oz));
    await a.evaluate(([y, p]) => {
      const g = (window as unknown as { __game: { setYaw(v: number): void; setPitch(v: number): void; weapon: number; press(code: string, down: boolean): void } }).__game;
      g.setYaw(y!);
      g.setPitch(p!);
      // The carbine (1), in case A walked over a weapon pickup on the way.
      if (g.weapon !== 0) {
        g.press('Digit1', true);
        g.press('Digit1', false);
      }
    }, [yaw, pitch]);
  };
  // Hold the trigger until the server has spent a few rounds; CI renders at a frame or two a second,
  // so a fixed hold time may sample no input at all. Re-aim as we go in case B is still settling.
  // Keep firing until B is hurt, not for a set number of rounds: a pedestrian walking through the line of fire
  // takes the rounds meant for B (a 4-round burst all missed B on #69, with 22 pedestrians about).
  await aim();
  await game(a, (g) => g.press('Mouse0', true));
  await expect.poll(async () => {
    await aim();
    return game(b, (g) => (g as unknown as { health: number }).health);
  }, { timeout: 40_000, intervals: [250] }).toBeLessThan(100).catch(async (e: Error) => {
    // What A was doing and what stood between them: a miss, an empty gun or someone in the line.
    type Who = { id: number; x: number; z: number; health?: number };
    const dbg = await game(a, (g) => {
      const G = g as unknown as { self: Who; remotes: Who[]; peds: Who[]; vehicles: Who[]; weapon: number; ammo: number; shots: number };
      const me = G.self;
      const near = (o: Who) => Math.hypot(o.x - me.x, o.z - me.z) < 25;
      return JSON.stringify({ me: [me.x, me.z], weapon: G.weapon, ammo: G.ammo, shotsSeen: G.shots, remotes: G.remotes.map((r) => [r.id, r.x, r.z, r.health]), peds: G.peds.filter(near).map((q) => [q.id, q.x, q.z, q.health]), cars: G.vehicles.filter(near).map((v) => [v.id, v.x, v.z]) });
    });
    throw new Error(`${e.message}\n${dbg}`);
  });
  await game(a, (g) => g.press('Mouse0', false));
  await expect.poll(() => game(b, (g) => (g as unknown as { shots: number }).shots)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

/**
 * A TCP relay to the game server that holds every chunk for `oneWayMs` in each direction, so a
 * client behind it sees a round trip of twice that. Works for WebSockets because it never parses.
 */
function laggyRelay(oneWayMs: number): Promise<{ port: number; server: Server }> {
  const server = createServer((client) => {
    const upstream = createConnection(8787, '127.0.0.1');
    const relay = (from: typeof client, to: typeof client) => {
      from.on('data', (chunk) => setTimeout(() => to.writable && to.write(chunk), oneWayMs));
      from.on('close', () => setTimeout(() => to.destroy(), oneWayMs));
      from.on('error', () => to.destroy());
    };
    relay(client, upstream);
    relay(upstream, client);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const address = server.address();
    resolve({ port: typeof address === 'object' && address ? address.port : 0, server });
  }));
}

test('at 150 ms round trip the mover never snaps back and the other player still sees them arrive', async ({ browser }) => {
  // Two clients behind a relay on a CPU-rendered CI runner: give it room. Two joins of up to 45 s and the 30 s wait for
  // the other player can take most of two minutes on a slow runner before the walk starts (CI on PR 87: timed out
  // mid-walk at 120 s, with every test on that shard 1.5-2x its usual time), so as long as the other heavy tests.
  test.setTimeout(180_000);
  const { port, server } = await laggyRelay(75);
  const via = `http://127.0.0.1:${port}`;
  const first = await (await browser.newContext()).newPage();
  const second = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [first, second]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(first, via), join(second, via)]);
  const [a, b] = await moverFirst(first, second);
  await expect.poll(() => game(b, (g) => g.remotes.length), { timeout: 30_000 }).toBe(1);

  // Walk, turn mid-walk, then stop: the moments a bad reconcile shows as a jump back.
  const startSelf = (await game(a, (g) => g.self))!;
  await game(a, (g) => g.press('KeyW', true));
  const track: { x: number; z: number }[] = [];
  let maxPending = 0;
  // One evaluate per sample: the drawn pose and the unacknowledged input count together.
  const sample = async (): Promise<void> => {
    const s = await game(a, (g) => ({ v: (g as unknown as { visual: { x: number; z: number } }).visual, p: g.pending }));
    track.push(s.v);
    maxPending = Math.max(maxPending, s.p);
  };
  for (let i = 0; i < 30; i++) {
    // Turn east, away from the avenue: turning west ran A off the kerb into the northbound lane,
    // where a passing traffic car could push it (CI caught x going 3.39 -> 3.64), and a car's shove
    // is the server's call, not a netcode snapback. East is sidewalk or a building wall, both static.
    if (i === 15) await game(a, (g) => (g as unknown as { setYaw(y: number): void }).setYaw(-Math.PI / 2));
    await a.waitForTimeout(50);
    await sample();
  }
  await game(a, (g) => g.press('KeyW', false));
  for (let i = 0; i < 10; i++) {
    await a.waitForTimeout(50);
    await sample();
  }

  // The relay really delayed the inputs: at 30 Hz, 150 ms is about 4 or 5 unacknowledged inputs.
  expect(maxPending).toBeGreaterThanOrEqual(4);
  // What the player sees is the drawn pose: a reconcile may shift the raw prediction by a few
  // millimetres (quantized velocity and yaw in snapshots), but the drawn pose must ease, never jump.
  // Before the turn A walks -Z, after it +X. Neither leg moves backwards by more than a centimetre:
  // a snapback a player would notice is at least one tick of walking (about 11 cm). CI has shown
  // 2 to 3 mm of easing right after the turn, which nobody can see.
  const VISIBLE = 0.01;
  // On a failure, say what the prediction got wrong: the drawn track and the client's recent mispredictions.
  const why = async () => `track: ${JSON.stringify(track.map((t) => [+t.x.toFixed(3), +t.z.toFixed(3)]))}\ncorrections: ${JSON.stringify(await game(a, (g) => (g as unknown as { corrections: unknown }).corrections))}`;
  for (let i = 1; i < 15; i++) if (track[i]!.z > track[i - 1]!.z + VISIBLE) throw new Error(`A jumped back ${(track[i]!.z - track[i - 1]!.z).toFixed(3)} m in z at sample ${i}\n${await why()}`);
  for (let i = 17; i < track.length; i++) if (track[i]!.x < track[i - 1]!.x - VISIBLE) throw new Error(`A jumped back ${(track[i - 1]!.x - track[i]!.x).toFixed(3)} m in x at sample ${i}\n${await why()}`);
  expect(startSelf.z - track[14]!.z).toBeGreaterThan(1);

  // After stopping, A's prediction holds still (no late correction), and B converges on it.
  const settled = (await game(a, (g) => g.self))!;
  await a.waitForTimeout(600);
  const later = (await game(a, (g) => g.self))!;
  expect(Math.hypot(later.x - settled.x, later.z - settled.z)).toBeLessThan(0.05);
  await expect.poll(async () => {
    const r = await game(b, (g) => g.remotes[0]!);
    return Math.hypot(r.x - later.x, r.z - later.z);
  }).toBeLessThan(0.5);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
  server.close();
});

type HeldSnapshots = { holdSnapshots(): { oldest: number; latest: number }; releaseSnapshots(): void };
const holdSnapshots = (p: Page) => p.evaluate(() => (window as unknown as { __game: HeldSnapshots }).__game.holdSnapshots());
const releaseSnapshots = (p: Page) => p.evaluate(() => (window as unknown as { __game: HeldSnapshots }).__game.releaseSnapshots());
/**
 * Freezes both pages' snapshot buffers (releaseSnapshots lets them go) and returns a server tick both hold, to compare
 * the two clients at one moment however far apart their pages run.
 */
async function holdCommonTick(a: Page, b: Page): Promise<number> {
  const spans = await Promise.all([a, b].map(holdSnapshots));
  // A page can run so far behind that the two hold no tick in common (CI: ticks 8817 to 8911 against 8701 to 8795, a page
  // taking its snapshots four seconds late). The one behind lets go and reads on until it has reached into the other's
  // held span, then holds again.
  const behind = spans[0]!.latest < spans[1]!.latest ? 0 : 1;
  const ahead = spans[1 - behind]!;
  if (spans[behind]!.latest <= ahead.oldest) {
    const page = [a, b][behind]!;
    const target = Math.min(ahead.oldest + 10, ahead.latest);
    await releaseSnapshots(page);
    await expect
      .poll(async () => {
        const s = await holdSnapshots(page);
        if (s.latest < target) await releaseSnapshots(page);
        else spans[behind] = s;
        return s.latest;
      }, { timeout: 30_000, intervals: [250] })
      .toBeGreaterThanOrEqual(target);
  }
  const [lo, hi] = [Math.max(spans[0]!.oldest, spans[1]!.oldest), Math.min(spans[0]!.latest, spans[1]!.latest)];
  expect(hi, `snapshot spans ${JSON.stringify(spans)}`).toBeGreaterThan(lo);
  return Math.floor((lo + hi) / 2);
}

test('traffic drives the grid and both players see the same cars', async ({ browser }) => {
  // Two joins of up to 45 s each (join above), the waits for movement, and up to 30 s for a common tick (holdCommonTick).
  test.setTimeout(150_000);
  type Car = { id: number; x: number; z: number };
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(a), join(b)]);
  const traffic = (page: Page) => game(page, (g) => (g as unknown as { vehicles: Car[] }).vehicles.filter((v) => v.id >= 100));
  await expect.poll(async () => (await traffic(a)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(5);
  const before = await traffic(a);
  // Cars move: within a few seconds most have gone somewhere (some wait at red lights).
  await expect.poll(async () => {
    const now = await traffic(a);
    return now.filter((v) => {
      const was = before.find((o) => o.id === v.id);
      return !was || Math.hypot(v.x - was.x, v.z - was.z) > 3;
    }).length;
  }, { timeout: 20_000 }).toBeGreaterThanOrEqual(3);
  // Both clients have the same cars in the same places, compared at one server tick: each page samples what it has
  // received at that tick. Read one page after the other, or from what each last drew, a loaded runner's pages are
  // seconds apart, and cars at 15 m/s move tens of metres in that time. A tick both still hold, too: each keeps only
  // about two seconds, and a page that far behind had already let the tick go (CI: 17 of 32 cars matched).
  type Debug = { vehiclesAt(tick: number): Car[] };
  const tick = await holdCommonTick(a, b);
  const at = (page: Page) => page.evaluate((t) => (window as unknown as { __game: Debug }).__game.vehiclesAt(t).filter((v) => v.id >= 100).map((v) => ({ id: v.id, x: v.x, z: v.z })), tick);
  const [ca, cb] = await Promise.all([at(a), at(b)]);
  await Promise.all([a, b].map(releaseSnapshots));
  const shared = ca.filter((v) => cb.some((o) => o.id === v.id && Math.hypot(o.x - v.x, o.z - v.z) < 25));
  expect(shared.length, `${shared.length} of ${Math.min(ca.length, cb.length)} cars shared at tick ${tick}`).toBeGreaterThanOrEqual(Math.min(ca.length, cb.length) - 2);
  // Somebody is at the wheel of every traffic car, the same person on both screens, and the
  // nearest are drawn seated in their cars.
  const occupants = (page: Page) => game(page, (g) => (g as unknown as { vehicles: (Car & { occupant: number })[] }).vehicles.filter((v) => v.id >= 100).map((v) => [v.id, v.occupant] as const));
  const [oa, ob] = [await occupants(a), await occupants(b)];
  expect(oa.every(([, o]) => o > 0)).toBe(true);
  for (const [id, o] of oa) {
    const other = ob.find(([bid]) => bid === id);
    if (other) expect(other[1]).toBe(o);
  }
  // Drivers are drawn within the tier's range of the camera (40 m on low), and ten cars on the whole
  // map often leave none that close to spawn for longer than any timeout. So bring the camera to
  // the nearest occupied car (following it as it drives) rather than waiting for traffic to pass.
  type Seen = { vehicles: (Car & { occupant: number })[]; view: number[] | null; driversDrawn: number };
  await expect.poll(() => game(a, (g) => {
    const d = g as unknown as Seen;
    const car = d.vehicles.find((v) => v.id >= 100 && v.occupant > 0);
    if (car) d.view = [car.x + 6, 4, car.z + 6, car.x, 1, car.z];
    return d.driversDrawn;
  }), { timeout: 10_000 }).toBeGreaterThan(0);
  await game(a, (g) => { (g as unknown as Seen).view = null; });
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

test('pedestrians walk the sidewalks and both players see the same people', async ({ browser }) => {
  // Two joins of up to 45 s each (join above), the waits for movement, and up to 30 s for a common tick (holdCommonTick).
  test.setTimeout(150_000);
  type Ped = { id: number; x: number; z: number; health: number };
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(a), join(b)]);
  const peds = (page: Page) => game(page, (g) => (g as unknown as { peds: Ped[] }).peds.filter((p) => p.health > 0));
  await expect.poll(async () => (await peds(a)).length, { timeout: 15_000 }).toBeGreaterThanOrEqual(8);
  await expect.poll(() => game(a, (g) => (g as unknown as { pedsDrawn: number }).pedsDrawn), { timeout: 15_000 }).toBeGreaterThan(0);
  const before = await peds(a);
  // People walk: within several seconds most have moved (some wait at crosswalks).
  await expect.poll(async () => {
    const now = await peds(a);
    return now.filter((p) => {
      const was = before.find((o) => o.id === p.id);
      return !was || Math.hypot(p.x - was.x, p.z - was.z) > 2;
    }).length;
  }, { timeout: 20_000 }).toBeGreaterThanOrEqual(5);
  // Compare both players' pedestrians at one server tick, from snapshots both still hold: read one page after the other, a
  // page a few seconds behind on a busy runner showed people several metres back along their walk (77 of 92 matched).
  type Held = { pedsAt(tick: number): Ped[] };
  const tick = await holdCommonTick(a, b);
  const at = (page: Page) => page.evaluate((t) => (window as unknown as { __game: Held }).__game.pedsAt(t).filter((p) => p.health > 0), tick);
  const [pa, pb] = await Promise.all([at(a), at(b)]);
  await Promise.all([a, b].map(releaseSnapshots));
  const shared = pa.filter((p) => pb.some((o) => o.id === p.id && Math.hypot(o.x - p.x, o.z - p.z) < 6));
  expect(shared.length).toBeGreaterThanOrEqual(Math.min(pa.length, pb.length) - 2);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

// A test's own server, for a setup that is the same every run whatever earlier tests did to the shared server's streets.
let ownServer: ChildProcess | undefined;
/**
 * Starts a server with these env settings on a free port (a fresh one each run, so a server left from an earlier run
 * can't answer) and returns its URL. afterEach stops it.
 */
async function startOwnServer(env: Record<string, string>): Promise<string> {
  const port = await new Promise<number>((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const address = probe.address();
      probe.close(() => resolve(typeof address === 'object' && address ? address.port : 0));
    });
  });
  const url = `http://127.0.0.1:${port}`;
  // Its own process group, so stopping it takes pnpm, tsx and the server under them together.
  ownServer = spawn('pnpm', ['--filter', '@game/server', 'exec', 'tsx', 'src/main.ts'], { env: { ...process.env, PORT: String(port), ...env }, stdio: 'ignore', detached: true });
  await expect.poll(async () => (await fetch(`${url}/healthz`).catch(() => null))?.ok ?? false, { timeout: 60_000, intervals: [250] }).toBe(true);
  return url;
}
test.afterEach(() => {
  if (ownServer?.pid) {
    try {
      process.kill(-ownServer.pid, 'SIGKILL');
    } catch {
      // Already gone.
    }
  }
  ownServer = undefined;
});

test('killing a pedestrian brings a wanted star, an officer and a bag of cash both players see', async ({ browser }) => {
  // Two joins, a kill, an officer and a walk: each wait has its own timeout, and together they can run past the default 60 s.
  test.setTimeout(180_000);
  type Ped = { id: number; x: number; z: number; health: number; look: number };
  type Debug = GameDebug & { peds: Ped[]; wanted: { stars: number; phase: string } | null; aim(x: number, y: number, z: number): boolean; setYaw(v: number): void };
  const a = await (await browser.newContext()).newPage();
  // B renders a small window: two full-size software-rendered clients at once slow A's frames enough that its shots
  // arrive more than the server's rewind window after what it aimed at.
  const b = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  // Both join, and B has finished loading, before A goes hunting. B used to join once the officers were on A, but a
  // software-rendered join can take 20 s or more, and the officers shoot a suspect who stands still: A was shot dead
  // while B loaded (dying clears the stars and stands the police down), leaving A 'clear' with no officers for B to see.
  // Police on, no traffic, and a civilian at a fixed post (PED_AT) 6 m up the sidewalk from the spawn.
  const server = await startOwnServer({ POLICE_ON: '1', TRAFFIC: '0', PEDS: '12', MARINE: '0', DOGS: '0', PED_AT: '6.5,30,3.14' });
  // A server of its own: a page's first join to it can take longer than to the warm shared one.
  // One after the other, on purpose: the first to join takes the first spawn slot, and this test aims A's shot from it. Joined
  // together, B could take that slot and stand in A's line to the civilian (the shot never had a clear line).
  await join(a, server, 90_000);
  await join(b, server, 90_000);
  await expect.poll(() => game(b, (g) => (g as unknown as { pedsDrawn: number }).pedsDrawn), { timeout: 30_000 }).toBeGreaterThan(0);
  // Then B's page is frozen (no scripts, no frames; its socket stays open) while A hunts: even a small second client
  // rendering took enough of the runner that A's rounds missed for the whole 45 s (#260's first runs). B thaws once
  // the pedestrian is down and catches up on the snapshots it was sent meanwhile.
  const cdpB = await b.context().newCDPSession(b);
  await cdpB.send('Page.setWebLifecycleState', { state: 'frozen' });
  await expect.poll(() => game(a, (g) => (g as unknown as Debug).wanted?.phase ?? ''), { timeout: 10_000 }).toBe('clear');
  // Shoot the civilian standing at their post a few metres up the sidewalk (PED_AT on this test's server) until they
  // fall and A is wanted. A posted civilian neither walks nor runs, so the shot is the same every run. It used to hunt
  // whoever walked nearest, and since officers walk the beat (#267) that was often someone 10 m or more off who ran
  // after the first hit, and A's rounds missed them on a slow runner about half the time.
  let target = 0;
  await expect.poll(async () => (target = await game(a, (g) => (g as unknown as Debug).peds.find((q) => q.look < 128 && q.health > 0 && Math.hypot(q.x - 6.5, q.z - 30) < 0.5)?.id ?? 0)), { timeout: 10_000, message: 'no civilian at the post' }).not.toBe(0);
  const lastLook: string[] = [];
  await expect.poll(async () => {
    lastLook[0] = await a.evaluate((id) => {
      const g = (window as unknown as { __game: Debug }).__game;
      const me = g.self!;
      // The carbine (1), in case anything else is in A's hands.
      if ((g as unknown as { weapon: number }).weapon !== 0) {
        g.press('Digit1', true);
        g.press('Digit1', false);
      }
      const prey = g.peds.find((q) => q.id === id);
      // Fire only with a clear line: someone walking past in between waits until they've gone.
      const clear = !!prey && prey.health > 0 && g.aim(prey.x, 1.2, prey.z);
      g.press('Mouse0', clear);
      const fired = g as unknown as { shots: number; lastOwnShot: unknown };
      return JSON.stringify({ clear, prey, stars: g.wanted?.stars, me: [me.x, me.z], snapshots: (g as unknown as { snapshots: number }).snapshots, pending: g.pending, arms: (g as unknown as { arms: unknown }).arms, shots: fired.shots, lastOwnShot: fired.lastOwnShot });
    }, target);
    // Until A is wanted and the civilian is down. Not the first star alone: a witness phoning in the gunfire brings
    // one with nobody hurt (#74).
    return a.evaluate((id) => {
      const g = (window as unknown as { __game: Debug }).__game;
      return (g.wanted?.stars ?? 0) > 0 && (g.peds.find((q) => q.id === id)?.health ?? 1) <= 0;
    }, target);
  }, { timeout: 45_000, intervals: [250] }).toBe(true).catch((e: Error) => {
    throw new Error(`${e.message}\nlast look: ${lastLook[0]}`);
  });
  expect(await game(a, (g) => (g as unknown as Debug).wanted?.stars ?? 0)).toBeGreaterThan(0);
  await cdpB.send('Page.setWebLifecycleState', { state: 'active' });
  await game(a, (g) => g.press('Mouse0', false));
  // Where the civilian fell (the body stays 20 s), for the walk to the bag below.
  const corpse = await a.evaluate((id) => {
    const body = (window as unknown as { __game: Debug }).__game.peds.find((q) => q.id === id);
    return body ? { x: body.x, z: body.z } : { x: 6.5, z: 30 };
  }, target);
  // An officer turns up, and the other player sees the same one.
  const officers = (page: Page) => game(page, (g) => (g as unknown as Debug).peds.filter((q) => q.look >= 128 && q.id >= 0xf000 && q.health > 0).map((q) => q.id));
  await expect.poll(async () => (await officers(a)).length, { timeout: 10_000 }).toBeGreaterThan(0).catch(async (e: Error) => {
    // Every officer A knows of, living or not (A's rounds can land on one that walks into the line of fire), and the
    // cars: officers can arrive in a cruiser.
    const seen = await game(a, (g) => JSON.stringify({ me: g.self && [g.self.x, g.self.z], wanted: (g as unknown as Debug).wanted, officers: (g as unknown as Debug).peds.filter((q) => q.look >= 128 && q.id >= 0xf000).map((q) => [q.id, q.x, q.z, q.health]), cars: (g as unknown as { vehicles: { id: number; x: number; z: number; police?: boolean }[] }).vehicles.filter((v) => v.police).map((v) => [v.id, v.x, v.z]) }));
    throw new Error(`${e.message}\n${seen}`);
  });
  // What A's side looked like through the wait, once a second: if the officers are gone by the end, this shows
  // whether A's star lapsed, A died, or the officers fell.
  const timeline: string[] = [];
  const sample = async () => {
    timeline.push(await game(a, (g) => {
      const G = g as unknown as Debug & { self: { x: number; z: number; health?: number; down?: boolean; vehicle?: number } | null; health: number; vehicles: { id: number; x: number; z: number; police?: boolean; speed: number }[] };
      const me = G.self;
      const cops = G.peds.filter((q) => q.look >= 128 && q.id >= 0xf000).map((q) => [q.id, Math.round(q.x), Math.round(q.z), q.health]);
      const cars = G.vehicles.filter((v) => v.police).map((v) => [v.id, Math.round(v.x), Math.round(v.z), Math.round(v.speed)]);
      return JSON.stringify({ t: Math.round(performance.now() / 100) / 10, me: me && [Math.round(me.x), Math.round(me.z), G.health, me.down ?? false], wanted: G.wanted, cops, cars });
    }).catch((e: Error) => `sample failed: ${e.message}`));
  };
  const sampler = setInterval(() => void sample(), 1000);
  await sample();
  try {
    // Both see the same officer: any one A sees (the first can fall or be replaced, so not just the one A saw first).
    let both = '';
    await expect.poll(async () => {
      const [mine, theirs] = await Promise.all([officers(a), officers(b)]);
      both = JSON.stringify({ a: mine, b: theirs, wanted: await game(a, (g) => (g as unknown as Debug).wanted) });
      return mine.some((id) => theirs.includes(id));
    }, { timeout: 20_000 }).toBe(true).catch((e: Error) => {
      throw new Error(`${e.message}\n${both}\nA's side, once a second:\n${timeline.join('\n')}`);
    });
  } finally {
    clearInterval(sampler);
  }
  // The pedestrian dropped a bag of cash that both players see; walking over it puts it in the wallet.
  type Bags = { drops: { id: number; x: number; z: number }[]; cash: number };
  // Stand the police down (P) so the officers stop shooting at A on the way to the bag.
  await game(a, (g) => g.press('KeyP', true));
  await a.waitForTimeout(100);
  await game(a, (g) => g.press('KeyP', false));
  const where = () => game(a, (g) => JSON.stringify({ me: g.self, drops: (g as unknown as Bags).drops, dead: (g as unknown as Debug).peds.filter((q) => q.health <= 0) }));
  // Until the bag is in view, sprint towards where the body fell.
  await expect.poll(() => a.evaluate((to) => {
    const g = (window as unknown as { __game: Debug & Bags }).__game;
    const me = g.self!;
    const seen = g.drops.length > 0;
    const far = !seen && to && Math.hypot(to.x - me.x, to.z - me.z) > 30;
    if (far) g.setYaw(Math.atan2(-(to.x - me.x), -(to.z - me.z)));
    g.press('ShiftLeft', !!far);
    g.press('KeyW', !!far);
    return seen;
  }, corpse), { timeout: 20_000, intervals: [100], message: 'no bag in view' }).toBe(true).catch(async (e: Error) => {
    throw new Error(`${e.message}\nbody: ${JSON.stringify(corpse)}\n${await where()}`);
  });
  const { id: bag, x: bagX, z: bagZ } = (await game(a, (g) => (g as unknown as Bags).drops[0]))!;
  // B sees the same bag (walking towards it if it fell beyond B's 60 m too).
  await expect.poll(() => b.evaluate(([id, x, z]) => {
    const g = (window as unknown as { __game: Debug & Bags }).__game;
    const me = g.self!;
    const seen = g.drops.some((d) => d.id === id);
    const far = !seen && Math.hypot(x! - me.x, z! - me.z) > 30;
    if (far) g.setYaw(Math.atan2(-(x! - me.x), -(z! - me.z)));
    g.press('ShiftLeft', far);
    g.press('KeyW', far);
    return seen;
  }, [bag, bagX, bagZ]), { timeout: 20_000, intervals: [100] }).toBe(true);
  const before = await game(a, (g) => (g as unknown as Bags).cash);
  // Sprint over, walking the last few metres.
  // What A saw on the last few steps, for the failure message.
  const trail: string[] = [];
  await expect.poll(async () => {
    trail.push(await a.evaluate(([id, x, z]) => {
      const g = (window as unknown as { __game: Debug & Bags & { health: number } }).__game;
      const me = g.self! as { x: number; z: number; down?: boolean; vehicle?: number };
      const d = g.drops.find((q) => q.id === id);
      // Whatever is closest, for the failure message: a car stopped for A, or a pedestrian, can stand in the way.
      const cars = (g as unknown as { vehicles: { id: number; x: number; z: number }[] }).vehicles;
      const nearest = <T extends { id: number; x: number; z: number }>(list: T[]) => list.map((q) => [q.id, Math.round(Math.hypot(q.x - me.x, q.z - me.z) * 10) / 10] as const).sort((m, n) => m[1] - n[1])[0];
      const state = JSON.stringify({ t: Date.now() % 100000, me: [me.x, me.z, g.health, me.down ?? false, me.vehicle ?? 0], bag: d ? [d.x, d.z] : null, cash: g.cash, wanted: g.wanted?.phase, car: nearest(cars), ped: nearest(g.peds) });
      // Out of A's 60 m view, head for where it lay: A can be shot dead by the officers before P stands them down
      // and respawn far off (#96's run: A back at the spawn, 68 m from the bag, standing still for 30 s).
      const to = d ?? { x: x!, z: z! };
      let yaw = Math.atan2(-(to.x - me.x), -(to.z - me.z));
      // Stuck: held W and hasn't moved since the last look (#89: A stood at (3.7, 48.5) for 7 s, 12 m from the bag on
      // avenue 0, against something; a car that stops for a player in front of it waits for them to move). Walk off
      // at 70 degrees, alternating sides each time, until 3 m clear of where A stuck, then steer for the bag again.
      const w = window as unknown as { __unstick?: { last: [number, number]; from?: [number, number]; side: number } };
      // NaN to start: W only goes down on this first look, so not having moved yet says nothing.
      const u = (w.__unstick ??= { last: [NaN, NaN], side: 1 });
      if (Math.hypot(me.x - u.last[0], me.z - u.last[1]) < 0.05 && Math.hypot(to.x - me.x, to.z - me.z) > 1) {
        // Stuck again on the detour: try the other side from here.
        u.from = [me.x, me.z];
        u.side = -u.side;
      }
      if (u.from && Math.hypot(me.x - u.from[0], me.z - u.from[1]) > 3) u.from = undefined;
      if (u.from) yaw += u.side * (70 * Math.PI) / 180;
      u.last = [me.x, me.z];
      g.setYaw(yaw);
      g.press('ShiftLeft', Math.hypot(to.x - me.x, to.z - me.z) > 4);
      g.press('KeyW', true);
      return state;
    }, [bag, bagX, bagZ]));
    if (trail.length > 6) trail.shift();
    return game(a, (g) => (g as unknown as Bags).cash);
  }, { timeout: 30_000, intervals: [100] }).toBeGreaterThanOrEqual(before + 12).catch(async (e: Error) => {
    const others = await game(b, (g) => ({ self: g.self, drops: (g as unknown as Bags).drops }));
    throw new Error(`${e.message}\nA's last steps: ${trail.join(' ')}\nB: ${JSON.stringify(others)}`);
  });
  await game(a, (g) => g.press('KeyW', false));
  await game(a, (g) => g.press('ShiftLeft', false));
  await expect.poll(() => b.evaluate((id) => (window as unknown as { __game: Bags }).__game.drops.some((d) => d.id === id), bag), { timeout: 5_000 }).toBe(false);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

// Runs last: it drives the Cheetah away up the avenue.
test('a player gets into the Cheetah and the other player sees it drive off', async ({ browser }) => {
  // Two joins (the first on a cold shard compiles the client), up to 45 s for a wreck to clear, a walk of up to 45 s
  // and a 15 s drive: together they run past the default 60 s.
  test.setTimeout(180_000);
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const errors: string[] = [];
  for (const page of [a, b]) page.on('pageerror', (e) => errors.push(e.message));
  // On a server of its own with no traffic, people or dogs: this is A's drive, not the shared server's streets. There
  // the server's car launched, crept 0.25 m with its wheels spinning and stuck there at 1.92 m/s, twice (CI on PRs 115
  // and 124), held by something A's prediction doesn't have (the server's traffic, people and dogs), while A's own copy
  // of the car drove away.
  const server = await startOwnServer({ TRAFFIC: '0', PEDS: '0', DOGS: '0', MARINE: '0' });
  await Promise.all([join(a, server, 90_000), join(b, server, 90_000)]);

  // Walk A to the car, parked behind the spawn (back from its wreck by now; wait if not).
  type Car = { id: number; x: number; z: number; yaw: number; wrecked: boolean };
  const cheetah = () => game(b, (g) => (g as unknown as { vehicles: Car[] }).vehicles.find((v) => v.id === 1));
  await expect.poll(async () => (await cheetah())?.wrecked, { timeout: 45_000 }).toBe(false);
  const car = (await cheetah())!;
  const self = (await game(a, (g) => g.self))!;
  // The players join in spawn slots 1.2 m apart along the sidewalk, and the car is parked a few metres down that line:
  // B can stand between A and the car, and A pressed into B's back 4.2 m short of it until the walk timed out (CI). If
  // B is within reach of A's way to the car, B steps aside, square to that way, on the side B is already on.
  {
    const q = (await game(b, (g) => g.self))!;
    const [wx, wz] = [car.x - self.x, car.z - self.z];
    const len = Math.hypot(wx, wz) || 1;
    const [ux, uz] = [wx / len, wz / len];
    const along = (q.x - self.x) * ux + (q.z - self.z) * uz;
    const side = (q.x - self.x) * -uz + (q.z - self.z) * ux;
    if (along > -1 && along < len + 3 && Math.abs(side) < 2) {
      const s = side >= 0 ? 1 : -1;
      await b.evaluate(([x, z]) => {
        const g = (window as unknown as { __game: { setYaw(y: number): void; press(code: string, down: boolean): void } }).__game;
        g.setYaw(Math.atan2(-x!, -z!));
        g.press('KeyW', true);
      }, [-uz * s, ux * s]);
      await expect.poll(async () => {
        const r = (await game(b, (g) => g.self))!;
        return Math.abs((r.x - self.x) * -uz + (r.z - self.z) * ux);
      }, { timeout: 15_000, intervals: [200], message: 'B never stepped out of A\'s way to the car' }).toBeGreaterThan(2.5);
      await game(b, (g) => g.press('KeyW', false));
    }
  }
  await a.evaluate(([dx, dz]) => {
    const g = (window as unknown as { __game: { setYaw?: (y: number) => void } }).__game;
    g.setYaw?.(Math.atan2(-dx!, -dz!));
  }, [car.x - self.x, car.z - self.z]);
  await game(a, (g) => g.press('KeyW', true));
  // Re-aim at the car while walking, so we round the car's corner instead of pushing into it. The car is wherever
  // earlier tests on this shard's server left it (traffic can shunt it tens of metres up the road), and walking
  // (1.6 m/s) covers only 32 m in 20 s, so sprint until close and steer at where it is now (it was found 64 m off once).
  // Walk until there, for as long as A keeps closing in: a slow runner (frames and inputs at half speed, CI) took
  // over 32 s for a 49 m walk while still closing at a jog. Fail only once 15 s pass with no metre gained.
  const stall = 15_000;
  let best = Infinity;
  let bestAt = Date.now();
  for (;;) {
    const s = (await game(a, (g) => g.self))!;
    const c = (await cheetah()) ?? car;
    const d = Math.hypot(s.x - c.x, s.z - c.z);
    // Close enough is when Use would board the Cheetah. Within 4 m of it, a longer traffic car stopped alongside can be
    // the nearer by boarding reach (bumper distance), and Use started a carjack on that car instead (CI on PR 125: a
    // car 3 m off beside the Cheetah 2.5 m off, never boarded), so keep walking in until the Cheetah is the one.
    if (d < 4 && (await game(a, (g) => (g as unknown as { boardable: number }).boardable)) === c.id) break;
    if (d < best - 1) [best, bestAt] = [d, Date.now()];
    if (Date.now() - bestAt > stall) throw new Error(`A never reached the Cheetah (no closer for ${stall / 1000} s)\n${JSON.stringify({ me: s, car: c })}`);
    // On-foot momentum (#230) carves a sprint's turns wide: sprinting to within 6 m left A circling the car at 4.6 m on
    // a slow runner. Sprint only while far off, and take the last few metres at a walk (Alt).
    await a.evaluate(([dx, dz, far, near]) => {
      const g = (window as unknown as { __game: { setYaw(y: number): void; press(code: string, down: boolean): void } }).__game;
      g.setYaw(Math.atan2(-dx!, -dz!));
      g.press('ShiftLeft', far === 1);
      g.press('AltLeft', near === 1);
    }, [c.x - s.x, c.z - s.z, d > 14 ? 1 : 0, d < 7 ? 1 : 0]);
    await a.waitForTimeout(200);
  }
  await game(a, (g) => g.press('KeyW', false));
  await game(a, (g) => g.press('ShiftLeft', false));
  await game(a, (g) => g.press('AltLeft', false));
  const parked = (await cheetah())!;

  // B stands at the spawn, and the Cheetah is wherever traffic shunted it: turned toward the spawn, it drove into B,
  // shoved B ahead of it at walking pace and lost its momentum to B every tick (CI: 2 m in 15 s, wheels spinning, B
  // 2.6 m ahead). If B is in the car's path, B steps out of it to the side B is already on before A drives.
  //
  // Traffic can also leave the Cheetah in a lane right behind a car waiting at the light (CI on PR 123: a stopped car 3 m
  // ahead, A's wheels spinning, 0.25 m in 15 s). A drives off whichever way, forward or in reverse, has more road
  // clear of other cars in its lane.
  const room = async (dir: 1 | -1): Promise<number> => {
    const cars = (await game(a, (g) => (g as unknown as { vehicles: Car[] }).vehicles))!;
    const [ux, uz] = [-Math.sin(parked.yaw) * dir, -Math.cos(parked.yaw) * dir];
    let clear = 40;
    for (const v of cars) {
      if (v.id === parked.id) continue;
      const along = (v.x - parked.x) * ux + (v.z - parked.z) * uz;
      const across = (v.x - parked.x) * -uz + (v.z - parked.z) * ux;
      if (along > 0 && Math.abs(across) < 2.6) clear = Math.min(clear, along);
    }
    return clear;
  };
  const drive: 1 | -1 = (await room(1)) >= Math.min(20, await room(-1)) ? 1 : -1;
  const bSelf = (await game(b, (g) => g.self))!;
  const fx = -Math.sin(parked.yaw) * drive;
  const fz = -Math.cos(parked.yaw) * drive;
  const ahead = (bSelf.x - parked.x) * fx + (bSelf.z - parked.z) * fz;
  const side = (bSelf.x - parked.x) * -fz + (bSelf.z - parked.z) * fx;
  if (ahead > -3 && ahead < 30 && Math.abs(side) < 3) {
    const s = side >= 0 ? 1 : -1;
    const [dx, dz] = [-fz * s, fx * s];
    await b.evaluate(([x, z]) => {
      const g = (window as unknown as { __game: { setYaw(y: number): void; press(code: string, down: boolean): void } }).__game;
      g.setYaw(Math.atan2(-x!, -z!));
      g.press('KeyW', true);
    }, [dx, dz]);
    await expect.poll(async () => {
      const q = (await game(b, (g) => g.self))!;
      return Math.abs((q.x - parked.x) * -fz + (q.z - parked.z) * fx);
    }, { timeout: 15_000, intervals: [200], message: 'B never stepped out of the car\'s path' }).toBeGreaterThan(3.5);
    await game(b, (g) => g.press('KeyW', false));
  }

  await game(a, (g) => g.press('KeyE', true));
  await a.waitForTimeout(100);
  await game(a, (g) => g.press('KeyE', false));
  // The press goes out with A's next frame and comes back in a snapshot: on a loaded runner (SwiftShader frames, a
  // stalled server tick) that round trip ran past expect.poll's default 5 s (CI on PR 85), so wait as the walk does.
  await expect.poll(() => game(a, (g) => (g as unknown as { driving: number }).driving), { timeout: 15_000 }).toBe(1).catch(async (e: Error) => {
    const dbg = await game(a, (g) => {
      const G = g as unknown as { driving: number; self: { x: number; z: number; vehicle: number }; vehicles: { id: number; x: number; z: number; driver: number; wrecked: boolean }[] };
      const me = G.self;
      return JSON.stringify({ driving: G.driving, me: [me.x, me.z, me.vehicle], cars: G.vehicles.filter((v) => Math.hypot(v.x - me.x, v.z - me.z) < 10).map((v) => [v.id, v.x, v.z, v.driver, v.wrecked]) });
    });
    throw new Error(`${e.message}\nparked ${JSON.stringify(parked)}\n${dbg}`);
  });

  // Hold the throttle (or reverse) until A's own car has gone 12 m (a launch is traction-limited, about
  // 8 m/s², and a slow headless runner steps fewer ticks per wall-clock second).
  const pedal = drive === 1 ? 'KeyW' : 'KeyS';
  const press = (down: boolean) => a.evaluate(([key, d]) => (window as unknown as { __game: { press(code: string, down: boolean): void } }).__game.press(key as string, d as boolean), [pedal, down] as const);
  await press(true);
  await expect.poll(async () => {
    const s = (await game(a, (g) => g.self))!;
    return Math.hypot(s.x - parked.x, s.z - parked.z);
  }, { timeout: 15_000, intervals: [200] }).toBeGreaterThan(12).catch(async (e: Error) => {
    // Where the car stopped and what was round it: a CI run stalled at 10.7 m with nothing to show why.
    type Near = { id: number; x: number; z: number; speed?: number; health?: number };
    const dbg = await game(a, (g) => {
      const G = g as unknown as { self: { x: number; z: number; vehicle: number }; vehicles: Near[]; remotes: Near[]; peds: Near[] };
      const me = G.self;
      const close = (o: Near) => Math.hypot(o.x - me.x, o.z - me.z) < 15;
      return JSON.stringify({ me: [me.x, me.z, me.vehicle], car: G.vehicles.find((v) => v.id === 1), cars: G.vehicles.filter((o) => o.id !== 1 && close(o)).map((o) => [o.id, o.x, o.z, o.speed]), remotes: G.remotes.filter(close), peds: G.peds.filter(close).map((q) => [q.id, q.x, q.z, q.health]) });
    });
    throw new Error(`${e.message}\nparked ${JSON.stringify(parked)}\n${dbg}`);
  });
  await press(false);

  // B sees the car well away from where it was parked, in the snapshots B has received rather than what B last drew: a
  // busy runner's page can draw nothing for seconds and take its snapshots seconds late, so A's predicted 12 m showed
  // as 0 m on B for the default 5 s (CI). The server is sent it at once; B has it within a few seconds however slow.
  // Read the newest snapshot as received, not what B samples to draw: a B knocked down by the launch (CI on PR 115) had
  // its kill cam hold the drawn snapshots, and B's sampled Cheetah stayed frozen mid-launch while A drove 100 m off.
  type Received = { snapshotTick: number; vehiclesReceived: (Car & { fuel: number })[] };
  const cheetahB = () => b.evaluate(() => (window as unknown as { __game: Received }).__game.vehiclesReceived.find((v) => v.id === 1)!);
  // (A slow runner's B showed the car still parked after 20 s, CI on PR 87: 45 s, and say what B had received.)
  const tickB0 = await b.evaluate(() => (window as unknown as { __game: Received }).__game.snapshotTick);
  await expect.poll(async () => {
    const v = await cheetahB();
    return Math.hypot(v.x - parked.x, v.z - parked.z);
  }, { timeout: 45_000, intervals: [250] }).toBeGreaterThan(8).catch(async (e: Error) => {
    const tickB = await b.evaluate(() => (window as unknown as { __game: Received }).__game.snapshotTick);
    const me = (await game(a, (g) => g.self as { x: number; z: number; vehicle?: number }))!;
    const bNow = await game(b, (g) => g.self);
    throw new Error(`${e.message}\nB's snapshot tick ${tickB0} -> ${tickB}; A at ${me.x.toFixed(1)},${me.z.toFixed(1)} in vehicle ${me.vehicle}; B ${JSON.stringify(bNow)}; B's car ${JSON.stringify(await cheetahB())}; parked ${JSON.stringify(parked)}`);
  });
  // Driving burned fuel: A's predicted tank and the one B is sent agree within a tenth or two.
  const fuelA = (await game(a, (g) => (g as unknown as { fuel: number | null }).fuel))!;
  expect(fuelA).toBeLessThan(100);
  const fuelB = (await cheetahB()).fuel;
  expect(fuelB).toBeLessThan(100);
  expect(Math.abs(fuelA - fuelB)).toBeLessThan(0.3);

  // A looks back over the boot and lets go: the camera stays looking back, with no snap behind the car. Measure against
  // the car A drives (its predicted pose, which the camera turns with), not the interpolated one 100 ms behind it: the
  // car can still be turning as it rolls to a stop, and that lag alone read as a 0.4 rad drift on a slow runner.
  type Look = { yaw: number; setYaw(y: number): void; visual: { yaw: number } | null };
  const offset = () => game(a, (g) => {
    const l = g as unknown as Look;
    const yaw = l.visual!.yaw;
    return Math.atan2(Math.sin(l.yaw - yaw), Math.cos(l.yaw - yaw));
  });
  const carYaw = () => game(a, (g) => (g as unknown as Look).visual!.yaw);
  await game(a, (g) => {
    const l = g as unknown as Look;
    l.setYaw(l.visual!.yaw + Math.PI);
  });
  const yawBefore = await carYaw();
  await a.waitForTimeout(2500);
  const look = await offset();
  expect(Math.abs(look), `camera offset from the car; the car turned ${((await carYaw()) - yawBefore).toFixed(2)} rad meanwhile`).toBeGreaterThan(Math.PI - 0.3);
  expect(errors).toEqual([]);
  await a.context().close();
  await b.context().close();
});

test('two players with different looks each see the other’s chosen body', async ({ browser }) => {
  // Two joins of up to 45 s each (join above) and the checks after them.
  test.setTimeout(150_000);
  const a = await (await browser.newContext()).newPage();
  const other = await browser.browserType().launch();
  const b = await (await other.newContext()).newPage();
  // Bodies 1 (a man, the male clip set) and 4 (a woman) of PLAYER_BODIES.
  const idA = await join(a, undefined, 45_000, '&look=1');
  // B's browser is a fresh launch: its first page loads cold (on a slow runner it had 1 snapshot after 30 s, CI).
  const idB = await join(b, undefined, 60_000, '&look=4');
  type Bodies = { bodies(): { id: number; look: number; model: string | null }[] };
  const seen = (page: Page) => game(page, (g) => (g as unknown as Bodies).bodies());
  for (const page of [a, b]) {
    await expect.poll(async () => (await seen(page)).map((x) => [x.id, x.look]).sort((p, q) => p[0]! - q[0]!), { timeout: 20_000 }).toEqual([[idA, 1], [idB, 4]].sort((p, q) => p[0]! - q[0]!));
  }
  // With the asset build each avatar wears its look's model (a dev capsule has none).
  const models = (await seen(a)).map((x) => x.model);
  if (models.some((m) => m !== null)) {
    await expect.poll(async () => Object.fromEntries((await seen(b)).map((x) => [x.id, x.model])), { timeout: 30_000 }).toEqual({ [idA]: 'characters/civilian-2', [idB]: 'characters/civilian-5' });
  }
  // Close the pages first so both sockets close cleanly (a killed browser's player would wait out the reconnect grace).
  await a.context().close();
  await b.context().close();
  await other.close();
});
