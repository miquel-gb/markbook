/**
 * Typed IPC contract between the renderer (via preload) and the main process.
 * Every invoke channel lists its argument tuple and its resolved result;
 * events (main → renderer) list their payload tuple.
 */
import type { Asset, Song } from './model/types';
import type { LibraryPerson } from './ops/library';
import type { RepairCode, SongFileError } from './schema/songFile';

export interface AppInfo {
  version: string;
  /** Node's process.platform: "win32", "darwin", "linux"… */
  platform: string;
  /** Interval between recovery copies of unsaved changes, in ms. */
  autosaveMs: number;
}

export type FileErrorCode = SongFileError['code'] | 'readFailed' | 'writeFailed' | 'notFound';

export interface FileError {
  code: FileErrorCode;
  details?: string;
}

export type OpenSongResult =
  | { status: 'ok'; path: string; song: Song; repairs: RepairCode[]; migratedFrom?: number }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; error: FileError };

export interface SaveSongRequest {
  song: Song;
  /** null shows the "Save as" dialog. */
  path: string | null;
}

export type SaveSongResult =
  | { status: 'ok'; path: string; savedAt: string }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; error: FileError };

export type ImageErrorCode = 'unsupportedImage' | 'imageTooLarge' | 'readFailed';

/** An image picked to use as a background (not yet part of the song: the renderer gives it an id). */
export type PickImageResult =
  | { status: 'ok'; image: Omit<Asset, 'id'> }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; error: { code: ImageErrorCode; details?: string } };

export type PickTextResult =
  | { status: 'ok'; path: string; text: string }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; details?: string };

/** Another song read only to copy its cast (not opened, not added to recents). */
export type PickSongResult =
  | { status: 'ok'; path: string; song: Song }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; error: FileError };

export interface ExportFile {
  name: string;
  data: Uint8Array;
}

export type ExportResult =
  | { status: 'ok'; path: string }
  | { status: 'cancelled' }
  | { status: 'error'; path: string; details?: string };

export interface RecentFile {
  path: string;
  title: string;
  openedAt: string;
  /** Counts shown on the welcome screen (missing in entries from older versions). */
  pageCount?: number;
  peopleCount?: number;
  exists: boolean;
}

/** Copy of unsaved work, written periodically so it can be recovered after a crash. */
export interface RecoverySnapshot {
  song: Song;
  /** File the song belongs to, or null if it was never saved. */
  path: string | null;
  savedAt: string;
}

export interface DocumentState {
  dirty: boolean;
  path: string | null;
}

export interface IpcContract {
  'app:getInfo': { args: []; result: AppInfo };
  'app:getStartupFile': { args: []; result: string | null };
  'file:open': { args: [path?: string]; result: OpenSongResult };
  'file:save': { args: [request: SaveSongRequest]; result: SaveSongResult };
  'recent:list': { args: []; result: RecentFile[] };
  'recent:remove': { args: [path: string]; result: void };
  'recovery:write': { args: [snapshot: RecoverySnapshot]; result: void };
  'recovery:read': { args: []; result: RecoverySnapshot | null };
  'recovery:clear': { args: []; result: void };
  'window:setDocumentState': { args: [state: DocumentState]; result: void };
  'window:confirmClose': { args: []; result: void };
  /** Shows the open dialog for an image (or reads `path`, e.g. a dropped file). */
  'image:pick': { args: [path?: string]; result: PickImageResult };
  'library:read': { args: []; result: LibraryPerson[] };
  'library:write': { args: [people: LibraryPerson[]]; result: void };
  'csv:pick': { args: []; result: PickTextResult };
  'song:pickForCast': { args: []; result: PickSongResult };
  /** Shows the save dialog (suggesting `fileName` in Documents) and writes the PDF. */
  'export:savePdf': { args: [data: Uint8Array, fileName: string]; result: ExportResult };
  /** Asks for a folder and writes the files in a new sub-folder named `folderName`. */
  'export:saveImages': { args: [files: ExportFile[], folderName: string]; result: ExportResult };
  'shell:openPath': { args: [path: string]; result: void };
  'window:setFullScreen': { args: [fullScreen: boolean]; result: void };
  /** Opens the user manual in its own window (or brings it to the front). */
  'manual:open': { args: []; result: void };
}

export interface IpcEvents {
  /** The user tried to close the window; the renderer decides (unsaved changes) and confirms. */
  'app:closeRequested': [];
  /** A .markbook file was opened from the OS while the app is running (double click, second instance). */
  'app:openFile': [path: string];
  /** A command chosen in the native application menu (macOS). */
  'app:menuCommand': [command: MenuCommand];
}

/** Commands of the native File / Help menus (macOS). */
export const MENU_COMMANDS = [
  'newSong',
  'open',
  'save',
  'saveAs',
  'exportPdf',
  'exportImages',
  'present',
  'close',
  'manual',
] as const;
export type MenuCommand = (typeof MENU_COMMANDS)[number];

export type IpcChannel = keyof IpcContract;
export type IpcArgs<C extends IpcChannel> = IpcContract[C]['args'];
export type IpcResult<C extends IpcChannel> = IpcContract[C]['result'];
export type IpcEvent = keyof IpcEvents;

/** API exposed on `window.markbook` by the preload script. */
export interface MarkbookApi {
  getAppInfo(): Promise<AppInfo>;
  getStartupFile(): Promise<string | null>;
  openSong(path?: string): Promise<OpenSongResult>;
  saveSong(request: SaveSongRequest): Promise<SaveSongResult>;
  listRecent(): Promise<RecentFile[]>;
  removeRecent(path: string): Promise<void>;
  writeRecovery(snapshot: RecoverySnapshot): Promise<void>;
  readRecovery(): Promise<RecoverySnapshot | null>;
  clearRecovery(): Promise<void>;
  setDocumentState(state: DocumentState): Promise<void>;
  confirmClose(): Promise<void>;
  pickImage(path?: string): Promise<PickImageResult>;
  readLibrary(): Promise<LibraryPerson[]>;
  writeLibrary(people: LibraryPerson[]): Promise<void>;
  pickCsv(): Promise<PickTextResult>;
  pickSongForCast(): Promise<PickSongResult>;
  savePdf(data: Uint8Array, fileName: string): Promise<ExportResult>;
  saveImages(files: ExportFile[], folderName: string): Promise<ExportResult>;
  openPath(path: string): Promise<void>;
  setFullScreen(fullScreen: boolean): Promise<void>;
  openManual(): Promise<void>;
  /** Absolute path of a file dropped on the window (empty string if it has none). */
  getPathForFile(file: File): string;
  onCloseRequested(listener: () => void): () => void;
  onMenuCommand(listener: (command: MenuCommand) => void): () => void;
  onOpenFile(listener: (path: string) => void): () => void;
}
