import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import {
  dragOnStage,
  killApp,
  launchApp,
  launchEditor,
  markerDrawnAt,
  requestClose,
  stubOpenDialog,
  stubSaveDialog,
  tempDir,
  tempUserData,
} from './helpers';

// Page 1 of the demo song: the first person stands at (176, 540).
const FIRST = { x: 176, y: 540 };
const MOVED = { x: 700, y: 850 };

const apps: ElectronApplication[] = [];
const track = <T extends { app: ElectronApplication }>(launched: T): T => {
  apps.push(launched.app);
  return launched;
};

test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

test('save as, edit, save, and the last song reopens after restarting', async () => {
  const userData = tempUserData();
  const file = join(tempDir(), 'Ensayo.markbook');
  const { app, page } = track(await launchEditor({ userData }));

  await stubSaveDialog(app, file);
  await page.keyboard.press('Control+Shift+s');
  await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
  expect(existsSync(file)).toBe(true);

  await dragOnStage(page, FIRST, MOVED);
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');
  await expect(page).toHaveTitle(/^● /u);

  // The file already has a path: Ctrl+S must not show the save dialog again.
  await stubSaveDialog(app, null);
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
  await expect(page).not.toHaveTitle(/^● /u);
  const saved = JSON.parse(readFileSync(file, 'utf8')) as { schemaVersion: number };
  expect(saved.schemaVersion).toBe(1);
  await killApp(app);

  const reopened = track(await launchEditor({ userData }));
  await expect(reopened.page.getByTestId('save-status')).toHaveText(/Guardado/u);
  expect(await markerDrawnAt(reopened.page, MOVED.x, MOVED.y)).toBe(true);
  expect(await markerDrawnAt(reopened.page, FIRST.x, FIRST.y)).toBe(false);
});

test('a corrupt file shows an error and the current song stays open', async () => {
  const file = join(tempDir(), 'roto.markbook');
  writeFileSync(file, '{ this is not json');
  const { app, page } = track(await launchEditor());

  await stubOpenDialog(app, file);
  await page.keyboard.press('Control+o');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('No se pudo abrir la canción')).toBeVisible();
  await expect(dialog.getByText(/«roto\.markbook» no es una canción de Markbook válida/u)).toBeVisible();
  await dialog.getByRole('button', { name: 'Entendido' }).click();

  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Página 2 de 7')).toBeVisible();
});

test('a renamed song saved to disk opens when its path is passed on the command line', async () => {
  const file = join(tempDir(), 'Gala.markbook');
  const first = track(await launchEditor());
  await first.page.getByRole('button', { name: /^Menú de la canción:/u }).click();
  await first.page.getByRole('menuitem', { name: 'Renombrar canción…' }).click();
  await first.page.getByRole('dialog').getByLabel('Título').fill('Gala de invierno');
  await first.page.getByRole('dialog').getByRole('button', { name: 'Renombrar' }).click();
  await stubSaveDialog(first.app, file);
  await first.page.keyboard.press('Control+s');
  await expect(first.page.getByTestId('save-status')).toHaveText(/Guardado/u);
  await killApp(first.app);

  const { page } = track(await launchEditor({ args: [file] }));
  await expect(page.getByRole('button', { name: /Gala de invierno/u })).toBeVisible();
  await expect(page).toHaveTitle('Gala de invierno — Markbook');
});

test('closing with unsaved changes asks first', async () => {
  const { app, page } = track(await launchEditor());
  await dragOnStage(page, FIRST, MOVED);
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');

  await requestClose(app);
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText(/¿Guardar los cambios de/u)).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialog).toBeHidden();
  expect(app.process().exitCode).toBeNull();

  const closed = app.waitForEvent('close');
  await requestClose(app);
  await page.getByRole('dialog').getByRole('button', { name: 'No guardar' }).click();
  await closed;
});

test('unsaved work survives a crash and can be recovered', async () => {
  const userData = tempUserData();
  const env = { MARKBOOK_AUTOSAVE_MS: '300' };
  const { app, page } = track(await launchEditor({ userData, env }));
  await dragOnStage(page, FIRST, MOVED);
  await expect.poll(() => existsSync(join(userData, 'recovery', 'autosave.json'))).toBe(true);
  await killApp(app);

  const relaunched = track(await launchApp({ userData, env }));
  const dialog = relaunched.page.getByRole('dialog');
  await expect(dialog.getByText('Recuperar cambios sin guardar')).toBeVisible();
  await dialog.getByRole('button', { name: 'Recuperar' }).click();
  await expect(relaunched.page.getByTestId('save-status')).toHaveText('Cambios sin guardar');
  await expect.poll(() => markerDrawnAt(relaunched.page, MOVED.x, MOVED.y)).toBe(true);
});

test('Ctrl+N creates a new song with the default cast in a row', async () => {
  const { page } = track(await launchEditor());
  await page.keyboard.press('Control+n');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Nueva canción' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Crear canción' }).click();
  await expect(dialog.getByText('Escribe un título.')).toBeVisible();

  await dialog.getByLabel('Título').fill('Acto 2');
  await dialog.getByRole('button', { name: 'Crear canción' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Página 1 de 1')).toBeVisible();
  await expect(page.getByText('12 personas en escena')).toBeVisible();
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');
  await expect(page.getByRole('button', { name: /Acto 2/u })).toBeVisible();
});

test('the window opens where it was left, with its size', async () => {
  const userData = tempUserData();
  const first = track(await launchApp({ userData }));
  // The renderer must be listening before it is asked to close.
  await expect(first.page.getByRole('main', { name: 'Inicio' })).toBeVisible();
  await expect(first.page.getByTestId('welcome-credits')).toHaveText(
    /^Markbook \d+\.\d+\.\d+ · Creado por Miquel Ginés Borràs$/u,
  );
  const wanted = await first.app.evaluate(({ BrowserWindow, screen }) => {
    const area = screen.getPrimaryDisplay().workArea;
    // Something that fits even on a CI runner's 1024 × 768 screen.
    const width = Math.min(1100, area.width);
    const height = Math.min(700, area.height - 30);
    const bounds = { x: area.x + Math.min(40, area.width - width), y: area.y + 30, width, height };
    BrowserWindow.getAllWindows()[0]?.setBounds(bounds);
    return bounds;
  });
  const closed = first.app.waitForEvent('close');
  await requestClose(first.app);
  await closed;

  const second = track(await launchApp({ userData }));
  const bounds = await second.app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    return win ? { ...win.getNormalBounds(), maximized: win.isMaximized() } : null;
  });
  expect(bounds).toEqual({ ...wanted, maximized: false });
});
