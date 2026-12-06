import { app, BrowserWindow } from 'electron';
import { registerIpcHandlers } from './ipc';
import { attachDevShortcuts, setupApplicationMenu } from './menu';
import { createMainWindow } from './window';

// Tests (and anyone who wants a clean profile) can isolate the user data folder.
const userDataOverride = process.env['COREO_USER_DATA'];
if (userDataOverride) app.setPath('userData', userDataOverride);

void app.whenReady().then(() => {
  setupApplicationMenu();
  registerIpcHandlers();
  attachDevShortcuts(createMainWindow());

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) attachDevShortcuts(createMainWindow());
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
