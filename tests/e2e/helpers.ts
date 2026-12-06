import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

export const STAGE_WIDTH = 1920;

export function tempDir(prefix = 'coreo-e2e-'): string {
  return mkdtempSync(join(tmpdir(), prefix));
}

export const tempUserData = (): string => tempDir();

export interface LaunchOptions {
  userData?: string;
  /** Extra command-line arguments (e.g. a .coreo file to open). */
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
    env: { ...process.env, COREO_USER_DATA: userData, ...options.env },
  });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  return { app, page, userData };
}

/** Like launchApp, and also waits until the editor stage is visible and stable. */
export async function launchEditor(options: LaunchOptions = {}) {
  const launched = await launchApp(options);
  await launched.page.getByTestId('stage').locator('canvas').first().waitFor();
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

/** True if the markers layer (2nd Konva canvas) has something drawn at a logical point. */
export async function markerDrawnAt(page: Page, x: number, y: number): Promise<boolean> {
  return page.evaluate(
    ([lx, ly, stageWidth]) => {
      const canvases = document.querySelectorAll<HTMLCanvasElement>('[data-testid="stage"] canvas');
      const layer = canvases[1];
      const ctx = layer?.getContext('2d');
      if (!layer || !ctx) return false;
      const ratio = layer.width / stageWidth;
      const pixel = ctx.getImageData(Math.round(lx * ratio), Math.round(ly * ratio), 1, 1).data;
      return (pixel[3] ?? 0) > 200;
    },
    [x, y, STAGE_WIDTH] as const,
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
