import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import {
  dragOnStage,
  killApp,
  LAYER,
  launchEditor,
  opaquePixelsIn,
  pixelAt,
  stagePoint,
  stubOpenDialog,
  stubSaveDialog,
  tempDir,
  tempUserData,
} from './helpers';

const apps: ElectronApplication[] = [];
async function open(userData?: string): Promise<{ app: ElectronApplication; page: Page }> {
  const launched = await launchEditor(userData ? { userData } : {});
  apps.push(launched.app);
  return launched;
}

test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

const annotationPixels = (page: Page, rect: { x: number; y: number; w: number; h: number }) =>
  opaquePixelsIn(page, LAYER.annotations, rect);

test('an arrow is drawn with the arrow tool, can be curved and is undoable', async () => {
  const { page } = await open();
  const around = { x: 500, y: 820, w: 100, h: 60 };
  await page.keyboard.press('a');
  await expect(page.getByRole('button', { name: 'Flecha (A)' })).toHaveAttribute('aria-pressed', 'true');
  await dragOnStage(page, { x: 300, y: 850 }, { x: 800, y: 850 });

  await expect.poll(() => annotationPixels(page, around)).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Seleccionar (V)' })).toHaveAttribute('aria-pressed', 'true');
  const bar = page.getByRole('toolbar', { name: 'Propiedades de la anotación' });
  await bar.getByRole('button', { name: 'Curva' }).click();
  await expect(bar.getByRole('button', { name: 'Curva' })).toHaveAttribute('aria-pressed', 'true');
  // The curve bows away from the straight line.
  await expect.poll(() => annotationPixels(page, around)).toBe(0);

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect.poll(() => annotationPixels(page, { x: 250, y: 700, w: 600, h: 200 })).toBe(0);
});

test('a text annotation is typed in place, edited and deleted', async () => {
  const { page } = await open();
  const area = { x: 790, y: 240, w: 420, h: 100 };
  await page.keyboard.press('t');
  const p = await stagePoint(page, 800, 300);
  await page.mouse.click(p.x, p.y);
  const editor = page.getByRole('textbox', { name: 'Texto de la anotación' });
  await expect(editor).toBeFocused();
  await page.keyboard.type('Giro completo');
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
  await expect.poll(() => annotationPixels(page, area)).toBeGreaterThan(50);
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');

  await page.mouse.dblclick(p.x + 20, p.y);
  await expect(editor).toHaveValue('Giro completo');
  await editor.fill('Giro');
  await page.keyboard.press('Control+Enter');
  await expect(editor).toBeHidden();

  await page.keyboard.press('Delete');
  await expect.poll(() => annotationPixels(page, area)).toBe(0);
});

test('shapes are drawn with the shape tool and copied to another page', async () => {
  const { page } = await open();
  await page.keyboard.press('r');
  await dragOnStage(page, { x: 1200, y: 700 }, { x: 1500, y: 950 });
  const leftEdge = { x: 1190, y: 780, w: 20, h: 80 };
  await expect.poll(() => annotationPixels(page, leftEdge)).toBeGreaterThan(0);

  await page.keyboard.press('Control+c');
  await page.keyboard.press('PageDown');
  await expect(page.getByText('Página 2 de 6')).toBeVisible();
  await expect.poll(() => annotationPixels(page, leftEdge)).toBe(0);
  await page.keyboard.press('Control+v');
  await expect.poll(() => annotationPixels(page, leftEdge)).toBeGreaterThan(0);
});

test('the song background can use a built-in stage template', async () => {
  const { page } = await open();
  // Outline of the "stage with marks" template runs along x = 60.
  // Brightest red across a few units, so a thin line still counts on low-density screens.
  const outline = async (): Promise<number> => {
    let max = 0;
    for (let x = 54; x <= 66; x++) max = Math.max(max, (await pixelAt(page, LAYER.backdrop, x, 300))[0] ?? 0);
    return max;
  };
  expect(await outline()).toBe(0);
  await page.getByRole('button', { name: 'Ajustes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ajustes de la canción' })).toBeVisible();
  await page.getByRole('radio', { name: 'Escenario con marcas' }).click();
  await expect(page.getByRole('radio', { name: 'Escenario con marcas' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('switch', { name: 'Ajustar a la rejilla al mover' }).click();
  await page.getByRole('button', { name: 'Editor', exact: true }).click();
  await expect.poll(outline).toBeGreaterThan(30);
});

test('a page image background is embedded and survives saving and reopening', async () => {
  const userData = tempUserData();
  const dir = tempDir();
  const imagePath = join(dir, 'plano.png');
  const songPath = join(dir, 'Con plano.markbook');
  const { app, page } = await open(userData);

  // A small red PNG made by Electron itself.
  const pngBase64 = await app.evaluate(({ nativeImage }) => {
    const size = 4;
    const bgra = Buffer.alloc(size * size * 4);
    for (let i = 0; i < bgra.length; i += 4) bgra.set([0, 0, 255, 255], i);
    return nativeImage.createFromBitmap(bgra, { width: size, height: size }).toPNG().toString('base64');
  });
  writeFileSync(imagePath, Buffer.from(pngBase64, 'base64'));
  await stubOpenDialog(app, imagePath);

  // Between grid lines (every 40 units) and off the centre line.
  const centre = async (p: Page): Promise<number[]> => pixelAt(p, LAYER.backdrop, 980, 100);
  await page.getByRole('button', { name: /^1\. /u }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Fondo de la página…' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Fondo propio de esta página').click();
  await dialog.getByRole('radio', { name: 'Subir imagen…' }).click();
  await expect(dialog.getByText('plano', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Hecho' }).click();
  await expect.poll(async () => (await centre(page))[0]).toBeGreaterThan(200);

  await page.keyboard.press('PageDown');
  await expect.poll(async () => (await centre(page))[0]).toBe(0);

  await stubSaveDialog(app, songPath);
  await page.keyboard.press('Control+Shift+s');
  await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
  await killApp(app);

  const reopened = await open(userData);
  await expect.poll(async () => (await centre(reopened.page))[0]).toBeGreaterThan(200);
  expect((await centre(reopened.page))[1]).toBeLessThan(50);
});

test('shapes resize with their handles and arrow ends can be dragged', async () => {
  const { page } = await open();
  await page.keyboard.press('r');
  await dragOnStage(page, { x: 1200, y: 700 }, { x: 1500, y: 950 });
  const newRightEdge = { x: 1690, y: 780, w: 20, h: 80 };
  expect(await annotationPixels(page, newRightEdge)).toBe(0);
  // Bottom-right handle of the selected shape.
  await dragOnStage(page, { x: 1500, y: 950 }, { x: 1700, y: 1000 });
  await expect.poll(() => annotationPixels(page, newRightEdge)).toBeGreaterThan(0);

  await page.keyboard.press('a');
  await dragOnStage(page, { x: 300, y: 850 }, { x: 800, y: 850 });
  const newEnd = { x: 280, y: 980, w: 40, h: 40 };
  expect(await annotationPixels(page, newEnd)).toBe(0);
  await dragOnStage(page, { x: 300, y: 850 }, { x: 300, y: 1000 });
  await expect.poll(() => annotationPixels(page, newEnd)).toBeGreaterThan(0);
  await page.keyboard.press('Control+z');
  await expect.poll(() => annotationPixels(page, newEnd)).toBe(0);
});
