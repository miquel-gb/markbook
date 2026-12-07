import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  app,
  type BrowserWindow,
  dialog,
  ipcMain,
  type OpenDialogOptions,
  type SaveDialogOptions,
  shell,
} from 'electron';
import { es } from '@shared/i18n/es';
import type {
  IpcArgs,
  IpcChannel,
  IpcEvent,
  IpcEvents,
  IpcResult,
  ExportFile,
  ExportResult,
  OpenSongResult,
  PickImageResult,
  PickSongResult,
  PickTextResult,
  SaveSongResult,
} from '@shared/ipc';
import { IMAGE_MIME_TYPES } from '@shared/backgrounds';
import type { Song } from '@shared/model/types';
import { SONG_FILE_EXTENSION } from '@shared/schema/songFile';
import type { RecentFiles } from './files/recent';
import type { RecoveryStore } from './files/recovery';
import { readImageFile } from './files/images';
import type { LibraryStore } from './files/library';
import { errorMessage } from './files/fsUtils';
import {
  fileNameForTitle,
  hasSongExtension,
  readSongFile,
  safeFileName,
  writeSongFile,
} from './files/songFiles';
import { openManualWindow } from './manualWindow';
import { confirmClose } from './window';

export interface MainContext {
  getWindow: () => BrowserWindow | null;
  recent: RecentFiles;
  recovery: RecoveryStore;
  library: LibraryStore;
  /** Returns (once) the .markbook file the app was launched with, if any. */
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

async function rememberFile(ctx: MainContext, path: string, song: Song): Promise<void> {
  const summary = { title: song.title, pageCount: song.pages.length, peopleCount: song.people.length };
  await ctx.recent.add(path, summary).catch(() => undefined);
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
  await rememberFile(ctx, path, result.song);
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
  await rememberFile(ctx, path, request.song);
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

/** Files and folders exported in this session: the only paths the renderer may ask to open. */
const exportedPaths = new Set<string>();

/** Largest CSV accepted for importing people. */
const MAX_CSV_BYTES = 1024 * 1024;

async function showOpen(ctx: MainContext, options: OpenDialogOptions): Promise<string | null> {
  const win = ctx.getWindow();
  const choice = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  return choice.canceled ? null : (choice.filePaths[0] ?? null);
}

async function showSave(ctx: MainContext, options: SaveDialogOptions): Promise<string | null> {
  const win = ctx.getWindow();
  const choice = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  return choice.canceled || !choice.filePath ? null : choice.filePath;
}

async function pickCsv(ctx: MainContext): Promise<PickTextResult> {
  const path = await showOpen(ctx, {
    title: es.nativeDialogs.csvTitle,
    filters: [{ name: es.nativeDialogs.csvFilter, extensions: ['csv', 'txt'] }],
    properties: ['openFile'],
  });
  if (!path) return { status: 'cancelled' };
  try {
    if ((await stat(path)).size > MAX_CSV_BYTES) return { status: 'error', path, details: 'File too large' };
    return { status: 'ok', path, text: await readFile(path, 'utf8') };
  } catch (err) {
    return { status: 'error', path, details: errorMessage(err) };
  }
}

async function pickSongForCast(ctx: MainContext): Promise<PickSongResult> {
  const path = await showOpen(ctx, {
    title: es.nativeDialogs.castSongTitle,
    filters: FILE_FILTERS,
    properties: ['openFile'],
  });
  if (!path) return { status: 'cancelled' };
  const result = await readSongFile(path);
  return result.ok
    ? { status: 'ok', path, song: result.song }
    : { status: 'error', path, error: result.error };
}

async function savePdf(ctx: MainContext, data: Uint8Array, fileName: string): Promise<ExportResult> {
  const chosen = await showSave(ctx, {
    title: es.nativeDialogs.pdfTitle,
    filters: [{ name: es.nativeDialogs.pdfFilter, extensions: ['pdf'] }],
    defaultPath: join(app.getPath('documents'), `${safeFileName(fileName)}.pdf`),
  });
  if (!chosen) return { status: 'cancelled' };
  const path = chosen.toLowerCase().endsWith('.pdf') ? chosen : `${chosen}.pdf`;
  try {
    await writeFile(path, data);
    exportedPaths.add(path);
    return { status: 'ok', path };
  } catch (err) {
    return { status: 'error', path, details: errorMessage(err) };
  }
}

/** A sub-folder name of `parent` that does not exist yet: "Name", "Name (2)"… */
async function freeFolder(parent: string, name: string): Promise<string> {
  for (let i = 1; ; i++) {
    const candidate = join(parent, i === 1 ? name : `${name} (${i})`);
    const exists = await stat(candidate).then(
      () => true,
      () => false,
    );
    if (!exists) return candidate;
  }
}

async function saveImages(ctx: MainContext, files: ExportFile[], folderName: string): Promise<ExportResult> {
  const parent = await showOpen(ctx, {
    title: es.nativeDialogs.imagesFolderTitle,
    buttonLabel: es.nativeDialogs.imagesFolderButton,
    defaultPath: app.getPath('documents'),
    properties: ['openDirectory', 'createDirectory'],
  });
  if (!parent) return { status: 'cancelled' };
  const dir = await freeFolder(parent, safeFileName(folderName));
  try {
    await mkdir(dir, { recursive: true });
    for (const file of files) await writeFile(join(dir, safeFileName(file.name, 'imagen.png')), file.data);
    exportedPaths.add(dir);
    return { status: 'ok', path: dir };
  } catch (err) {
    return { status: 'error', path: dir, details: errorMessage(err) };
  }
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
  handle('library:read', () => ctx.library.read());
  handle('library:write', (people) => ctx.library.write(people));
  handle('csv:pick', () => pickCsv(ctx));
  handle('song:pickForCast', () => pickSongForCast(ctx));
  handle('export:savePdf', (data, fileName) => savePdf(ctx, data, fileName));
  handle('export:saveImages', (files, folderName) => saveImages(ctx, files, folderName));
  handle('shell:openPath', async (path) => {
    if (exportedPaths.has(path)) await shell.openPath(path);
  });
  handle('window:setFullScreen', (fullScreen) => ctx.getWindow()?.setFullScreen(fullScreen));
  handle('manual:open', () => {
    openManualWindow(ctx.getWindow());
  });
  handle('window:confirmClose', () => {
    const win = ctx.getWindow();
    if (win) confirmClose(win);
  });
}
