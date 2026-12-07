import { runMenuCommand } from '../menuCommands';
import { useEffect, useRef } from 'react';
import type { Song } from '@shared/model/types';
import { hasSongFileName } from '../fileNames';
import { handleCloseRequested, openDocument } from '../documentActions';
import { t } from '../i18n';
import { useFileStore, useIsDirty } from '../store/fileStore';
import { useSongStore } from '../store/songStore';

const DEFAULT_AUTOSAVE_MS = 30_000;

/**
 * Wires the open document to the outside world: window title and dirty marker, crash-recovery
 * copies, closing the window, files opened from the OS and files dropped on the window.
 */
export function useDocumentLifecycle(): void {
  const dirty = useIsDirty();
  const title = useSongStore((s) => s.song.title);
  const filePath = useFileStore((s) => s.filePath);
  const ready = useFileStore((s) => s.ready);
  const home = useFileStore((s) => s.home);

  // Window title ("● Title — Markbook") and the native "edited" state on macOS.
  useEffect(() => {
    const name = title || t.topBar.untitledSong;
    document.title = home ? t.app.name : `${dirty ? '● ' : ''}${name} — ${t.app.name}`;
    void window.markbook.setDocumentState({ dirty: dirty && !home, path: home ? null : filePath });
  }, [dirty, title, filePath, home]);

  // Crash recovery: periodically copy unsaved work to the user data folder.
  const lastWritten = useRef<Song | null>(null);
  useEffect(() => {
    if (!ready) return;
    let timer: number | undefined;
    let cancelled = false;
    void window.markbook.getAppInfo().then(({ autosaveMs }) => {
      if (cancelled) return;
      timer = window.setInterval(() => {
        const song = useSongStore.getState().song;
        const { savedSong, filePath: path } = useFileStore.getState();
        if (song === savedSong) {
          // Back to the saved state (e.g. undo): the old copy is no longer needed.
          if (lastWritten.current) void window.markbook.clearRecovery();
          lastWritten.current = null;
          return;
        }
        if (song === lastWritten.current) return;
        lastWritten.current = song;
        void window.markbook.writeRecovery({ song, path, savedAt: new Date().toISOString() });
      }, autosaveMs || DEFAULT_AUTOSAVE_MS);
    });
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [ready]);

  // Events from the main process.
  useEffect(() => {
    const offClose = window.markbook.onCloseRequested(() => void handleCloseRequested());
    const offOpen = window.markbook.onOpenFile((path) => void openDocument(path));
    const offMenu = window.markbook.onMenuCommand(runMenuCommand);
    return () => {
      offClose();
      offOpen();
      offMenu();
    };
  }, []);

  // Dropping a .markbook file anywhere on the window opens it.
  useEffect(() => {
    const songFile = (e: DragEvent): File | undefined =>
      [...(e.dataTransfer?.files ?? [])].find((f) => hasSongFileName(f.name));
    const onDragOver = (e: DragEvent): void => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const onDrop = (e: DragEvent): void => {
      const file = songFile(e);
      if (!file) return;
      e.preventDefault();
      const path = window.markbook.getPathForFile(file);
      if (path) void openDocument(path);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);
}
