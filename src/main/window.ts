import { join } from 'node:path';
import { BrowserWindow, shell } from 'electron';

export const APP_BACKGROUND = '#0b0b0d';

/** Windows whose close the renderer has already approved (or that must close regardless). */
const closeApproved = new WeakSet<BrowserWindow>();

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: APP_BACKGROUND,
    title: 'Markbook',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.once('ready-to-show', () => win.show());

  // Never open new Electron windows from the renderer; send http(s) links to the OS browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//u.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault();
  });

  // Closing asks the renderer first, which may prompt about unsaved changes and then calls
  // `window:confirmClose`. If the renderer is gone, close without asking.
  win.on('close', (event) => {
    if (closeApproved.has(win) || win.webContents.isCrashed()) return;
    event.preventDefault();
    win.webContents.send('app:closeRequested');
  });
  win.webContents.on('render-process-gone', () => closeApproved.add(win));

  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) {
    void win.loadURL(devUrl);
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'));
  }
  return win;
}

/** Closes the window for real after the renderer approved it. */
export function confirmClose(win: BrowserWindow): void {
  closeApproved.add(win);
  win.close();
}
