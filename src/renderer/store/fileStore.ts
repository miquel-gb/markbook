import { create } from 'zustand';
import type { Song } from '@shared/model/types';
import { useSongStore } from './songStore';

/** Where the open song lives on disk and whether it has unsaved changes. Never undone. */
interface FileState {
  /** File of the open song, or null if it was never saved. */
  filePath: string | null;
  /**
   * The song object as last saved/opened. The document is dirty when the current song is a
   * different object; undoing back to the saved state makes it clean again.
   * null means "never saved" (new or recovered songs are always dirty).
   */
  savedSong: Song | null;
  lastSavedAt: number | null;
  /** False until the start-up document has been chosen. */
  ready: boolean;
  /** The welcome screen is shown instead of a song (no song open). */
  home: boolean;
}

export const useFileStore = create<FileState>()(() => ({
  filePath: null,
  savedSong: null,
  lastSavedAt: null,
  ready: false,
  home: false,
}));

export function isDirty(): boolean {
  return useSongStore.getState().song !== useFileStore.getState().savedSong;
}

export function useIsDirty(): boolean {
  const song = useSongStore((s) => s.song);
  const saved = useFileStore((s) => s.savedSong);
  return song !== saved;
}
