import { join } from 'node:path';
import { BrowserWindow, screen, shell } from 'electron';
import { es } from '@shared/i18n/es';
import { attachDevShortcuts } from './menu';
import { APP_BACKGROUND, APP_ICON } from './window';

/** Hash of the renderer page that shows the manual instead of the app. */
export const MANUAL_HASH = 'manual';

let manualWindow: BrowserWindow | null = null;

/**
 * Opens the user manual in its own window, beside the app, or brings it to the front if it is
 * already open. It is not a child of the main window, so it moves, resizes and minimises on its
 * own and can stay visible next to the app (on a second screen, for example).
 */
export function openManualWindow(beside: BrowserWindow | null): BrowserWindow {
  if (manualWindow && !manualWindow.isDestroyed()) {
    if (manualWindow.isMinimized()) manualWindow.restore();
    manualWindow.focus();
    return manualWindow;
  }
  const win = new BrowserWindow({
    ...initialBounds(beside),
    minWidth: 480,
    minHeight: 400,
    show: false,
    backgroundColor: APP_BACKGROUND,
    icon: APP_ICON,
    title: `${es.help.manual} · ${es.app.name}`,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  manualWindow = win;
  win.on('closed', () => {
    if (manualWindow === win) manualWindow = null;
  });
  win.once('ready-to-show', () => win.show());
  attachDevShortcuts(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//u.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) void win.loadURL(`${devUrl}#${MANUAL_HASH}`);
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: MANUAL_HASH });
  return win;
}

/** Closes the manual window, if open (when the app's main window closes). */
export function closeManualWindow(): void {
  if (manualWindow && !manualWindow.isDestroyed()) manualWindow.close();
  manualWindow = null;
}

/** 900 px wide, as tall as the screen allows, to the right of the main window if it fits. */
function initialBounds(beside: BrowserWindow | null): Partial<Electron.Rectangle> {
  const width = 900;
  if (!beside || beside.isDestroyed()) return { width, height: 860 };
  const main = beside.getBounds();
  const area = screen.getDisplayMatching(main).workArea;
  const height = Math.min(900, area.height);
  const y = Math.max(area.y, Math.min(main.y, area.y + area.height - height));
  const right = main.x + main.width;
  const x = right + width <= area.x + area.width ? right : area.x + area.width - width;
  return { x: Math.max(area.x, x), y, width, height };
}
