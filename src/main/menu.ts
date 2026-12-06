import { app, type BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';

/**
 * Application menu.
 * - Windows/Linux: no menu bar; every shortcut is handled by the renderer, so Electron's
 *   default accelerators (Ctrl+Z → native undo, Ctrl+R → reload…) do not interfere.
 * - macOS: a minimal menu is needed for Cmd+C/V/X/A in text fields and Cmd+Q. Undo/redo are
 *   left out on purpose so Cmd+Z reaches the app's own undo history.
 * A full menu (file operations) arrives with persistence in phase 3.
 */
export function setupApplicationMenu(): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const template: MenuItemConstructorOptions[] = [
    { role: 'appMenu' },
    {
      role: 'editMenu',
      submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

/** Development helpers without a menu: F12 / Ctrl+Shift+I toggle DevTools, Ctrl+R reloads. */
export function attachDevShortcuts(win: BrowserWindow): void {
  if (app.isPackaged) return;
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const mod = input.control || input.meta;
    if (input.key === 'F12' || (mod && input.shift && input.key.toLowerCase() === 'i')) {
      win.webContents.toggleDevTools();
      event.preventDefault();
    } else if (mod && !input.shift && input.key.toLowerCase() === 'r') {
      win.webContents.reload();
      event.preventDefault();
    }
  });
}
