/**
 * Performance benchmark (spec acceptance criterion: dragging stays fluid, 60 fps, with 30
 * people on stage). Not part of `npm run test:e2e`: run it with `npm run test:perf`.
 * Results are printed and saved to test-results/perf.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { killApp, launchEditor, stagePoint, tempDir } from '../e2e/helpers';
import { makeLargeSong } from './largeSong';

interface FrameStats {
  frames: number;
  fps: number;
  p50: number;
  p95: number;
  max: number;
  /** Frames slower than 50 ms (visible stutter). */
  janky: number;
}

/** Starts recording animation frame times in the page. */
async function startFrames(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __recording: boolean };
    w.__frames = [];
    w.__recording = true;
    const loop = (t: number): void => {
      w.__frames.push(t);
      if (w.__recording) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
}

async function stopFrames(page: Page): Promise<FrameStats> {
  const times = await page.evaluate(() => {
    const w = window as unknown as { __frames: number[]; __recording: boolean };
    w.__recording = false;
    return w.__frames;
  });
  const gaps = times.slice(1).map((t, i) => t - (times[i] ?? t));
  const sorted = [...gaps].sort((a, b) => a - b);
  const pick = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  const duration = (times[times.length - 1] ?? 0) - (times[0] ?? 0);
  const round = (n: number): number => Math.round(n * 10) / 10;
  return {
    frames: gaps.length,
    fps: round(duration > 0 ? (gaps.length * 1000) / duration : 0),
    p50: round(pick(0.5)),
    p95: round(pick(0.95)),
    max: round(sorted[sorted.length - 1] ?? 0),
    janky: gaps.filter((g) => g > 50).length,
  };
}

/** Drags from a stage point along a loop for about `ms` milliseconds, one move per frame. */
async function dragLoop(page: Page, from: { x: number; y: number }, ms = 2000): Promise<FrameStats> {
  const start = await stagePoint(page, from.x, from.y);
  const scale = (await stagePoint(page, 1000, 0)).x - (await stagePoint(page, 0, 0)).x;
  const radius = (150 * scale) / 1000;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 4, start.y + 4, { steps: 2 });
  await startFrames(page);
  const t0 = Date.now();
  let i = 0;
  while (Date.now() - t0 < ms) {
    const a = i / 12;
    await page.mouse.move(start.x + Math.sin(a) * radius, start.y + (1 - Math.cos(a)) * radius);
    // About one pointer event per display frame, like a real mouse.
    await page.waitForTimeout(16);
    i++;
  }
  const stats = await stopFrames(page);
  await page.mouse.up();
  return stats;
}

/** Time from PageDown to the next painted frame, for every page. */
async function pageSwitchTimes(page: Page, count: number): Promise<{ p50: number; max: number }> {
  const times = await page.evaluate(async (n) => {
    const raf = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
    const result: number[] = [];
    for (let i = 0; i < n; i++) {
      const t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
      await raf();
      await raf();
      result.push(performance.now() - t0);
    }
    return result;
  }, count);
  const sorted = [...times].sort((a, b) => a - b);
  return {
    p50: Math.round(sorted[Math.floor(sorted.length / 2)] ?? 0),
    max: Math.round(sorted[sorted.length - 1] ?? 0),
  };
}

/** Milliseconds a fixed amount of JavaScript work takes (shows whether CPU throttling applies). */
function calibrate(page: Page): Promise<number> {
  return page.evaluate(() => {
    const t0 = performance.now();
    let x = 0;
    for (let i = 0; i < 20_000_000; i++) x = (x + i * 7) % 1_000_003;
    return Math.round(performance.now() - t0 + (x < 0 ? 1 : 0));
  });
}

/** Runs every measurement once. */
async function measure(page: Page) {
  const cpuMs = await calibrate(page);
  // Idle baseline: the display refresh rate of this machine.
  await startFrames(page);
  await page.waitForTimeout(1000);
  const idle = await stopFrames(page);

  // Person 16 stands at the centre of the stage on page 1.
  const centre = { x: 960, y: 520 };
  const status = page.getByTestId('save-status');
  const dragOne = await dragLoop(page, centre);
  await expect(status).toHaveText('Cambios sin guardar');
  await page.keyboard.press('Control+z');
  await expect(status).not.toHaveText('Cambios sin guardar');

  await page.keyboard.press('Control+a');
  await expect(page.getByText('30 seleccionadas')).toBeVisible();
  const dragAll = await dragLoop(page, centre);
  await expect(status).toHaveText('Cambios sin guardar');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Escape');

  for (let i = 0; i < 5; i++) await page.keyboard.press('Control+=');
  await expect(page.getByTestId('zoom-level')).toHaveText('Zoom 300%');
  await page.waitForTimeout(300);
  const dragZoomed = await dragLoop(page, centre);
  await expect(status).toHaveText('Cambios sin guardar');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+0');

  const paging = await pageSwitchTimes(page, 19);
  await expect(page.getByText('Página 20 de 20')).toBeVisible();
  await page.keyboard.press('Home');
  for (let i = 0; i < 19; i++) await page.keyboard.press('PageUp');
  await expect(page.getByText('Página 1 de 20')).toBeVisible();
  return { cpuMs, idle, dragOne, dragAll, dragZoomed, paging };
}

test('dragging and paging stay fluid with 30 people and 20 pages', async () => {
  test.setTimeout(180_000);
  const file = join(tempDir(), 'Rendimiento.markbook');
  writeFileSync(file, JSON.stringify(makeLargeSong()));
  const { app, page } = await launchEditor({ args: [file] });
  try {
    await expect(page.getByText('Página 1 de 20')).toBeVisible();
    await expect(page.getByText('30 personas en escena')).toBeVisible();
    await page.waitForTimeout(500);

    const fast = await measure(page);

    // The same on a CPU four times slower (a modest laptop or tablet).
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const slow = await measure(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });

    const results = { thisMachine: fast, cpu4xSlower: slow };
    mkdirSync('test-results', { recursive: true });
    writeFileSync(join('test-results', 'perf.json'), JSON.stringify(results, null, 2));
    console.log(JSON.stringify(results, null, 2));

    // Fluid = at least 90% of the display's frame rate and no visible stutter while dragging.
    for (const drag of [fast.dragOne, fast.dragAll, fast.dragZoomed]) {
      expect(drag.fps).toBeGreaterThan(fast.idle.fps * 0.9);
      expect(drag.janky).toBeLessThanOrEqual(2);
    }
    expect(fast.paging.p50).toBeLessThan(100);
    // On the slow CPU, dragging one person must still reach 60 fps (or the display rate).
    expect(slow.dragOne.fps).toBeGreaterThan(Math.min(60, slow.idle.fps) * 0.9);
  } finally {
    await killApp(app);
  }
});
