import { expect, test, type Page } from './fixtures';

interface Animal {
  id: number;
  species: number;
  x: number;
  y: number;
  z: number;
}

const animals = (page: Page) => page.evaluate(() => ((window as unknown as { __game: { marine: Animal[] } }).__game.marine ?? []).map((a) => ({ id: a.id, species: a.species, x: a.x, y: a.y, z: a.z })));
/** The animals as one page would draw them at server tick `tick`: both pages are asked about the same tick. */
const sampleAt = (page: Page, tick: number) => page.evaluate((t) => (window as unknown as { __game: { marineAt(t: number): Animal[] } }).__game.marineAt(t), tick);

async function join(page: Page): Promise<void> {
  await page.goto('http://127.0.0.1:5173/?play&quality=low');
  await expect.poll(() => page.evaluate(() => (window as unknown as { __game?: { snapshots: number } }).__game?.snapshots ?? 0), { timeout: 30_000 }).toBeGreaterThan(2);
}

test('two players see the same sea life in the same places', async ({ browser }) => {
  const contexts = [await browser.newContext(), await browser.newContext()];
  const [a, b] = await Promise.all(contexts.map((c) => c.newPage()));
  const errors: string[] = [];
  for (const page of [a!, b!]) page.on('pageerror', (e) => errors.push(e.message));
  await Promise.all([join(a!), join(b!)]);
  // Both spawn on the mainland, within sending range of the same animals (the manatees by its seawalls at least).
  await expect.poll(async () => (await animals(a!)).length, { timeout: 20_000 }).toBeGreaterThan(0);
  await expect.poll(async () => (await animals(b!)).length, { timeout: 20_000 }).toBeGreaterThan(0);
  // On a busy runner one page can lag the other by many ticks, and each holds only about two seconds of snapshots, which
  // evict while the test asks: comparing at the older page's last drawn tick sampled a frame the other page had already
  // dropped (a manatee 1.5 to 2 m off). So both pages freeze their snapshots first, and are compared at a tick both hold.
  const spans = await Promise.all([a!, b!].map((p) => p.evaluate(() => (window as unknown as { __game: { holdSnapshots(): { oldest: number; latest: number } } }).__game.holdSnapshots())));
  const [lo, hi] = [Math.max(spans[0]!.oldest, spans[1]!.oldest), Math.min(spans[0]!.latest, spans[1]!.latest)];
  expect(hi, `snapshot spans ${JSON.stringify(spans)}`).toBeGreaterThan(lo);
  const tick = Math.floor((lo + hi) / 2);
  const [seenA, seenB] = await Promise.all([sampleAt(a!, tick), sampleAt(b!, tick)]);
  await Promise.all([a!, b!].map((p) => p.evaluate(() => (window as unknown as { __game: { releaseSnapshots(): void } }).__game.releaseSnapshots())));
  const shared = seenA.filter((x) => seenB.some((y) => y.id === x.id));
  expect(shared.length).toBeGreaterThan(0);
  for (const x of shared) {
    const y = seenB.find((o) => o.id === x.id)!;
    expect(y.species).toBe(x.species);
    // At the same tick the slowest swimmers (manatees) agree to well under 1.5 m.
    if (x.species === 2) expect(Math.hypot(x.x - y.x, x.z - y.z), `at tick ${tick}`).toBeLessThan(1.5);
  }
  expect(errors).toEqual([]);
  await Promise.all(contexts.map((c) => c.close()));
});
