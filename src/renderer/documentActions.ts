/**
 * Document lifecycle: open, save, new, close, recovery. Talks to the main process through
 * `window.markbook` and keeps songStore (content) and fileStore (where it lives) in sync.
 */
import { createDemoSong } from '@shared/fixtures/demoSong';
import type { Song } from '@shared/model/types';
import { createSong } from '@shared/ops/song';
import type { FileError, OpenSongResult } from '@shared/ipc';
import { format, t } from './i18n';
import { askChoice, showMessage } from './store/dialogStore';
import { isDirty, useFileStore } from './store/fileStore';
import { useLibraryStore } from './store/libraryStore';
import { useSongStore } from './store/songStore';
import { EMPTY_CLIPBOARD, useUiStore } from './store/uiStore';

const api = () => window.markbook;

function fileName(path: string): string {
  return path.split(/[\\/]/u).pop() ?? path;
}

export interface LoadOptions {
  path: string | null;
  /** True if the loaded song matches what is on disk (opened/saved); false for new or recovered songs. */
  clean: boolean;
}

/** Puts a song in the editor and resets per-document UI state. */
export function loadDocument(song: Song, { path, clean }: LoadOptions): void {
  useSongStore.getState().loadSong(song);
  useFileStore.setState({
    filePath: path,
    savedSong: clean ? song : null,
    lastSavedAt: clean && path ? Date.parse(song.updatedAt) || null : null,
    home: false,
  });
  useUiStore.setState({
    zoom: 1,
    selectedPersonIds: [],
    selectedAnnotationIds: [],
    selectedPageIds: [],
    clipboard: EMPTY_CLIPBOARD,
  });
}

async function showFileError(kind: 'open' | 'save', path: string, error: FileError): Promise<void> {
  const messages = t.files.openError;
  await showMessage({
    title: kind === 'open' ? messages.title : messages.saveTitle,
    message: format(messages[error.code], { file: fileName(path) }),
    ...(error.details ? { details: error.details } : {}),
    okLabel: t.files.ok,
  });
}

/** Saves the open song (asking where if needed). Resolves to true if it was saved. */
export async function saveDocument(saveAs = false): Promise<boolean> {
  const song = useSongStore.getState().song;
  const { filePath } = useFileStore.getState();
  const result = await api().saveSong({ song, path: saveAs ? null : filePath });
  if (result.status === 'cancelled') return false;
  if (result.status === 'error') {
    await showFileError('save', result.path, result.error);
    return false;
  }
  useFileStore.setState({ filePath: result.path, savedSong: song, lastSavedAt: Date.parse(result.savedAt) });
  void useLibraryStore.getState().recordSong(song);
  return true;
}

/**
 * If there are unsaved changes, asks Save / Don't save / Cancel.
 * Resolves to true if it is fine to replace or close the document.
 */
export async function confirmDiscardChanges(): Promise<boolean> {
  if (!isDirty()) return true;
  const title = useSongStore.getState().song.title || t.topBar.untitledSong;
  const u = t.files.unsaved;
  const answer = await askChoice({
    title: format(u.title, { title }),
    message: u.message,
    choices: [
      { id: 'cancel', label: u.cancel },
      { id: 'discard', label: u.discard, variant: 'danger' },
      { id: 'save', label: u.save, variant: 'primary' },
    ],
  });
  if (answer === 'save') return saveDocument();
  if (answer === 'discard') {
    await api().clearRecovery();
    return true;
  }
  return false;
}

async function applyOpenResult(result: OpenSongResult): Promise<boolean> {
  if (result.status === 'cancelled') return false;
  if (result.status === 'error') {
    await showFileError('open', result.path, result.error);
    return false;
  }
  loadDocument(result.song, { path: result.path, clean: true });
  if (result.repairs.length > 0) {
    // Repaired content differs from the file on disk: mark it as unsaved.
    useFileStore.setState({ savedSong: null });
    await showMessage({
      title: t.files.repaired.title,
      message: format(t.files.repaired.message, { title: result.song.title }),
      details: result.repairs.join(', '),
      okLabel: t.files.ok,
    });
  }
  return true;
}

/** Opens a song (shows the open dialog when no path is given). */
export async function openDocument(path?: string): Promise<boolean> {
  if (!(await confirmDiscardChanges())) return false;
  return applyOpenResult(await api().openSong(path));
}

/** Opens a path without asking about the current document (start-up). */
export async function openPathAtStartup(path: string, { quiet }: { quiet: boolean }): Promise<boolean> {
  const result = await api().openSong(path);
  if (quiet && result.status === 'error') return false;
  return applyOpenResult(result);
}

/** Replaces the document with a newly created song (unsaved). */
export async function startNewDocument(song: Song): Promise<boolean> {
  if (!(await confirmDiscardChanges())) return false;
  loadDocument(song, { path: null, clean: false });
  useUiStore.getState().setView('editor');
  return true;
}

/**
 * Shows the welcome screen. The editor keeps an empty placeholder song, so nothing of the
 * closed song (e.g. its cast in "Nueva canción") leaks into the next one.
 */
export function showWelcome(): void {
  loadDocument(createSong({ title: '' }), { path: null, clean: true });
  useFileStore.setState({ home: true });
  useUiStore.getState().setView('editor');
}

/** Closes the open song (asking about unsaved changes) and goes back to the welcome screen. */
export async function closeDocument(): Promise<boolean> {
  if (!(await confirmDiscardChanges())) return false;
  await api().clearRecovery();
  showWelcome();
  return true;
}

/** Opens the built-in example song (not saved anywhere until the user saves it). */
export function openExampleSong(): void {
  loadDocument(createDemoSong(), { path: null, clean: true });
  useUiStore.getState().setView('editor');
}

/** Called when the user closes the window. */
export async function handleCloseRequested(): Promise<void> {
  if (await confirmDiscardChanges()) {
    if (!isDirty()) await api().clearRecovery();
    await api().confirmClose();
  }
}
