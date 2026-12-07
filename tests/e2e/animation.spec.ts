import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { killApp, launchEditor, tempDir } from './helpers';
import { makeLargeSong } from '../perf/largeSong';

const apps: ElectronApplication[] = [];
test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

interface Snapshot {
  /** Marker positions (logical units) shortly after the page change and once it has settled. */
  early: number[][];
  settled: number[][];
}

/**
 * Changes page with `key` and reads the positions of the marker nodes on the stage that
 * contains `selector`: two frames later, and after the animation.
 */
function changePage(page: Page, key: string, selector: string, layer: number): Promise<Snapshot> {
  return page.evaluate(
    async ([k, sel, layerIndex]) => {
      type Node = { x(): number; y(): number; getChildren(): Node[]; container?: () => HTMLElement };
      type Stage = Node & { container(): HTMLElement; getLayers(): Node[] };
      const konva = (window as unknown as { Konva: { stages: Stage[] } }).Konva;
      const stage = konva.stages.find((s) => s.container().closest(sel));
      if (!stage) throw new Error('stage not found');
      const read = (): number[][] =>
        (stage.getLayers()[layerIndex]?.getChildren() ?? []).map((n) => [
          Math.round(n.x()),
          Math.round(n.y()),
        ]);
      const raf = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
      await raf();
      await raf();
      const early = read();
      await new Promise((r) => setTimeout(r, 1200));
      return { early, settled: read() };
    },
    [key, selector, layer] as const,
  );
}

const moved = (s: Snapshot): number =>
  s.settled.filter((p, i) => {
    const e = s.early[i];
    return !e || Math.hypot((p[0] ?? 0) - (e[0] ?? 0), (p[1] ?? 0) - (e[1] ?? 0)) > 20;
  }).length;

async function openLarge() {
  const file = join(tempDir(), 'Animación.markbook');
  writeFileSync(file, JSON.stringify(makeLargeSong({ people: 12, pages: 3 })));
  const launched = await launchEditor({ args: [file] });
  apps.push(launched.app);
  await expect(launched.page.getByText('Página 1 de 3')).toBeVisible();
  return launched;
}

test('people glide to their new places when the page changes, unless turned off', async () => {
  const { page } = await openLarge();
  // Editor markers are on layer 2 (backdrop, annotations, markers, controls).
  const animated = await changePage(page, 'PageDown', '[data-testid="stage"]', 2);
  await expect(page.getByText('Página 2 de 3')).toBeVisible();
  expect(moved(animated)).toBeGreaterThan(6);

  const toggle = page.getByRole('button', { name: 'Animar' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  const instant = await changePage(page, 'PageDown', '[data-testid="stage"]', 2);
  expect(moved(instant)).toBe(0);
});

test('presentation mode animates page changes too', async () => {
  const { page } = await openLarge();
  await page.keyboard.press('F5');
  await expect(page.getByTestId('presentation-page')).toHaveText('Página 1 de 3');
  // Presentation: layer 0 is the backdrop, layer 1 the markers.
  const animated = await changePage(page, 'ArrowRight', '[role="dialog"]', 1);
  await expect(page.getByTestId('presentation-page')).toHaveText('Página 2 de 3');
  expect(moved(animated)).toBeGreaterThan(6);
});
