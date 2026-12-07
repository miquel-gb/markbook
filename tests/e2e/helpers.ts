import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

export const STAGE_WIDTH = 1920;
export const VIEWPORT = { width: 1440, height: 900 } as const;

export function tempDir(prefix = 'markbook-e2e-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export const tempUserData = (): string => tempDir();

export interface LaunchOptions {
  userData?: string;
  /** Extra command-line arguments (e.g. a .markbook file to open). */
  args?: string[];
  env?: Record<string, string>;
}

/** Launches the built app with an isolated user data folder and waits for the editor. */
export async function launchApp(
  options: LaunchOptions = {},
): Promise<{ app: ElectronApplication; page: Page; userData: string }> {
  const userData = options.userData ?? tempUserData();
  const app = await electron.launch({
    args: ['.', ...(options.args ?? [])],
    env: { ...process.env, MARKBOOK_USER_DATA: userData, ...options.env },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  // E2E_SMALL_WINDOW=1 shrinks the window as a CI runner screen would, to check the line below.
  if (process.env['E2E_SMALL_WINDOW']) {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.setSize(1024, 728));
  }
  // Same page size on every machine: CI runners have small screens (1024 × 768), which shrink
  // the stage until thin strokes no longer pass the pixel checks.
  await page.setViewportSize(VIEWPORT);
  return { app, page, userData };
}

/**
 * Like launchApp, and also waits until the editor stage is visible and stable. From the welcome
 * screen it opens the most recent song, or the example song when there is none.
 */
export async function launchEditor(options: LaunchOptions = {}) {
  const launched = await launchApp(options);
  const { page } = launched;
  const stage = page.getByTestId('stage').locator('canvas').first();
  const welcome = page.getByRole('main', { name: 'Inicio' });
  await stage.or(welcome).first().waitFor();
  if (await welcome.isVisible()) {
    // Recent songs load asynchronously.
    await page.locator('main[data-recent-loaded="true"]').waitFor();
    const continueButton = page.getByTestId('welcome-continue');
    if (await continueButton.isVisible()) await continueButton.click();
    else await page.getByRole('button', { name: /^Canción de ejemplo/u }).click();
  }
  await stage.waitFor();
  await waitForStableStage(launched.page);
  return launched;
}

/**
 * Ends the app without the "unsaved changes" prompt (like a crash or a killed process).
 * Use `requestClose` to test the normal close flow.
 */
const finishedApps = new WeakSet<ElectronApplication>();

export async function killApp(app: ElectronApplication): Promise<void> {
  if (finishedApps.has(app)) return;
  finishedApps.add(app);
  let proc: ReturnType<ElectronApplication['process']> | undefined;
  try {
    proc = app.process();
  } catch {
    return; // already closed
  }
  if (!proc || proc.exitCode !== null) return;
  // Persist localStorage (UI preferences) as a normal quit would; a real crash may lose it.
  await app.evaluate(({ session }) => session.defaultSession.flushStorageData()).catch(() => undefined);
  const exited = new Promise((resolve) => proc.once('exit', resolve));
  // Kill the whole tree: leftover renderer/GPU processes would keep the single-instance lock
  // and make the next launch with the same user data quit at once.
  if (process.platform === 'win32' && proc.pid !== undefined) {
    try {
      execFileSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      proc.kill();
    }
  } else {
    proc.kill('SIGKILL');
  }
  await exited;
}

/** Asks the window to close, as the window's close button does. */
export async function requestClose(app: ElectronApplication): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close());
}

/** Makes the next native save dialogs answer with `path` (no real dialog appears). */
export async function stubSaveDialog(app: ElectronApplication, path: string | null): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showSaveDialog = () =>
      filePath === null
        ? Promise.reject(new Error('Save dialog should not be shown'))
        : Promise.resolve({ canceled: false, filePath });
  }, path);
}

/** Makes the next native open dialogs answer with `path`. */
export async function stubOpenDialog(app: ElectronApplication, path: string): Promise<void> {
  await app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = () => Promise.resolve({ canceled: false, filePaths: [filePath] });
  }, path);
}

/** Waits until the stage stops resizing (the window settles its size right after showing). */
async function waitForStableStage(page: Page): Promise<void> {
  const width = async (): Promise<number> =>
    (await page.getByTestId('stage').locator('.konvajs-content').boundingBox())?.width ?? 0;
  let last = -1;
  for (let i = 0; i < 40; i++) {
    const now = await width();
    if (now > 0 && now === last) return;
    last = now;
    await page.waitForTimeout(100);
  }
}

/** Converts logical stage coordinates to page (screen) coordinates. */
export async function stagePoint(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('stage').locator('.konvajs-content').boundingBox();
  if (!box) throw new Error('Stage not visible');
  const scale = box.width / STAGE_WIDTH;
  return { x: box.x + x * scale, y: box.y + y * scale };
}

/** Konva layers of the editor stage, bottom to top. */
export const LAYER = { backdrop: 0, annotations: 1, markers: 2 } as const;

/** RGBA of a logical stage point on one layer's canvas. */
export async function pixelAt(page: Page, layer: number, x: number, y: number): Promise<number[]> {
  return page.evaluate(
    ([index, lx, ly, stageWidth]) => {
      const canvases = document.querySelectorAll<HTMLCanvasElement>('[data-testid="stage"] canvas');
      const canvas = canvases[index];
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return [0, 0, 0, 0];
      const ratio = canvas.width / stageWidth;
      return [...ctx.getImageData(Math.round(lx * ratio), Math.round(ly * ratio), 1, 1).data];
    },
    [layer, x, y, STAGE_WIDTH] as const,
  );
}

/** True if a layer has something opaque drawn at a logical point. */
export async function drawnAt(page: Page, layer: number, x: number, y: number): Promise<boolean> {
  return ((await pixelAt(page, layer, x, y))[3] ?? 0) > 200;
}

/** True if the markers layer has something drawn at a logical point. */
export function markerDrawnAt(page: Page, x: number, y: number): Promise<boolean> {
  return drawnAt(page, LAYER.markers, x, y);
}

/** Number of opaque pixels of a layer inside a logical rectangle (sampled every few units). */
export async function opaquePixelsIn(
  page: Page,
  layer: number,
  rect: { x: number; y: number; w: number; h: number },
): Promise<number> {
  return page.evaluate(
    ([index, r, stageWidth]) => {
      const canvases = document.querySelectorAll<HTMLCanvasElement>('[data-testid="stage"] canvas');
      const canvas = canvases[index];
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return 0;
      const ratio = canvas.width / stageWidth;
      const data = ctx.getImageData(
        Math.round(r.x * ratio),
        Math.round(r.y * ratio),
        Math.max(1, Math.round(r.w * ratio)),
        Math.max(1, Math.round(r.h * ratio)),
      ).data;
      let count = 0;
      for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 200) count++;
      return count;
    },
    [layer, rect, STAGE_WIDTH] as const,
  );
}

/** Drags with the mouse between two logical stage points. */
export async function dragOnStage(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
): Promise<void> {
  const a = await stagePoint(page, from.x, from.y);
  const b = await stagePoint(page, to.x, to.y);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x + 5, a.y + 5, { steps: 2 });
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
}
