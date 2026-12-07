import { resolve } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { RecentFiles } from './files/recent';
import { LibraryStore } from './files/library';
import { RecoveryStore } from './files/recovery';
import { hasSongExtension } from './files/songFiles';
import { registerIpcHandlers, sendEvent } from './ipc';
import { closeManualWindow } from './manualWindow';
import { attachDevShortcuts, setupApplicationMenu } from './menu';
import { createMainWindow } from './window';

const DEFAULT_AUTOSAVE_MS = 30_000;

// Tests (and anyone who wants a clean profile) can isolate the user data folder.
const userDataOverride = process.env['MARKBOOK_USER_DATA'];
if (userDataOverride) app.setPath('userData', userDataOverride);

/** First argument that looks like a .markbook file (double click / "Open with" passes it in argv). */
function findSongArgument(argv: readonly string[]): string | null {
  const arg = argv.slice(1).find((a) => !a.startsWith('-') && hasSongExtension(a));
  return arg ? resolve(arg) : null;
}

let mainWindow: BrowserWindow | null = null;
let pendingFile: string | null = findSongArgument(process.argv);

function openFileInApp(path: string): void {
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    sendEvent(mainWindow, 'app:openFile', path);
  } else {
    pendingFile = path;
  }
}

function openMainWindow(): void {
  mainWindow = createMainWindow(app.getPath('userData'));
  attachDevShortcuts(mainWindow);
  mainWindow.on('closed', () => {
    mainWindow = null;
    // The manual belongs to the app: it does not keep Markbook running on its own.
    closeManualWindow();
  });
}

if (!app.requestSingleInstanceLock()) {
  // Another Markbook is running: it receives our argv through 'second-instance'.
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const file = findSongArgument(argv);
    if (file) openFileInApp(file);
    else if (mainWindow) mainWindow.focus();
  });

  // macOS sends files through this event (also before the app is ready).
  app.on('open-file', (event, path) => {
    event.preventDefault();
    openFileInApp(path);
  });

  // Windows groups taskbar buttons and picks their icon by this id (it matches the installer's
  // appId; without it, development runs show Electron's icon).
  if (process.platform === 'win32') app.setAppUserModelId('app.markbook.desktop');

  void app.whenReady().then(() => {
    const userData = app.getPath('userData');
    const autosave = Number(process.env['MARKBOOK_AUTOSAVE_MS']);
    setupApplicationMenu((command) => {
      if (mainWindow) sendEvent(mainWindow, 'app:menuCommand', command);
    });
    registerIpcHandlers({
      getWindow: () => mainWindow,
      recent: new RecentFiles(userData),
      recovery: new RecoveryStore(userData),
      library: new LibraryStore(userData),
      takeStartupFile: () => {
        const file = pendingFile;
        pendingFile = null;
        return file;
      },
      autosaveMs: Number.isFinite(autosave) && autosave > 0 ? autosave : DEFAULT_AUTOSAVE_MS,
    });
    openMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) openMainWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
