import { app, type BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { es } from '@shared/i18n/es';
import type { MenuCommand } from '@shared/ipc';
import { fileMenuItems } from './menuItems';

/**
 * Application menu.
 * - Windows/Linux: no menu bar; every shortcut is handled by the renderer, so Electron's
 *   default accelerators (Ctrl+Z → native undo, Ctrl+R → reload…) do not interfere.
 * - macOS: the app menu, File (song commands), Edit (Cmd+C/V/X/A in text fields), Window and
 *   Help. Undo/redo are left out of Edit on purpose so Cmd+Z reaches the app's own history.
 */
export function setupApplicationMenu(send: (command: MenuCommand) => void): void {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const { file, help } = fileMenuItems(send);
  const template: MenuItemConstructorOptions[] = [
    { role: 'appMenu' },
    { label: es.appMenu.file, submenu: file },
    {
      role: 'editMenu',
      submenu: [{ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }],
    },
    { role: 'windowMenu' },
    { role: 'help', label: es.appMenu.help, submenu: help },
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
