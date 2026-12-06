import type { MenuItemConstructorOptions } from 'electron';
import { es } from '@shared/i18n/es';
import type { MenuCommand } from '@shared/ipc';

/**
 * File and Help menus of the macOS menu bar. Each item sends a command to the renderer, which
 * runs the same action as its button or shortcut. Accelerators shown here are consumed by the
 * menu, so the renderer never sees those keys twice.
 */
export function fileMenuItems(send: (command: MenuCommand) => void): {
  file: MenuItemConstructorOptions[];
  help: MenuItemConstructorOptions[];
} {
  const m = es.songMenu;
  const item = (label: string, command: MenuCommand, accelerator?: string): MenuItemConstructorOptions => ({
    label,
    click: () => send(command),
    ...(accelerator ? { accelerator } : {}),
  });
  return {
    file: [
      item(m.newSong, 'newSong', 'CmdOrCtrl+N'),
      item(m.open, 'open', 'CmdOrCtrl+O'),
      { role: 'recentDocuments', submenu: [{ role: 'clearRecentDocuments' }] },
      { type: 'separator' },
      item(m.save, 'save', 'CmdOrCtrl+S'),
      item(m.saveAs, 'saveAs', 'Shift+CmdOrCtrl+S'),
      { type: 'separator' },
      item(m.exportPdf, 'exportPdf', 'CmdOrCtrl+P'),
      item(m.exportImages, 'exportImages'),
      item(m.present, 'present', 'F5'),
      { type: 'separator' },
      item(m.close, 'close'),
    ],
    help: [item(m.manual, 'manual', 'F1')],
  };
}
