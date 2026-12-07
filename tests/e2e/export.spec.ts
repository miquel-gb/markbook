import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { killApp, launchEditor, stubOpenDialog, stubSaveDialog, tempDir } from './helpers';

const apps: ElectronApplication[] = [];
async function open(): Promise<{ app: ElectronApplication; page: Page }> {
  const launched = await launchEditor();
  apps.push(launched.app);
  return launched;
}

test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

/** Non-blank pixels of the export preview canvas. */
const previewInk = (page: Page): Promise<number> =>
  page.getByTestId('export-preview').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width === 0) return 0;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) > 0) n++;
    return n;
  });

/** Sum of the colour channels of the export preview: changes when anything is drawn on it. */
const previewBrightness = (page: Page): Promise<number> =>
  page.getByTestId('export-preview').evaluate((el) => {
    const canvas = el as HTMLCanvasElement;
    const ctx = canvas.getContext('2d');
    if (!ctx || canvas.width === 0) return 0;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4) sum += (data[i] ?? 0) + (data[i + 1] ?? 0) + (data[i + 2] ?? 0);
    return sum;
  });

test('the PDF export dialog previews and saves the chosen pages', async () => {
  const { app, page } = await open();
  const pdfPath = join(tempDir(), 'Ensayo.pdf');
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
  await expect(dialog).toBeVisible();
  await expect.poll(() => previewInk(page)).toBeGreaterThan(1000);
  await expect(page.getByTestId('export-summary')).toHaveText('6 páginas · 16:9 · calidad alta');

  await dialog.getByRole('radio', { name: /^Rango/u }).click();
  await dialog.getByLabel('Desde la página').fill('2');
  await dialog.getByLabel('Hasta la página').fill('3');
  await dialog.getByRole('radio', { name: 'A4 apaisado' }).click();
  await dialog.getByRole('radio', { name: 'Normal' }).click();
  await dialog.getByLabel(/Modo ahorro de tinta/u).check();
  await expect(page.getByTestId('export-summary')).toHaveText('2 páginas · A4 apaisado · calidad normal');

  await stubSaveDialog(app, pdfPath);
  await dialog.getByRole('button', { name: 'Exportar PDF' }).click();
  await expect(page.getByRole('dialog', { name: 'Exportación terminada' })).toBeVisible();
  await page.getByRole('button', { name: 'Cerrar', exact: true }).last().click();

  const bytes = readFileSync(pdfPath);
  expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
  const pdf = await PDFDocument.load(bytes);
  expect(pdf.getPageCount()).toBe(2);
  const { width, height } = pdf.getPage(0).getSize();
  expect(Math.round((width / height) * 100) / 100).toBeCloseTo(297 / 210, 2);

  // The options are remembered while the app is open.
  await page.keyboard.press('Control+p');
  await expect(page.getByRole('radio', { name: 'A4 apaisado' })).toHaveAttribute('aria-checked', 'true');
});

test('each page can be exported as a PNG image into a new folder', async () => {
  const { app, page } = await open();
  const parent = tempDir();
  await stubOpenDialog(app, parent);
  await page.getByRole('button', { name: /^Menú de la canción/u }).click();
  await page.getByRole('menuitem', { name: 'Exportar imágenes PNG…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Exportar imágenes PNG' });
  await expect(page.getByTestId('export-summary')).toHaveText('6 páginas · 2880 × 1620 px');
  await dialog.getByRole('button', { name: 'Exportar imágenes' }).click();
  await expect(page.getByRole('dialog', { name: 'Exportación terminada' })).toBeVisible();

  const folders = readdirSync(parent);
  expect(folders).toHaveLength(1);
  const files = readdirSync(join(parent, folders[0] ?? '')).sort();
  expect(files).toHaveLength(6);
  expect(files[0]).toMatch(/^01.*\.png$/u);
  const png = readFileSync(join(parent, folders[0] ?? '', files[0] ?? ''));
  expect(png.readUInt32BE(16)).toBe(2880); // IHDR width
});

test('presentation mode shows pages full screen and returns to the last one shown', async () => {
  const { page } = await open();
  await page.keyboard.press('F5');
  const presentation = page.getByRole('dialog', { name: 'Modo presentación' });
  await expect(presentation).toBeVisible();
  await expect(page.getByTestId('presentation-page')).toHaveText('Página 1 de 6');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Space');
  await expect(page.getByTestId('presentation-page')).toHaveText('Página 3 de 6');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Escape');
  await expect(presentation).toBeHidden();
  await expect(page.getByText('Página 2 de 6')).toBeVisible();
});

test('formation tools act on the selected people and can be undone', async () => {
  const { page } = await open();
  await page.getByTestId('stage').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('Control+a');
  const bar = page.getByRole('toolbar', { name: 'Personas seleccionadas' });
  // The default first page has everyone in a row, so align them in a column.
  await bar.getByRole('button', { name: 'Alinear en columna' }).click();
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');
  await page.keyboard.press('Control+z');
  await expect(page.getByTestId('save-status')).toHaveCount(0);

  // The shapes menu drops down right under its button, inside the window.
  const shapesButton = bar.getByRole('button', { name: 'Figuras' });
  await shapesButton.click();
  const menu = page.getByRole('menu');
  await expect(menu.getByRole('menuitem')).toHaveCount(6);
  const button = await shapesButton.boundingBox();
  const box = await menu.boundingBox();
  if (!button || !box) throw new Error('Not visible');
  expect(Math.abs(box.x - button.x)).toBeLessThan(2);
  expect(box.y - (button.y + button.height)).toBeGreaterThanOrEqual(0);
  expect(box.y - (button.y + button.height)).toBeLessThan(10);
  await menu.getByRole('menuitem', { name: 'Círculo' }).click();
  await expect(menu).toBeHidden();
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');
});

test('people are imported from a CSV file into the cast', async () => {
  const { app, page } = await open();
  const csv = join(tempDir(), 'grupo.csv');
  writeFileSync(csv, '\uFEFFnombre;iniciales;color\nZoe Navarro;ZN;#7E57C2\n"Íker, el nuevo";;\n');
  await stubOpenDialog(app, csv);
  await page.getByRole('button', { name: 'Reparto', exact: true }).click();
  await page.getByRole('button', { name: 'Importar personas desde CSV…' }).click();
  await expect(page.getByText('Se añadieron 2 personas al reparto.')).toBeVisible();
  await page.getByRole('button', { name: 'Entendido' }).click();
  await expect(page.getByRole('cell', { name: 'Zoe Navarro', exact: true })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Íker, el nuevo', exact: true })).toBeVisible();
});

test('the user manual opens with F1 in its own window, next to the app', async () => {
  const { app, page } = await open();
  const [manual] = await Promise.all([app.waitForEvent('window'), page.keyboard.press('F1')]);
  await expect(manual.getByRole('heading', { name: '9. Modo presentación (F5)' })).toBeVisible();
  await expect(manual).toHaveTitle('Manual de uso · Markbook');
  // Screenshots are bundled with the app and load.
  const image = manual.getByRole('img', { name: /^Editor con las miniaturas/u });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1440);
  await manual.getByRole('button', { name: '8. Exportar' }).click();

  // The app keeps working while the manual is open, and F1 brings back the same window.
  await page.keyboard.press('PageDown');
  await expect(page.getByText('Página 2 de 6')).toBeVisible();
  await page.keyboard.press('F1');
  await expect.poll(() => app.windows().length).toBe(2);
  const bounds = await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows().map((w) => ({ parent: w.getParentWindow() !== null, modal: w.isModal() })),
  );
  expect(bounds).toEqual([
    { parent: false, modal: false },
    { parent: false, modal: false },
  ]);

  // Closing the manual leaves the app open.
  await manual.close();
  await expect.poll(() => app.windows().length).toBe(1);
  await expect(page.getByText('Página 2 de 6')).toBeVisible();
  expect(existsSync(join(process.cwd(), 'docs', 'manual-usuario.md'))).toBe(true);
});

test('travel paths and previous positions are drawn on exported pages by default', async () => {
  const { page } = await open();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  await expect(page.getByText('Página 3 de 6')).toBeVisible();
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
  await dialog.getByRole('radio', { name: 'Actual' }).click();
  const paths = dialog.getByLabel(/^Recorridos/u);
  const previous = dialog.getByLabel(/^Posiciones anteriores/u);
  await expect(paths).toBeChecked();
  await expect(previous).toBeChecked();
  await expect.poll(() => previewInk(page)).toBeGreaterThan(1000);

  const both = await previewBrightness(page);
  await paths.uncheck();
  await previous.uncheck();
  await expect.poll(() => previewBrightness(page)).toBeLessThan(both);
  const bare = await previewBrightness(page);
  await paths.check();
  await expect.poll(() => previewBrightness(page)).toBeGreaterThan(bare);
  await paths.uncheck();
  await expect.poll(() => previewBrightness(page)).toBe(bare);
  await previous.check();
  await expect.poll(() => previewBrightness(page)).toBeGreaterThan(bare);
});
