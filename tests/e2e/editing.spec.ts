import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import { dragOnStage, killApp, launchEditor, markerDrawnAt, tempUserData } from './helpers';

// Page 1 of the demo song: 15 people in a centred row at y = 540, 112 units apart, from x = 176.
const ROW_Y = 540;
const markerX = (i: number): number => 176 + 112 * i;

let app: ElectronApplication;
let page: Page;

test.beforeEach(async () => {
  ({ app, page } = await launchEditor());
});

test.afterEach(async () => {
  await killApp(app);
});

test('dragging a person moves it and undo puts it back', async () => {
  const from = { x: markerX(0), y: ROW_Y };
  const to = { x: 700, y: 850 };
  expect(await markerDrawnAt(page, from.x, from.y)).toBe(true);
  expect(await markerDrawnAt(page, to.x, to.y)).toBe(false);

  await dragOnStage(page, from, to);
  await expect(page.getByText('Seleccionado: Nerea')).toBeVisible();
  await expect.poll(() => markerDrawnAt(page, to.x, to.y)).toBe(true);
  expect(await markerDrawnAt(page, from.x, from.y)).toBe(false);

  await page.keyboard.press('Control+z');
  await expect.poll(() => markerDrawnAt(page, from.x, from.y)).toBe(true);
  expect(await markerDrawnAt(page, to.x, to.y)).toBe(false);

  await page.keyboard.press('Control+Shift+z');
  await expect.poll(() => markerDrawnAt(page, to.x, to.y)).toBe(true);
});

test('rubber band selects several people and they move together', async () => {
  await dragOnStage(page, { x: markerX(0) - 60, y: ROW_Y - 80 }, { x: markerX(2) + 50, y: ROW_Y + 80 });
  await expect(page.getByText('3 seleccionadas')).toBeVisible();

  await dragOnStage(page, { x: markerX(1), y: ROW_Y }, { x: markerX(1), y: ROW_Y + 300 });
  await expect.poll(() => markerDrawnAt(page, markerX(0), ROW_Y + 300)).toBe(true);
  expect(await markerDrawnAt(page, markerX(2), ROW_Y + 300)).toBe(true);
  expect(await markerDrawnAt(page, markerX(3), ROW_Y + 300)).toBe(false);

  // Arrow keys nudge the whole selection; Delete removes it from the page.
  await page.keyboard.press('Delete');
  await expect(page.getByText('12 personas en escena')).toBeVisible();
});

test('Ctrl+Enter adds a page that keeps the positions, and pages can be deleted with undo', async () => {
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Página 2 de 7')).toBeVisible();
  await expect(page.getByText('15 personas en escena')).toBeVisible();
  expect(await markerDrawnAt(page, markerX(4), ROW_Y)).toBe(true);

  await page.getByRole('button', { name: /^2\. Sin título/u }).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Borrar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Borrar' }).click();
  await expect(page.getByText(/Página \d de 6/u)).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(page.getByText(/Página \d de 7/u)).toBeVisible();
});

test('a new person can be created and is placed on the current page', async () => {
  await page.getByRole('tab', { name: /Reparto/u }).click();
  await page.getByRole('button', { name: '+ Nueva persona' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Nombre').fill('Sergio Ruiz');
  await expect(dialog.getByLabel('Iniciales')).toHaveValue('SR');
  await dialog.getByRole('button', { name: 'Añadir persona' }).click();

  await expect(page.getByRole('tab', { name: 'Reparto · 16' })).toBeVisible();
  await expect(page.getByText('16 personas en escena')).toBeVisible();
  await expect(page.getByText('Seleccionado: Sergio Ruiz')).toBeVisible();
});

test('the cast view lists everyone and warns about similar colours', async () => {
  await page.getByRole('button', { name: 'Reparto', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Reparto de la canción' })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(16);
  await expect(page.getByText(/Andrea \(A\) y Mario S\. \(MS\) tienen colores muy parecidos/u)).toBeVisible();
});

test('the hidden sidebar is remembered after restarting', async () => {
  const userData = tempUserData();
  await killApp(app);
  ({ app, page } = await launchEditor({ userData }));
  const stageWidth = async (): Promise<number> => (await page.getByTestId('stage').boundingBox())?.width ?? 0;
  const withSidebar = await stageWidth();
  await page.keyboard.press('Control+b');
  await expect(page.getByRole('complementary', { name: 'Barra lateral' })).toBeHidden();
  // Hiding the sidebar gives the stage more room.
  await expect.poll(stageWidth).toBeGreaterThan(withSidebar + 100);
  await killApp(app);

  ({ app, page } = await launchEditor({ userData }));
  await expect(page.getByRole('complementary', { name: 'Barra lateral' })).toBeHidden();
  await page.getByRole('button', { name: /Mostrar\/ocultar barra lateral/u }).click();
  await expect(page.getByRole('complementary', { name: 'Barra lateral' })).toBeVisible();
});
