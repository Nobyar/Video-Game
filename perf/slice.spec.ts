import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test, type CDPSession, type Page } from '@playwright/test';

/**
 * The slice's client budgets (docs/PLAN.md, Budgets): first download, draw calls, triangles and
 * texture memory per tier, and no growth in JS heap or GPU resources over a soak that includes
 * a car crash, a collapse and debris. Frame time is reported, not gated: CI renders with
 * SwiftShader on the CPU, so its frame time says nothing about a laptop GPU.
 */
const ORIGIN = 'http://127.0.0.1:8788';
const MB = 1e6;
const BUDGETS = {
  medium: { drawCalls: 800, triangles: 3_000_000, textureMb: 600 },
  low: { drawCalls: 300, triangles: 800_000, textureMb: 250 },
} as const;
const FIRST_DOWNLOAD_MB = 15;
/**
 * Screenshot cameras ([x, y, z, targetX, targetY, targetZ]) out on the water and up in the air, where the whole bay is in
 * view, and on Lantern Point's streets. Each looks at a point 25 m ahead, where a player would stand: cells stream and the sun's shadow box centres there.
 * Low read 1.2M triangles at the north drop-off before detail ranges (small-cull.ts addRange).
 */
const VIEWS = {
  'the bay off the city': [-30, 3, -100, -22, 2, -76],
  'the north drop-off': [-60, 2, -600, -60, 1, -575],
  'a jetpack over the spawn': [10, 62, 40, 5, 56, 18],
  'a helicopter over the bay': [-100, 150, -200, -85, 141, -182],
  // At street level on Lantern Point, among the mansions, palms, park beds and the marina: Low read 1.1-1.9M here
  // (Palazzo Mare's interior drawn from the street, every park plant and dock cleat in one draw, cruisers at full LOD).
  'Lantern Point: Palazzo Mare from the south street': [31, 3, -500, 31, 2, -476],
  'Lantern Point: the east avenue by Palazzo Mare': [49, 3, -500, 49, 2, -470],
  'Lantern Point: the middle street looking east': [-10, 3, -437, 15, 2, -437],
  'Lantern Point: Casa Luma from the north street': [-43, 3, -375, -43, 2, -400],
  'Lantern Point: the marina spine': [70, 3, -440, 82, 2, -460],
  'Lantern Point: the west avenue': [-49, 3, -380, -49, 2, -410],
} as const;
/** Heap may settle a little (caches, JIT); a leak grows with every chunk and lap. */
const HEAP_GROWTH_MB = 5;

interface RenderInfo {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  texturesSize: number;
  renderTargets: number;
  programs: number;
}

const results: Record<string, unknown> = {};
const game = <T>(page: Page, body: string) => page.evaluate(`(() => { const g = window.__game; ${body} })()`) as Promise<T>;

async function open(page: Page, tier: 'low' | 'medium'): Promise<{ cdp: CDPSession; bytes: () => number; loadMs: number }> {
  const cdp = await page.context().newCDPSession(page);
  let bytes = 0;
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  cdp.on('Network.loadingFinished', (e: { encodedDataLength: number }) => { bytes += e.encodedDataLength; });
  const started = Date.now();
  // Pinned to full night: the room's clock would otherwise put each run at a different hour, and night is the costly
  // end of the day (lamp lights, light pools, headlights).
  await page.goto(`${ORIGIN}/?play&quality=${tier}&time=21.5`);
  await expect.poll(() => game<number>(page, 'return g?.snapshots ?? 0'), { timeout: 60_000 }).toBeGreaterThan(2);
  expect(await game<boolean>(page, 'return g.assets')).toBe(true);
  // Buildings must come from the kit, never the grey-box fallback.
  expect(await game<boolean>(page, 'return g.kit'), 'buildings drawn from the kit').toBe(true);
  // Let late loads (textures, clips) land before counting.
  await page.waitForTimeout(3000);
  return { cdp, bytes: () => bytes, loadMs: Date.now() - started };
}

/**
 * Waits for what loads in the background after the first frames: the street furniture (started now rather than after eight
 * seconds of play, a minute or more of SwiftShader frames on CI), and the
 * pedestrian and officer cast with the sidearm (each drawn once far under the world for two frames). Then loads every
 * car style the tier carries (normally each on first sight) and waits for their out-of-sight warm-up frames. Counted
 * before these land, Low read ~190 draws; after, ~270: whether a run's sample fell before or after them decided it.
 * Returns the bytes downloaded before the car styles, which a player wouldn't have fetched yet.
 */
async function settle(page: Page, bytes: () => number): Promise<number> {
  await game(page, 'g.loadFurniture()');
  await expect.poll(() => game<boolean>(page, 'return g.props.furnitureReady'), { timeout: 120_000 }).toBe(true);
  await expect.poll(() => game<boolean>(page, 'return g.pedsWarm'), { timeout: 180_000 }).toBe(true);
  const before = bytes();
  await game(page, 'g.loadCarStyles()');
  await expect.poll(() => game<boolean>(page, 'return g.carRoofs.every((f) => f.onGpu)'), { timeout: 120_000 }).toBe(true);
  return before;
}

/** The worst frame's counts over a short window, since shadow and post passes vary by frame. */
async function worstFrame(page: Page, ms = 1500): Promise<RenderInfo> {
  return page.evaluate(async (ms) => {
    const g = (window as unknown as { __game: { renderInfo(): RenderInfo } }).__game;
    let worst = g.renderInfo();
    const end = performance.now() + ms;
    while (performance.now() < end) {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      const i = g.renderInfo();
      if (i.drawCalls > worst.drawCalls) worst = { ...i, triangles: Math.max(i.triangles, worst.triangles) };
      else worst = { ...worst, triangles: Math.max(i.triangles, worst.triangles) };
    }
    return worst;
  }, ms);
}

/**
 * Draws in one frame by top-level scene group, split into the view and shadow passes, so a report
 * can say where draws went (perf/draw-report.mjs). Counts each render item as three issues it.
 */
async function drawGroups(page: Page): Promise<Record<string, { main: number; shadow: number; triangles: number }>> {
  return page.evaluate(async () => {
    type Geo = { index: { count: number } | null; attributes: { position?: { count: number } }; drawRange: { start: number; count: number } };
    type Obj = { name: string; type: string; parent: Obj | null; isMesh?: boolean; geometry?: Geo; count?: number; onBeforeRender: (...a: unknown[]) => void };
    const scene = (window as unknown as { __game: { scene: Obj & { traverse(f: (o: Obj) => void): void } } }).__game.scene;
    let proto: Record<string, unknown> | null = null;
    scene.traverse((o) => {
      if (proto || !o.isMesh) return;
      let p = Object.getPrototypeOf(o) as Record<string, unknown> | null;
      while (p && !Object.prototype.hasOwnProperty.call(p, 'onBeforeRender')) p = Object.getPrototypeOf(p) as Record<string, unknown> | null;
      proto = p;
    });
    const counts: Record<string, { main: number; shadow: number; triangles: number }> = {};
    if (!proto) return counts;
    const topOf = (o: Obj): Obj => {
      let top = o;
      while (top.parent && top.parent !== scene) top = top.parent;
      return top;
    };
    const hooked = proto as { onBeforeRender: (...a: unknown[]) => void };
    const original = hooked.onBeforeRender;
    let on = false;
    hooked.onBeforeRender = function (this: Obj, _r: unknown, _s: unknown, camera: { isOrthographicCamera?: boolean }) {
      if (!on) return;
      const top = topOf(this);
      const key = top.name || top.type;
      const c = (counts[key] ??= { main: 0, shadow: 0, triangles: 0 });
      // The sun's shadow camera is the only orthographic one in the world.
      if (camera.isOrthographicCamera) c.shadow++;
      else {
        c.main++;
        // What this draw submits: the index (or vertices) inside its draw range, times the instances.
        const g = this.geometry;
        if (g) c.triangles += Math.round((Math.min(g.drawRange.count, (g.index?.count ?? g.attributes.position?.count ?? 0) - g.drawRange.start) / 3) * (this.count ?? 1));
      }
    };
    try {
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      on = true;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      on = false;
    } finally {
      hooked.onBeforeRender = original;
    }
    return counts;
  });
}

/**
 * {@link worstFrame}, and the draws of its heaviest frame (by triangles) by top-level scene group, every render counted
 * (offscreen ones too, under their own scene's top object): what was in that frame when a count jumps between runs.
 */
async function worstFrameByGroup(page: Page, ms = 1500): Promise<{ info: RenderInfo; groups: Record<string, { draws: number; triangles: number }> }> {
  return page.evaluate(async (ms) => {
    type Geo = { index: { count: number } | null; attributes: { position?: { count: number } }; drawRange: { start: number; count: number } };
    type Obj = { name: string; type: string; parent: Obj | null; isMesh?: boolean; geometry?: Geo; count?: number };
    const g = (window as unknown as { __game: { renderInfo(): RenderInfo; scene: Obj & { traverse(f: (o: Obj) => void): void } } }).__game;
    const scene = g.scene;
    let proto: Record<string, unknown> | null = null;
    scene.traverse((o) => {
      if (proto || !o.isMesh) return;
      let p = Object.getPrototypeOf(o) as Record<string, unknown> | null;
      while (p && !Object.prototype.hasOwnProperty.call(p, 'onBeforeRender')) p = Object.getPrototypeOf(p) as Record<string, unknown> | null;
      proto = p;
    });
    let frame: Record<string, { draws: number; triangles: number }> = {};
    let heaviest: Record<string, { draws: number; triangles: number }> = {};
    let heaviestTriangles = -1;
    const hooked = proto as { onBeforeRender: (...a: unknown[]) => void } | null;
    const original = hooked?.onBeforeRender;
    if (hooked) {
      const topOf = (o: Obj): Obj => {
        let top = o;
        while (top.parent && top.parent !== scene) top = top.parent;
        return top;
      };
      hooked.onBeforeRender = function (this: Obj) {
        const top = topOf(this);
        const c = (frame[top.parent === scene ? top.name || top.type : `offscreen:${top.name || top.type}`] ??= { draws: 0, triangles: 0 });
        c.draws++;
        const geo = this.geometry;
        if (geo) c.triangles += Math.round((Math.min(geo.drawRange.count, (geo.index?.count ?? geo.attributes.position?.count ?? 0) - geo.drawRange.start) / 3) * (this.count ?? 1));
      };
    }
    let worst = g.renderInfo();
    try {
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      frame = {};
      const end = performance.now() + ms;
      while (performance.now() < end) {
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
        const i = g.renderInfo();
        if (i.triangles > heaviestTriangles) {
          heaviestTriangles = i.triangles;
          heaviest = frame;
        }
        frame = {};
        if (i.drawCalls > worst.drawCalls) worst = { ...i, triangles: Math.max(i.triangles, worst.triangles) };
        else worst = { ...worst, triangles: Math.max(i.triangles, worst.triangles) };
      }
    } finally {
      if (hooked) hooked.onBeforeRender = original!;
    }
    return { info: worst, groups: heaviest };
  }, ms);
}

async function frameTimes(page: Page, ms = 4000): Promise<{ p50: number; p95: number; fps: number }> {
  return page.evaluate(async (ms) => {
    const deltas: number[] = [];
    let last = performance.now();
    const end = last + ms;
    while (performance.now() < end) {
      await new Promise((r) => requestAnimationFrame(r));
      const now = performance.now();
      deltas.push(now - last);
      last = now;
    }
    deltas.sort((a, b) => a - b);
    const at = (p: number) => +deltas[Math.min(deltas.length - 1, Math.floor(deltas.length * p))]!.toFixed(1);
    return { p50: at(0.5), p95: at(0.95), fps: +(1000 / (deltas.reduce((a, b) => a + b, 0) / deltas.length)).toFixed(1) };
  }, ms);
}

/**
 * The geometries and textures each top-level scene group holds, by name, so a soak that grows can say
 * where. Only what is in the scene: something uploaded and dropped without disposing won't show here.
 */
async function sceneResources(page: Page): Promise<Record<string, string[]>> {
  return page.evaluate(() => {
    type Obj = { name: string; type: string; parent: Obj | null; geometry?: { uuid: string; name: string }; material?: unknown };
    const scene = (window as unknown as { __game: { scene: Obj & { traverse(f: (o: Obj) => void): void } } }).__game.scene;
    const seen = new Set<string>();
    const out: Record<string, string[]> = {};
    scene.traverse((o) => {
      let top = o;
      while (top.parent && top.parent !== scene) top = top.parent;
      const list = (out[top.name || top.type] ??= []);
      if (o.geometry && !seen.has(o.geometry.uuid)) {
        seen.add(o.geometry.uuid);
        list.push(`geo ${o.parent?.name ?? ''}/${o.name || o.geometry.name}`);
      }
      for (const m of (Array.isArray(o.material) ? o.material : o.material ? [o.material] : []) as Record<string, { isTexture?: boolean; uuid: string; name: string } | undefined>[]) {
        for (const v of Object.values(m)) {
          if (v?.isTexture && !seen.has(v.uuid)) {
            seen.add(v.uuid);
            list.push(`tex ${v.name || o.name}`);
          }
        }
      }
    });
    return out;
  });
}

/** What each group gained between two {@link sceneResources} readings. */
function gained(before: Record<string, string[]>, after: Record<string, string[]>): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [group, list] of Object.entries(after)) {
    const had = new Map<string, number>();
    for (const k of before[group] ?? []) had.set(k, (had.get(k) ?? 0) + 1);
    const extra = list.filter((k) => {
      const n = had.get(k) ?? 0;
      had.set(k, n - 1);
      return n <= 0;
    });
    if (extra.length) out[group] = extra;
  }
  return out;
}

/**
 * The JS heap with no people in memory. Each walker, driver or boat crew member is a full skinned rig (about a
 * megabyte), and how many are near the camera at a given moment depends on where the server's crowd and traffic
 * happen to be, so readings taken with people in view swung by several megabytes on the same commit (1.4 to 6.5 MB
 * of "growth" across CI runs). Every person comes and goes many times during the laps, so a leak in creating or
 * freeing them still shows here; only the live crowd at the moment of reading is left out.
 */
async function heapWithoutPeople(page: Page, cdp: CDPSession): Promise<number> {
  await game(page, 'g.holdPeople = true');
  await expect.poll(() => game<number>(page, 'return g.peopleHeld'), { timeout: 60_000 }).toBe(0);
  const mb = await heapMb(cdp);
  await game(page, 'g.holdPeople = false');
  return mb;
}

/**
 * GPU resource counts with every loaded mesh drawn and every shader built, and no people in memory. Shaders met mid-game
 * build in the background and their meshes count only once drawn, so a mesh first seen in lap 1 whose build finished in
 * lap 2 read as growth (from #424). And a traffic driver's body is its own copy of a look, so whichever drivers happened
 * to be in view at a reading moved the counts by a body or two (3 geometries and 3 textures each); people come and go
 * all through the laps, so a body that isn't freed still shows.
 */
async function gpuWithoutPeople(page: Page): Promise<RenderInfo & { geometryList: string[] }> {
  await game(page, 'g.holdPeople = true');
  await expect.poll(() => game<number>(page, 'return g.peopleHeld'), { timeout: 60_000 }).toBe(0);
  await game(page, 'return g.drawAll()');
  const info = await worstFrame(page, 300);
  // Which geometries make up the count (geometry-ledger.ts): what the report names when the count grows.
  const geometryList = await game<string[]>(page, 'return g.gpuGeometries()');
  await game(page, 'g.holdPeople = false');
  return { ...info, geometryList };
}

async function heapMb(cdp: CDPSession): Promise<number> {
  await cdp.send('HeapProfiler.collectGarbage');
  const { usedSize } = (await cdp.send('Runtime.getHeapUsage')) as { usedSize: number };
  return +(usedSize / MB).toFixed(2);
}

test.describe.configure({ mode: 'serial' });

test.afterAll(() => {
  mkdirSync('perf-results', { recursive: true });
  writeFileSync('perf-results/client.json', JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
});

for (const tier of ['low', 'medium'] as const) {
  test(`${tier}: first download, draw calls, triangles and texture memory`, async ({ page }) => {
    // SwiftShader draws Medium at 720p at well under 1 fps, and every step below waits on frames: on CI the
    // test has taken 2.2 to over 3 minutes for the same commit, and ran into the 3-minute config timeout
    // inside the (reported, never gated) frame-time sample. The timeout only guards against a hang.
    // Low waits for its background loads first (settle), about a minute and a half under SwiftShader.
    test.setTimeout(tier === 'medium' ? 360_000 : 600_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const { bytes, loadMs } = await open(page, tier);
    // A mesh whose shader is still building in the background isn't drawn, so its draws, triangles and textures went
    // uncounted (main read 733k triangles on Low where the built view is 815k). Before each count, build every shader
    // in view at once: what's measured is the view as a player sees it once built.
    const buildView = () => game<void>(page, 'return g.buildView()');
    const budget = BUDGETS[tier];
    // Low (the draw-call gate) counts the world fully loaded, so the count doesn't depend on load timing. Medium still
    // counts what has landed by now: under SwiftShader its warm-ups take minutes, and its budgets aren't close on draws.
    const lowFirstDownload = tier === 'low' ? await settle(page, bytes) : null;
    const frames: Record<string, RenderInfo> = {};
    const groups: Record<string, Record<string, { main: number; shadow: number; triangles: number }>> = {};
    // Noon (sun shadows) and night (street lights on) are the two expensive looks.
    for (const hour of [12, 21]) {
      await game(page, `g.setTime(${hour})`);
      await page.waitForTimeout(300);
      await buildView();
      frames[hour] = await worstFrame(page);
      // Low only: under SwiftShader a Medium frame takes seconds, and the per-PR report is for the phone tier.
      groups[hour] = await drawGroups(page);
    }
    // Traffic moves, so what's on screen at the spawn changes from run to run (708k and 810k triangles on one
    // commit). Low caps its cars and people, so count the world without them and add the most they can add.
    let worldTriangles = 0;
    let trafficWorst = 0;
    // Draws without cars and people: the same every run, so a PR's report compares like with like (traffic moves ±10).
    let worldDraws = 0;
    // The heaviest world frame by top-level group: the world count has jumped by 7 draws and 7.4k triangles between
    // runs of the same commit, so a run that reads high says what was in view.
    let worldGroups: Record<string, { draws: number; triangles: number }> = {};
    if (tier === 'low') {
      trafficWorst = await game<number>(page, 'return g.trafficWorst()');
      await game(page, 'g.hideTraffic = true');
      for (const hour of [12, 21]) {
        await game(page, `g.setTime(${hour})`);
        await page.waitForTimeout(300);
        await buildView();
        const { info: frame, groups: byGroup } = await worstFrameByGroup(page);
        if (frame.triangles > worldTriangles) worldGroups = byGroup;
        worldTriangles = Math.max(worldTriangles, frame.triangles);
        worldDraws = Math.max(worldDraws, frame.drawCalls);
      }
      await game(page, 'g.hideTraffic = false');
    }
    const worst = Object.values(frames).reduce((a, b) => (b.drawCalls > a.drawCalls ? b : a));
    const result = {
      backend: await game<string>(page, 'return g.backend'),
      firstDownloadMb: +((lowFirstDownload ?? bytes()) / MB).toFixed(2),
      loadMs,
      noon: frames[12],
      night: frames[21],
      groups: { noon: groups[12], night: groups[21] },
      ...(tier === 'low' ? { worldDraws, worldTriangles, trafficWorst, worldGroups } : {}),
      textureMb: +(Math.max(frames[12]!.texturesSize, frames[21]!.texturesSize) / MB).toFixed(1),
      // Where the texture memory goes when it's over: the largest textures on the GPU (client/src/texture-ledger.ts).
      largestTextures: (await game<{ bytes: number; width: number; height: number; label: string; kind: string }[]>(page, 'return g.textures()'))
        .slice(0, 12)
        .map((t) => `${(t.bytes / MB).toFixed(1)} MB ${t.width}x${t.height} ${t.kind} ${t.label}`),
      frameMs: await frameTimes(page),
    };
    results[tier] = result;
    expect(errors).toEqual([]);
    expect(result.firstDownloadMb, 'first download (MB)').toBeLessThan(FIRST_DOWNLOAD_MB);
    expect(worst.drawCalls, 'draw calls').toBeLessThan(budget.drawCalls);
    expect(Math.max(frames[12]!.triangles, frames[21]!.triangles), 'triangles').toBeLessThan(budget.triangles);
    if (tier === 'low') {
      expect(trafficWorst, 'Low caps traffic').toBeLessThan(Infinity);
      const top = Object.entries(worldGroups).sort((a, b) => b[1].triangles - a[1].triangles).slice(0, 12).map(([k, v]) => `${k} ${v.triangles} (${v.draws})`).join(', ');
      expect(worldTriangles + trafficWorst, `triangles: the world without traffic, plus the most capped traffic can add (heaviest world frame: ${top})`).toBeLessThan(budget.triangles);
    }
    expect(result.textureMb, 'texture memory (MB)').toBeLessThan(budget.textureMb);
  });
}

// The views from the water, the air and Lantern Point's streets, apart from the spawn's counts above: each view waits for
// what streams and builds round it, minutes of SwiftShader frames on CI. Together in one test they ran a slow runner past
// its 10-minute timeout (main at 0a93d2c), so they have a test and a CI job of their own. The timeout only guards a hang.
test("low views: triangles from the water, the air and Lantern Point's streets", async ({ page }) => {
  test.setTimeout(900_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { bytes } = await open(page, 'low');
  const buildView = () => game<void>(page, 'return g.buildView()');
  const budget = BUDGETS.low;
  // The world fully loaded, as the spawn's count above has it, without the cars and people: out on the water or up in
  // the air, Low draws cars only within `carRange` of the camera, so the world is the cost.
  await settle(page, bytes);
  await game(page, 'g.hideTraffic = true');
  const views: Record<string, { triangles: number; drawCalls: number; heaviest: [string, number][] }> = {};
  // The whole bay is in view from the water and the air: every bed of plants, cleat and palm in it would count.
  await game(page, 'g.setTime(12)');
  for (const [name, view] of Object.entries(VIEWS)) {
    await game(page, `g.view = ${JSON.stringify(view)}`);
    // Cells stream round the view, detail ranges and small-feature culling settle over a few frames.
    await page.evaluate(async () => { for (let i = 0; i < 10; i++) await new Promise((r) => requestAnimationFrame(() => r(null))); });
    await page.waitForTimeout(2000);
    await buildView();
    // What builds as the camera comes near (a mansion's interior, seats, the boxwood) lands over a few more seconds:
    // count once the triangles stop changing, or a slow runner counts before them and under-reports.
    let frame = await worstFrame(page, 1000);
    for (let tries = 0; tries < 8; tries++) {
      await page.waitForTimeout(1500);
      const again = await worstFrame(page, 1000);
      const settled = Math.abs(again.triangles - frame.triangles) < frame.triangles * 0.02;
      frame = again;
      if (settled) break;
    }
    // Where the triangles went (the heaviest scene groups), so a view over budget says what pushed it there.
    const groups = await drawGroups(page);
    const heaviest = Object.entries(groups).map(([k, c]): [string, number] => [k, c.triangles]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    views[name] = { triangles: frame.triangles, drawCalls: frame.drawCalls, heaviest };
  }
  await game(page, 'g.view = null');
  results.lowViews = views;
  expect(errors).toEqual([]);
  for (const [name, view] of Object.entries(views)) expect(view.triangles, `triangles from ${name} (heaviest: ${view.heaviest.map(([k, n]) => `${k} ${n}`).join(', ')})`).toBeLessThan(budget.triangles);
});

test('low: unloading every streaming cell returns GPU resources to baseline, every cycle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // Each step loads or unloads at once and draws one frame itself (below), so the check's length is a fixed number of
  // frames, not the runner's frame rate: waiting on the page's own frames at SwiftShader's 0.5 fps ran into the
  // 3-minute timeout. The timeout only guards against a hang.
  test.setTimeout(600_000);
  await open(page, 'low');
  // What isn't owned by a cell goes on the GPU once, on first use, and must be there before the baseline or a first use
  // mid-cycle reads as a leak: sea life (warmed when an animal first comes in range), the pedestrian and driver cast,
  // every car style (the police cruiser's used to arrive with the first patrol), and the street furniture.
  await game<void>(page, 'return g.warmSea()');
  await expect.poll(() => game<boolean>(page, 'return g.pedsWarm'), { timeout: 180_000 }).toBe(true);
  // The cash truck's guards load when the first truck sets out, three minutes into the room: on a slow runner that fell
  // inside the unload cycles (+5 geometries after unload 3). Club Lucero's bodies are outside the street cast too. Warm
  // both up front, as the soak does; the truck's own box, hidden until a truck is near, is uploaded by drawAll.
  await game<void>(page, 'return g.warmGuards()');
  await game<void>(page, 'return g.warmClub()');
  await game(page, 'g.loadCarStyles()');
  await expect.poll(() => game<boolean>(page, 'return g.carRoofs.every((f) => f.onGpu)'), { timeout: 120_000 }).toBe(true);
  await expect.poll(() => game<boolean>(page, 'return g.props.furnitureReady'), { timeout: 120_000 }).toBe(true);
  // And the indoor chairs and stools near the spawn (built as the camera nears them).
  await expect.poll(() => game<boolean>(page, 'return g.props.seatsReady'), { timeout: 120_000 }).toBe(true);
  // No live people while counting: the crowd and traffic wander in and out of view on the server's clock, and each person
  // in view brought a body's geometry and textures with them, so reloads differed by a body (3 geometries) or two. People
  // aren't owned by cells; the soak below covers them coming and going.
  await game(page, 'g.holdPeople = true');
  await expect.poll(() => game<number>(page, 'return g.peopleHeld'), { timeout: 60_000 }).toBe(0);
  // The cells stream round the player, who can still be shunted off the spawn by traffic on the server (holdPeople only
  // hides people here): a reload that came back with 37 cells to the first load's 38 was a step over a cell's edge, not
  // a leak. Stream round a fixed view of where the player stands now instead, so every cycle loads the same cells.
  // The player can be briefly absent here: a slow runner's page, stalled long enough in the warm-ups above for the server's
  // grace to run out, rejoins as a new player, and has no predicted self until its first snapshot (CI: g.self was null).
  const self = () => game<{ x: number; y: number; z: number } | null>(page, 'return g.self');
  await expect.poll(async () => (await self()) !== null, { timeout: 60_000 }).toBe(true);
  const at = (await self())!;
  await game(page, `g.view = ${JSON.stringify([at.x, at.y + 4, at.z + 8, at.x, at.y + 1.5, at.z])}`);
  const memory = () => game<RenderInfo>(page, 'return g.renderInfo()');
  const cells = () => game<string[]>(page, 'return g.cells');
  const settle = async (radius: number) => {
    await game(page, `g.setStreamRadius(${radius})`);
    // One frame with frustum culling off, so everything loaded is uploaded and counted whichever way the camera faces
    // (the renderer counts only what it has drawn: a mesh at the edge of the view made reloads differ by 2).
    await game(page, 'return g.drawAll()');
    expect(await game<number>(page, 'return g.shaderBuilds.pending'), 'shader builds left after drawAll').toBe(0);
    return (await cells()).length;
  };
  // Start from nothing: cells kept inside the unload slack would otherwise make the first count differ.
  expect(await settle(-1)).toBe(0);
  // Late loads (street furniture, lamps, a pedestrian body first drawn) land on their own clock, not the cells': count
  // only once the GPU's geometry count has stopped moving, or one that lands after the baseline reads as a leak.
  const stable = async () => {
    let last = -1;
    let since = Date.now();
    await expect.poll(async () => {
      const n = (await memory()).geometries;
      if (n !== last) { last = n; since = Date.now(); }
      return Date.now() - since;
    }, { timeout: 60_000, intervals: [500] }).toBeGreaterThan(3000);
  };
  const full = await settle(180);
  expect(full, 'cells loaded around the spawn').toBeGreaterThan(3);
  await stable();
  const loadedGeometries = (await memory()).geometries;
  expect(await settle(-1)).toBe(0);
  await stable();
  const baseline = await memory();
  expect(baseline.geometries, 'unloading the cells frees their geometry').toBeLessThan(loadedGeometries);
  const cycles: number[] = [];
  for (let i = 0; i < 3; i++) {
    expect(await settle(180)).toBe(full);
    // As for the first load: some of a cell's content lands on its own clock after the cell loads.
    await stable();
    cycles.push((await memory()).geometries);
    expect(await settle(-1)).toBe(0);
    const after = await memory();
    expect(after.geometries, `geometries after unload ${i + 1}`).toBe(baseline.geometries);
    expect(after.textures, `textures after unload ${i + 1}`).toBe(baseline.textures);
  }
  // Every reload builds the same set.
  expect(new Set(cycles).size).toBe(1);
  await game(page, 'g.view = null');
  results.streaming = { cells: full, geometriesLoaded: cycles[0], geometriesUnloaded: baseline.geometries, textures: baseline.textures };
  expect(errors).toEqual([]);
});

test('medium: no growth in heap or GPU resources over repeated laps after a crash and collapse', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // SwiftShader renders Medium at about 1 fps at 720p; a small canvas keeps the soak to a few minutes
  // without changing what gets created or freed. The soak's length is set by its steps, and every
  // step waits on a frame, so its wall time follows the runner's CPU: the same commit has taken 3.4
  // and over 5 minutes on different runners. Frame time is reported, not gated (see the top of this
  // file), so the timeout only guards against a hang and leaves room for a slow runner.
  // Raised from 600 s on 2026-11-30: with the resort tower, raised bridges and car crumple in the Medium scene, CI runs hit
  // 600 s in the last lap (a slow frame, not a hang). Raised again to 1,200 s on 2026-12-07: GitHub's runners come in
  // two speeds, and on the slow ones every step of the same commit takes about 1.8 times as long (loaded at 46-48 s
  // against 29-31 s, lap 3 done at 832-857 s against 342-451 s), so the last lap ran past 900 s with nothing hung (main
  // at 81990bf, #63, #65). The job's own limit (25 minutes, full-suite.yml) still bounds it.
  test.setTimeout(1_200_000);
  // Seconds into the test at each step, printed and kept in the report: where the time went when a run runs long.
  const t0 = Date.now();
  const phases: Record<string, number> = {};
  const mark = (step: string): void => { phases[step] = Math.round((Date.now() - t0) / 1000); console.log(`soak ${step}: ${phases[step]} s`); };
  await page.setViewportSize({ width: 480, height: 270 });
  const { cdp } = await open(page, 'medium');
  mark('loaded');
  // Sea life downloads and warms one species at a time, when the first of it swims within drawing range: a shark or
  // dolphin that first came close in lap 2 or 3 read as growth (one skinned body and its two textures, 536 -> 537
  // geometries on CI). Warm every species before counting, as the streaming check below does.
  await game<void>(page, 'return g.warmSea()');
  mark('sea life warm');
  // The pedestrian and officer cast loads and compiles in the background, which takes a while under
  // SwiftShader. Counting before it lands made a late warm-up look like growth between laps.
  await expect.poll(() => game<boolean>(page, 'return g.pedsWarm'), { timeout: 180_000 }).toBe(true);
  // The cash truck's guards (and its driver) wear their own two bodies, loaded when the first truck sets out (three
  // minutes into the room, so during the laps): +2 geometries on CI when they weren't warmed before counting.
  await game<void>(page, 'return g.warmGuards()');
  // Club Lucero's queue and staff wear bodies outside the street cast: one first walked past in lap 2 read as growth.
  await game<void>(page, 'return g.warmClub()');
  // Every gun view holds every weapon model (hidden but the one in hand), and the local player's view comes and goes
  // (dropped in a seat, swimming, on a ledge): one present at the end of lap 3 but not lap 1 read as ten geometries.
  await game<void>(page, 'return g.warmWeapons()');
  mark('people warm');
  // Car styles load on first sight, and the police cruiser's (10 geometries, 6 textures) arrives with the first patrol, which
  // the crash can bring in any lap. Load them all before counting so a late patrol isn't read as a leak.
  await game(page, 'g.loadCarStyles()');
  await expect.poll(() => game<boolean>(page, 'return g.carRoofs.every((f) => f.onGpu)'), { timeout: 120_000 }).toBe(true);
  mark('cars on GPU');
  // The street furniture loads once the first download is well over (eight seconds of play, which under SwiftShader
  // is many more on the clock); its geometry and textures land on the GPU with its first drawn frame. Count after that.
  await expect.poll(() => game<boolean>(page, 'return g.props.furnitureReady'), { timeout: 120_000 }).toBe(true);
  mark('furniture');
  const heapStart = await heapWithoutPeople(page, cdp);
  mark('heap start');

  // A bot on its own socket drives the Cheetah into the café while this page watches and walks. It has two minutes: a
  // car shoved into the gap by the café (crossing traffic it rammed) takes it about 33 s of rams to wreck and get past
  // on an idle machine, and under SwiftShader on CI the 60 s it had ran out (#594's run, 2026-12-03). The test waits for
  // it only after lap 1 (about 40 s on CI), so a clean run costs no more time.
  const crash = spawn('pnpm', ['--filter', '@game/server', 'exec', 'tsx', 'perf/crash.ts', ORIGIN.replace('http', 'ws') + '/ws', '120'], { stdio: 'pipe' });
  let crashLog = '';
  crash.stdout.on('data', (d: Buffer) => { crashLog += d.toString(); });
  const crashed = new Promise<number>((resolve) => crash.on('exit', (code) => {
    if (code !== 0) console.log(`crash bot: ${crashLog.trim()}`);
    resolve(code ?? 1);
  }));
  let peakDebris = 0;
  /** Walks a fixed pattern of turns through noon and night. The first lap creates whatever GPU resources the views need; later laps must add none. */
  // Each step is one round trip into the page: under SwiftShader a frame takes seconds and every
  // evaluate waits for the frame in progress, so the debris count after each step is read in the
  // same call that starts the next one instead of a call of its own.
  // Out at noon, back at night, so every look is seen in both lights. Each change of hour re-bakes the sky's image
  // lighting, a stall of 20 to 30 s under SwiftShader: switching on every step (12 a lap) took most of the soak's time,
  // and slow runners ran past the timeout (main at 6709828).
  const lap = async (): Promise<void> => {
    for (let i = 0; i < 12; i++) {
      // Out and back: the same views and looks every lap.
      const debris = await game<number>(page, `const d = g.debris; ${i === 0 ? `g.press('KeyW', true); ` : ''}g.setYaw(${(i < 6 ? i : 11 - i) * (Math.PI / 3)}); g.setTime(${i < 6 ? 13 : 20.5}); return d`);
      peakDebris = Math.max(peakDebris, debris);
      await page.waitForTimeout(1500);
    }
    peakDebris = Math.max(peakDebris, await game<number>(page, `const d = g.debris; g.press('KeyW', false); g.setTime(12); return d`));
    await page.waitForTimeout(1000);
  };
  await lap();
  mark('lap 1');
  expect(await crashed, 'the crash bot hit the café').toBe(0);
  const before = await gpuWithoutPeople(page);
  const sceneBefore = await sceneResources(page);
  const heapBefore = await heapWithoutPeople(page, cdp);
  mark('heap before');
  await lap();
  mark('lap 2');
  await lap();
  mark('lap 3');
  const destroyed = await game<number>(page, 'return g.destroyed');
  const after = await gpuWithoutPeople(page);
  const heapAfter = await heapWithoutPeople(page, cdp);
  mark('heap after');
  const sceneGained = gained(sceneBefore, await sceneResources(page));

  // GPU resources are created on first use, so compare the end of lap 1 with the end of lap 3.
  results.soak = {
    destroyed,
    peakDebris,
    phases,
    heapMb: { start: heapStart, before: heapBefore, after: heapAfter, growth: +(heapAfter - heapBefore).toFixed(2) },
    gpu: {
      before: { geometries: before.geometries, textures: before.textures, renderTargets: before.renderTargets, programs: before.programs },
      after: { geometries: after.geometries, textures: after.textures, renderTargets: after.renderTargets, programs: after.programs },
    },
    // Geometries and textures new in the scene since lap 1, by group: where to look when the counts grow.
    sceneGained,
    // Geometries new on the GPU since lap 1 (the count the check below reads), labelled by the mesh drawing each.
    gpuGained: gained({ gpu: before.geometryList }, { gpu: after.geometryList }).gpu ?? [],
  };
  expect(errors).toEqual([]);
  expect(destroyed, 'chunks destroyed seen by the client').toBeGreaterThan(0);
  expect(peakDebris, 'debris pieces').toBeGreaterThan(0);
  expect(heapAfter - heapBefore, 'JS heap growth (MB)').toBeLessThan(HEAP_GROWTH_MB);
  expect(after.geometries, 'geometries').toBeLessThanOrEqual(before.geometries);
  expect(after.textures, 'textures').toBeLessThanOrEqual(before.textures);
  expect(after.renderTargets, 'render targets').toBeLessThanOrEqual(before.renderTargets);
});
