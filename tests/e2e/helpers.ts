import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron as electron, type ElectronApplication, type Page } from '@playwright/test';

export const STAGE_WIDTH = 1920;

export function tempUserData(): string {
  return mkdtempSync(join(tmpdir(), 'coreo-e2e-'));
}

/** Launches the built app with an isolated user data folder. */
export async function launchApp(
  userData = tempUserData(),
): Promise<{ app: ElectronApplication; page: Page }> {
  const app = await electron.launch({ args: ['.'], env: { ...process.env, COREO_USER_DATA: userData } });
  const page = await app.firstWindow();
  await page.waitForLoadState('domcontentloaded');
  await page.getByTestId('stage').locator('canvas').first().waitFor();
  await waitForStableStage(page);
  return { app, page };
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
