import { join } from 'node:path';
import { app, type BrowserWindow, dialog, ipcMain } from 'electron';
import { es } from '@shared/i18n/es';
import type {
  IpcArgs,
  IpcChannel,
  IpcEvent,
  IpcEvents,
  IpcResult,
  OpenSongResult,
  PickImageResult,
  SaveSongResult,
} from '@shared/ipc';
import { IMAGE_MIME_TYPES } from '@shared/backgrounds';
import { SONG_FILE_EXTENSION } from '@shared/schema/songFile';
import type { RecentFiles } from './files/recent';
import type { RecoveryStore } from './files/recovery';
import { readImageFile } from './files/images';
import { fileNameForTitle, hasSongExtension, readSongFile, writeSongFile } from './files/songFiles';
import { confirmClose } from './window';

export interface MainContext {
  getWindow: () => BrowserWindow | null;
  recent: RecentFiles;
  recovery: RecoveryStore;
  /** Returns (once) the .coreo file the app was launched with, if any. */
  takeStartupFile: () => string | null;
  autosaveMs: number;
}

const FILE_FILTERS = [{ name: es.nativeDialogs.fileFilter, extensions: [SONG_FILE_EXTENSION] }];

function handle<C extends IpcChannel>(
  channel: C,
  handler: (...args: IpcArgs<C>) => IpcResult<C> | Promise<IpcResult<C>>,
): void {
  ipcMain.handle(channel, (_event, ...args: unknown[]) => handler(...(args as IpcArgs<C>)));
}

/** Sends a typed event to the renderer of `win`. */
export function sendEvent<E extends IpcEvent>(win: BrowserWindow, event: E, ...args: IpcEvents[E]): void {
  if (!win.isDestroyed()) win.webContents.send(event, ...args);
}

async function rememberFile(ctx: MainContext, path: string, title: string): Promise<void> {
  await ctx.recent.add(path, title).catch(() => undefined);
  app.addRecentDocument(path);
}

async function openSong(ctx: MainContext, requestedPath?: string): Promise<OpenSongResult> {
  let path = requestedPath;
  if (!path) {
    const win = ctx.getWindow();
    const options = {
      title: es.nativeDialogs.openTitle,
      filters: FILE_FILTERS,
      properties: ['openFile' as const],
    };
    const choice = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    path = choice.filePaths[0];
    if (choice.canceled || !path) return { status: 'cancelled' };
  }
  const result = await readSongFile(path);
  if (!result.ok) {
    if (result.error.code === 'notFound') await ctx.recent.remove(path).catch(() => undefined);
    return { status: 'error', path, error: result.error };
  }
  await rememberFile(ctx, path, result.song.title);
  return {
    status: 'ok',
    path,
    song: result.song,
    repairs: result.repairs,
    ...(result.migratedFrom !== undefined ? { migratedFrom: result.migratedFrom } : {}),
  };
}

async function saveSong(ctx: MainContext, request: IpcArgs<'file:save'>[0]): Promise<SaveSongResult> {
  let path = request.path;
  if (!path) {
    const win = ctx.getWindow();
    const options = {
      title: es.nativeDialogs.saveTitle,
      filters: FILE_FILTERS,
      defaultPath: join(app.getPath('documents'), fileNameForTitle(request.song.title)),
    };
    const choice = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
    if (choice.canceled || !choice.filePath) return { status: 'cancelled' };
    path = hasSongExtension(choice.filePath) ? choice.filePath : `${choice.filePath}.${SONG_FILE_EXTENSION}`;
  }
  const result = await writeSongFile(path, request.song);
  if (!result.ok) return { status: 'error', path, error: result.error };
  await rememberFile(ctx, path, request.song.title);
  await ctx.recovery.clear().catch(() => undefined);
  return { status: 'ok', path, savedAt: result.savedAt };
}

async function pickImage(ctx: MainContext, requestedPath?: string): Promise<PickImageResult> {
  let path = requestedPath;
  if (!path) {
    const win = ctx.getWindow();
    const options = {
      title: es.nativeDialogs.imageTitle,
      filters: [{ name: es.nativeDialogs.imageFilter, extensions: Object.keys(IMAGE_MIME_TYPES) }],
      properties: ['openFile' as const],
    };
    const choice = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    path = choice.filePaths[0];
    if (choice.canceled || !path) return { status: 'cancelled' };
  }
  const result = await readImageFile(path);
  return result.ok ? { status: 'ok', image: result.image } : { status: 'error', path, error: result.error };
}

export function registerIpcHandlers(ctx: MainContext): void {
  handle('app:getInfo', () => ({
    version: app.getVersion(),
    platform: process.platform,
    autosaveMs: ctx.autosaveMs,
  }));
  handle('app:getStartupFile', () => ctx.takeStartupFile());
  handle('file:open', (path) => openSong(ctx, path));
  handle('file:save', (request) => saveSong(ctx, request));
  handle('recent:list', () => ctx.recent.list());
  handle('recent:remove', (path) => ctx.recent.remove(path));
  handle('recovery:write', (snapshot) => ctx.recovery.write(snapshot));
  handle('recovery:read', () => ctx.recovery.read());
  handle('recovery:clear', () => ctx.recovery.clear());
  handle('window:setDocumentState', ({ dirty, path }) => {
    const win = ctx.getWindow();
    if (!win || process.platform !== 'darwin') return;
    win.setDocumentEdited(dirty);
    win.setRepresentedFilename(path ?? '');
  });
  handle('image:pick', (path) => pickImage(ctx, path));
  handle('window:confirmClose', () => {
    const win = ctx.getWindow();
    if (win) confirmClose(win);
  });
}
