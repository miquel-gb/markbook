import { join } from 'node:path';
import { expect, test, type ElectronApplication } from '@playwright/test';
import { killApp, launchApp, stubSaveDialog, tempDir, tempUserData } from './helpers';

const apps: ElectronApplication[] = [];
test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

async function start(userData: string) {
  const launched = await launchApp({ userData });
  apps.push(launched.app);
  const welcome = launched.page.getByRole('main', { name: 'Inicio' });
  await expect(welcome).toHaveAttribute('data-recent-loaded', 'true');
  return { ...launched, welcome };
}

test('the app starts on the welcome screen and remembers recent songs', async () => {
  const userData = tempUserData();
  const songPath = join(tempDir(), 'Ensayo general.markbook');
  const first = await start(userData);
  await expect(first.page.getByText('Te damos la bienvenida a Markbook')).toBeVisible();
  await expect(first.page.getByText('Las canciones que abras o guardes aparecerán aquí.')).toBeVisible();
  await expect(first.page).toHaveTitle('Markbook');

  await first.page.getByRole('button', { name: /^Canción de ejemplo/u }).click();
  await expect(first.page.getByText('Página 1 de 6')).toBeVisible();
  await stubSaveDialog(first.app, songPath);
  await first.page.keyboard.press('Control+s');
  await expect(first.page.getByTestId('save-status')).toHaveText(/Guardado/u);

  // Back to the welcome screen from the song menu.
  await first.page.getByRole('button', { name: /^Menú de la canción/u }).click();
  await first.page.getByRole('menuitem', { name: 'Cerrar canción' }).click();
  await expect(first.welcome).toBeVisible();
  await expect(first.page.getByText('Continuar donde lo dejaste')).toBeVisible();
  await expect(first.page.getByText('6 páginas · 15 personas').first()).toBeVisible();
  await killApp(first.app);

  const second = await start(userData);
  const recent = second.page.getByRole('list', { name: 'Recientes' });
  await expect(recent.getByRole('button', { name: /^Acto 1 · Escena del baile/u })).toBeVisible();
  await second.page.getByTestId('welcome-continue').click();
  await expect(second.page.getByText('Página 1 de 6')).toBeVisible();
  await expect(second.page.getByTestId('save-status')).toHaveText(/Guardado/u);
});

test('closing a song with unsaved changes asks first, and recents can be removed', async () => {
  const userData = tempUserData();
  const songPath = join(tempDir(), 'Borrador.markbook');
  const { app, page, welcome } = await start(userData);
  await page.getByRole('button', { name: /^Canción de ejemplo/u }).click();
  await stubSaveDialog(app, songPath);
  await page.keyboard.press('Control+s');
  await expect(page.getByTestId('save-status')).toHaveText(/Guardado/u);
  await page.keyboard.press('Control+Enter');
  await expect(page.getByTestId('save-status')).toHaveText('Cambios sin guardar');

  await page.getByRole('button', { name: /^Menú de la canción/u }).click();
  await page.getByRole('menuitem', { name: 'Cerrar canción' }).click();
  await page.getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByText('Página 2 de 7')).toBeVisible();

  await page.getByRole('button', { name: /^Menú de la canción/u }).click();
  await page.getByRole('menuitem', { name: 'Cerrar canción' }).click();
  await page.getByRole('button', { name: 'No guardar' }).click();
  await expect(welcome).toBeVisible();
  // The file on disk still has the saved 6 pages.
  await expect(page.getByText('6 páginas · 15 personas').first()).toBeVisible();

  await page.getByRole('button', { name: 'Quitar «Acto 1 · Escena del baile» de recientes' }).click();
  await expect(page.getByText('Te damos la bienvenida a Markbook')).toBeVisible();
});
