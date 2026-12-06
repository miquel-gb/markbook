import { create } from 'zustand';
import type { ID, Page, Song } from '@shared/model/types';
import { createDemoSong } from '@shared/fixtures/demoSong';

/**
 * Document state: the open song and which page is shown.
 * Undo/redo (zundo) wraps this store in phase 2; UI-only state lives in uiStore.
 */
export interface SongState {
  song: Song;
  currentPageId: ID;
  setCurrentPage: (pageId: ID) => void;
  updatePageNotes: (pageId: ID, notes: string) => void;
}

function initialSong(): Song {
  // Until opening files exists (phase 3) the app starts with the demo song.
  return createDemoSong();
}

const song = initialSong();

export const useSongStore = create<SongState>()((set) => ({
  song,
  currentPageId: song.pages[0]?.id ?? '',
  setCurrentPage: (pageId) =>
    set((s) => (s.song.pages.some((p) => p.id === pageId) ? { currentPageId: pageId } : s)),
  updatePageNotes: (pageId, notes) =>
    set((s) => ({
      song: {
        ...s.song,
        pages: s.song.pages.map((p) => (p.id === pageId ? { ...p, notes } : p)),
      },
    })),
}));

/** Current page, falling back to the first page if the id is stale. */
export function selectCurrentPage(s: SongState): Page | undefined {
  return s.song.pages.find((p) => p.id === s.currentPageId) ?? s.song.pages[0];
}

export function selectCurrentPageIndex(s: SongState): number {
  return Math.max(
    0,
    s.song.pages.findIndex((p) => p.id === s.currentPageId),
  );
}
