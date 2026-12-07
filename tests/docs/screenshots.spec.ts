/**
 * Screenshots for the README and the user manual (npm run docs:images). They are taken from the
 * built app with the example song, in a temporary profile, at 1440 × 900, and written to
 * docs/images/.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { expect, test, type Page } from '@playwright/test';
import {
  killApp,
  launchApp,
  stagePoint,
  stubOpenDialog,
  stubSaveDialog,
  tempUserData,
  VIEWPORT,
} from '../e2e/helpers';

const OUT = resolve('docs/images');

async function shot(page: Page, name: string): Promise<void> {
  await page.mouse.move(0, VIEWPORT.height - 1);
  await page.waitForTimeout(500);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
}

/** Types into the notes of the current page and saves, so the top bar shows "Guardado". */
async function writeNotes(page: Page, text: string): Promise<void> {
  const notes = page.getByPlaceholder(/Escribe aquí la letra/u);
  await notes.click();
  await notes.fill(text);
  await page.locator('[data-testid="stage"]').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
}

/** Live travel paths on the editor stage, as Konva points. */
function travelPaths(page: Page): Promise<number[][]> {
  return page.evaluate(() => {
    type Node = { points(): number[] };
    type Stage = { container(): HTMLElement; find(selector: string): Node[] };
    const konva = (window as unknown as { Konva: { stages: Stage[] } }).Konva;
    const stage = konva.stages.find((s) => s.container().closest('[data-testid="stage-scroll"]'));
    return (stage?.find('.travel-path') ?? []).map((n) => n.points());
  });
}

test('screenshots for the docs', async () => {
  test.setTimeout(120_000);
  mkdirSync(OUT, { recursive: true });
  const songs = join(tmpdir(), `markbook-docs-${Date.now()}`, 'El mago de Oz');
  mkdirSync(songs, { recursive: true });
  const main = join(songs, 'Acto 1 · Escena del baile.markbook');
  const userData = tempUserData();

  // 1. Save the example song and two more, so the welcome screen has recent songs.
  {
    const { app, page } = await launchApp({ userData });
    await page.setViewportSize(VIEWPORT);
    await page.getByRole('button', { name: /^Canción de ejemplo/u }).click();
    await stubSaveDialog(app, main);
    await page.keyboard.press('Control+s');
    await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
    const song = JSON.parse(readFileSync(main, 'utf8')) as { title: string; pages: unknown[] };
    const others = [
      { file: 'Acto 2 · Final.markbook', title: 'Acto 2 · Final', pages: 4 },
      { file: 'Acto 1 · Apertura.markbook', title: 'Acto 1 · Apertura', pages: 3 },
    ];
    for (const other of others) {
      const path = join(songs, other.file);
      writeFileSync(
        path,
        JSON.stringify({ ...song, title: other.title, pages: song.pages.slice(0, other.pages) }),
      );
      await stubOpenDialog(app, path);
      await page.keyboard.press('Control+o');
      await expect(
        page.getByRole('button', { name: new RegExp(`^Menú de la canción: ${other.title}`, 'u') }),
      ).toBeVisible();
    }
    await stubOpenDialog(app, main);
    await page.keyboard.press('Control+o');
    await expect(page.getByText('Página 1 de 6')).toBeVisible();
    await killApp(app);
  }

  const { app, page } = await launchApp({ userData });
  try {
    await page.setViewportSize(VIEWPORT);
    await expect(page.getByRole('main', { name: 'Inicio' })).toHaveAttribute('data-recent-loaded', 'true');
    await shot(page, 'welcome');

    // 2. The editor on page 2.
    await page.getByTestId('welcome-continue').click();
    await expect(page.getByText('Página 1 de 6')).toBeVisible();
    await page.keyboard.press('PageDown');
    await expect(page.getByText('Página 2 de 6')).toBeVisible();
    await writeNotes(
      page,
      [
        'Estribillo 1 (0:42)',
        '',
        '«Sigue el camino de baldosas amarillas…»',
        '',
        '· Dos filas al tresbolillo, mirando al público.',
        '· T marca el centro: todos se alinean con T.',
        '· En «amarillas» la fila de atrás da un paso al frente.',
      ].join(String.fromCharCode(10)),
    );
    await shot(page, 'editor');

    // 3. Several people selected: the formation tools bar.
    const from = await stagePoint(page, 300, 590);
    const to = await stagePoint(page, 1650, 720);
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 6 });
    await page.mouse.up();
    await expect(page.getByRole('toolbar', { name: /selecci/iu }).first()).toBeVisible();
    await shot(page, 'formation');
    await page.keyboard.press('Escape');

    // 4. Page 3 with the previous page and travel paths, one of them curved and selected.
    await page.keyboard.press('PageDown');
    await expect(page.getByText('Página 3 de 6')).toBeVisible();
    await page.waitForTimeout(600);
    await page.keyboard.press('o');
    await page.getByRole('button', { name: 'Recorridos', exact: true }).click();
    await expect.poll(async () => (await travelPaths(page)).length).toBeGreaterThan(0);
    await writeNotes(page, 'Estrofa 2: la fila se abre en arco desde los extremos.');
    // Curve the leftmost path outwards: it is long and has nothing else around it.
    const [x0 = 0, y0 = 0, x1 = 0, y1 = 0] =
      [...(await travelPaths(page))].sort(
        (a, b) => Math.min(a[0] ?? 0, a[2] ?? 0) - Math.min(b[0] ?? 0, b[2] ?? 0),
      )[0] ?? [];
    const mid = await stagePoint(page, (x0 + x1) / 2, (y0 + y1) / 2);
    await page.mouse.click(mid.x, mid.y);
    const len = Math.hypot(x1 - x0, y1 - y0);
    let [nx, ny] = [(y1 - y0) / len, -(x1 - x0) / len];
    if (nx > 0) [nx, ny] = [-nx, -ny];
    const bend = await stagePoint(page, (x0 + x1) / 2 + nx * 120, (y0 + y1) / 2 + ny * 120);
    await page.mouse.move(mid.x, mid.y);
    await page.mouse.down();
    await page.mouse.move(bend.x, bend.y, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.press('Control+s');
    await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
    await shot(page, 'paths');
    await page.keyboard.press('Escape');
    await page.keyboard.press('o');
    await page.getByRole('button', { name: 'Recorridos', exact: true }).click();

    // 5. Cast and settings.
    await page.getByRole('button', { name: 'Reparto', exact: true }).first().click();
    await shot(page, 'cast');
    await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
    await shot(page, 'settings');
    await page.getByRole('button', { name: 'Editor', exact: true }).click();

    // 6. PDF export with its preview.
    await page.keyboard.press('Control+p');
    await expect(page.getByRole('dialog', { name: 'Exportar a PDF' })).toBeVisible();
    await page.waitForTimeout(1200);
    await shot(page, 'export-pdf');
    await page.keyboard.press('Escape');

    // 7. Presentation mode.
    await page.keyboard.press('F5');
    await expect(page.getByTestId('presentation-page')).toBeVisible();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: join(OUT, 'presentation.png') });
    await page.keyboard.press('Escape');
  } finally {
    await killApp(app);
  }
});
