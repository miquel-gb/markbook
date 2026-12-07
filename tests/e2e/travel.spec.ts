import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { killApp, launchEditor, stagePoint, tempDir } from './helpers';
import { makeLargeSong } from '../perf/largeSong';

const apps: ElectronApplication[] = [];
test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

/** Live travel paths on the editor stage, as [x0, y0, x1, y1] in logical units. */
function travelPaths(page: Page): Promise<number[][]> {
  return page.evaluate(() => {
    type Node = { points(): number[] };
    type Stage = { container(): HTMLElement; find(selector: string): Node[] };
    const konva = (window as unknown as { Konva: { stages: Stage[] } }).Konva;
    const stage = konva.stages.find((s) => s.container().closest('[data-testid="stage-scroll"]'));
    return (stage?.find('.travel-path') ?? []).map((n) => n.points());
  });
}

/** Curve handles shown on the editor stage. */
function handleCount(page: Page): Promise<number> {
  return page.evaluate(() => {
    type Stage = { container(): HTMLElement; find(selector: string): unknown[] };
    const konva = (window as unknown as { Konva: { stages: Stage[] } }).Konva;
    const stage = konva.stages.find((s) => s.container().closest('[data-testid="stage-scroll"]'));
    return stage?.find('.travel-handle').length ?? 0;
  });
}

test('a travel path is selected with a click and curved with its middle handle', async () => {
  const file = join(tempDir(), 'Recorridos.markbook');
  writeFileSync(file, JSON.stringify(makeLargeSong({ people: 6, pages: 2 })));
  const { app, page } = await launchEditor({ args: [file] });
  apps.push(app);
  await expect(page.getByText('Página 1 de 2')).toBeVisible();
  await page.keyboard.press('PageDown');
  await expect(page.getByText('Página 2 de 2')).toBeVisible();
  await page.getByRole('button', { name: 'Recorridos', exact: true }).click();

  await expect.poll(async () => (await travelPaths(page)).length).toBeGreaterThan(0);
  const before = await travelPaths(page);
  const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] = before[0] ?? [];
  const mid = { x: (x0 + x1) / 2, y: (y0 + y1) / 2 };
  const p = await stagePoint(page, mid.x, mid.y);
  await page.mouse.click(p.x, p.y);
  await expect.poll(() => handleCount(page)).toBe(1);

  // Dragging the handle sideways curves that same path (three points, through the handle).
  const len = Math.hypot(x1 - x0, y1 - y0);
  const side = { x: mid.x + ((y1 - y0) / len) * 120, y: mid.y - ((x1 - x0) / len) * 120 };
  const target = await stagePoint(page, side.x, side.y);
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move((p.x + target.x) / 2, (p.y + target.y) / 2, { steps: 4 });
  await page.mouse.move(target.x, target.y, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await travelPaths(page))[0]?.length).toBe(6);
  const curved = (await travelPaths(page))[0] ?? [];
  expect(Math.hypot((curved[2] ?? 0) - side.x, (curved[3] ?? 0) - side.y)).toBeLessThan(4);
  // It is still the travel path, not a new annotation.
  expect(await travelPaths(page)).toHaveLength(before.length);

  // Undo straightens it; redo curves it again; Delete straightens it too.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await travelPaths(page))[0]?.length).toBe(4);
  await page.keyboard.press('Control+Shift+z');
  await expect.poll(async () => (await travelPaths(page))[0]?.length).toBe(6);
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await travelPaths(page))[0]?.length).toBe(4);

  // Escape clears the selection and its handle.
  await page.keyboard.press('Escape');
  await expect.poll(() => handleCount(page)).toBe(0);
});
