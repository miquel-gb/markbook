import { expect, test, type ElectronApplication } from '@playwright/test';
import { killApp, launchEditor } from './helpers';

const apps: ElectronApplication[] = [];
test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

test('the stage zooms with the keyboard, the toolbar and Ctrl+wheel, and scrolls when zoomed', async () => {
  const launched = await launchEditor();
  apps.push(launched.app);
  const { page } = launched;
  const level = page.getByTestId('zoom-level');
  const scroller = page.getByTestId('stage-scroll');
  const stageWidth = async (): Promise<number> => (await page.getByTestId('stage').boundingBox())?.width ?? 0;
  const canScroll = (): Promise<boolean> => scroller.evaluate((el) => el.scrollWidth > el.clientWidth + 1);

  await expect(level).toHaveText('Zoom 100%');
  const fitted = await stageWidth();
  expect(await canScroll()).toBe(false);

  await page.keyboard.press('Control+=');
  await expect(level).toHaveText('Zoom 125%');
  await page.getByRole('button', { name: 'Acercar (Ctrl++)' }).click();
  await expect(level).toHaveText('Zoom 150%');
  await expect.poll(stageWidth).toBeGreaterThan(fitted * 1.45);
  expect(await canScroll()).toBe(true);

  // Ctrl+wheel zooms around the pointer.
  const box = await scroller.boundingBox();
  if (!box) throw new Error('no scroller');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.mouse.wheel(0, -300);
  await page.keyboard.up('Control');
  await expect
    .poll(async () => Number((await level.textContent())?.replace(/\D/gu, '')))
    .toBeGreaterThan(150);

  await page.keyboard.press('Control+0');
  await expect(level).toHaveText('Zoom 100%');
  await expect.poll(stageWidth).toBeCloseTo(fitted, 0);
  await expect(page.getByRole('button', { name: 'Alejar (Ctrl+-)' })).toBeDisabled();
});
