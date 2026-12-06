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

test('a click on a travel path turns it into a curved arrow ready to edit', async () => {
  const file = join(tempDir(), 'Recorridos.coreo');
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
  const p = await stagePoint(page, (x0 + x1) / 2, (y0 + y1) / 2);
  await page.mouse.click(p.x, p.y);

  // The path becomes a selected, curved arrow; its live path is no longer drawn.
  const bar = page.getByRole('toolbar', { name: 'Propiedades de la anotación' });
  await expect(bar.getByRole('button', { name: 'Curva' })).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await travelPaths(page)).length).toBe(before.length - 1);

  // Undo brings the live path back.
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await travelPaths(page)).length).toBe(before.length);
});
