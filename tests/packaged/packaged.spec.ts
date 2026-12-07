import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { _electron as electron, expect, test } from '@playwright/test';
import { tempDir } from '../e2e/helpers';

/** The unpacked app electron-builder leaves next to the installer. */
function packagedExecutable(): string {
  // Playwright runs from the project root.
  const release = resolve('release');
  const candidates = {
    win32: [join(release, 'win-unpacked', 'Markbook.exe')],
    darwin: [
      join(release, 'mac-universal', 'Markbook.app', 'Contents', 'MacOS', 'Markbook'),
      join(release, 'mac', 'Markbook.app', 'Contents', 'MacOS', 'Markbook'),
    ],
    linux: [join(release, 'linux-unpacked', 'markbook')],
  }[process.platform as 'win32' | 'darwin' | 'linux'];
  const found = candidates?.find((path) => existsSync(path));
  if (!found) throw new Error(`No packaged app in ${release}: run "npm run dist" first`);
  return found;
}

test('the packaged app starts, shows the welcome screen and opens the example song', async () => {
  const app = await electron.launch({
    executablePath: packagedExecutable(),
    env: { ...process.env, MARKBOOK_USER_DATA: tempDir('markbook-packaged-') },
  });
  try {
    const page = await app.firstWindow();
    await expect(page).toHaveTitle('Markbook');
    await expect(page.getByText('Te damos la bienvenida a Markbook')).toBeVisible();
    await page.getByRole('button', { name: /^Canción de ejemplo/u }).click();
    await expect(page.getByTestId('stage').locator('canvas').first()).toBeVisible();
    await expect(page.getByText(/^Página 1 de \d+$/u)).toBeVisible();
  } finally {
    await app.close();
  }
});
