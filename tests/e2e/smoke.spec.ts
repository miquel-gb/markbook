import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test';
import type { CoreoApi } from '@shared/ipc';

let app: ElectronApplication;
let window: Page;

test.beforeAll(async () => {
  app = await electron.launch({ args: ['.'] });
  window = await app.firstWindow();
  await window.waitForLoadState('domcontentloaded');
});

test.afterAll(async () => {
  await app.close();
});

test('opens the editor with the four zones and a 16:9 stage', async () => {
  await expect(window.getByRole('toolbar')).toBeVisible();
  await expect(window.getByRole('complementary', { name: 'Páginas' })).toBeVisible();
  await expect(window.getByRole('complementary', { name: 'Notas' })).toBeVisible();

  const stage = window.getByTestId('stage').locator('canvas').first();
  await expect(stage).toBeVisible();
  const box = await stage.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.width ?? 0) / (box?.height ?? 1)).toBeCloseTo(16 / 9, 1);
});

test('exposes the typed preload API without Node access', async () => {
  const info = await window.evaluate(() => (globalThis as unknown as { coreo: CoreoApi }).coreo.getAppInfo());
  expect(info.version).toMatch(/\d+\.\d+\.\d+/u);
  const hasRequire = await window.evaluate(() => typeof (globalThis as { require?: unknown }).require);
  expect(hasRequire).toBe('undefined');
});

test('selecting a thumbnail changes the current page', async () => {
  await window.getByRole('button', { name: /Puente/u }).click();
  await expect(window.getByText('Página 5 de 6')).toBeVisible();
});

test('hiding the sidebar widens the stage', async () => {
  const stage = window.getByTestId('stage');
  const before = (await stage.boundingBox())?.width ?? 0;
  await window.getByRole('button', { name: /Mostrar\/ocultar barra lateral/u }).click();
  await expect(window.getByRole('complementary', { name: 'Notas' })).toBeHidden();
  await expect.poll(async () => (await stage.boundingBox())?.width ?? 0).toBeGreaterThan(before);
});
