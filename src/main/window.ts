import { join } from 'node:path';
import { BrowserWindow, screen, shell } from 'electron';
import icon from '../../build/icon.png?asset';
import { loadWindowState, restorableBounds, saveWindowState } from './windowState';

export const APP_BACKGROUND = '#0b0b0d';
/** Window icon (title bar and, in development, the taskbar); the installer uses the same file. */
export const APP_ICON = icon;

/** Smallest window the layout is designed for. */
const MIN_SIZE = { width: 1024, height: 640 };
/** Share of the screen's work area the window takes when it opens. */
const SCREEN_SHARE = 0.9;
/** Widest opening shape (width / height), for ultra-wide screens. */
const MAX_ASPECT = 1.75;

/** Windows whose close the renderer has already approved (or that must close regardless). */
const closeApproved = new WeakSet<BrowserWindow>();

/**
 * The main window. It opens where it was left (size, position, maximised) if that is still on a
 * screen, and otherwise centred at the default size. `userDataDir` holds the remembered state.
 */
export function createMainWindow(userDataDir: string): BrowserWindow {
  const saved = loadWindowState(userDataDir);
  const bounds = restorableBounds(
    saved,
    screen.getAllDisplays().map((d) => d.workArea),
    MIN_SIZE,
  );
  const win = new BrowserWindow({
    ...(bounds ?? { ...initialSize(), center: true }),
    minWidth: MIN_SIZE.width,
    minHeight: MIN_SIZE.height,
    icon: APP_ICON,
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

  win.once('ready-to-show', () => {
    if (bounds && saved?.maximized) win.maximize();
    win.show();
  });
  // Remember the window for the next run. Full screen (presentation) is not a size to keep.
  win.on('close', () => {
    if (win.isFullScreen() || win.isMinimized()) return;
    saveWindowState(userDataDir, { ...win.getNormalBounds(), maximized: win.isMaximized() });
  });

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

/**
 * Opening size: 90 % of the main screen's work area, so the stage gets as much room as possible
 * without covering the whole screen. On very wide screens the width is kept to 1.75 × the
 * height (the 16:9 stage plus the side panels). Never smaller than the minimum.
 */
function initialSize(): { width: number; height: number } {
  const area = screen.getPrimaryDisplay().workAreaSize;
  const height = Math.round(area.height * SCREEN_SHARE);
  const width = Math.min(Math.round(area.width * SCREEN_SHARE), Math.round(height * MAX_ASPECT));
  return { width: Math.max(MIN_SIZE.width, width), height: Math.max(MIN_SIZE.height, height) };
}

/** Closes the window for real after the renderer approved it. */
export function confirmClose(win: BrowserWindow): void {
  closeApproved.add(win);
  win.close();
}
