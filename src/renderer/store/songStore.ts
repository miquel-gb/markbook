import { create, useStore } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import type { ID, Marker, Page, Person, Song } from '@shared/model/types';
import { createSong } from '@shared/ops/song';
import {
  addPageAfter,
  deletePages,
  duplicatePages,
  movePages,
  type NewPageMode,
  renamePage,
  setPageNotes,
} from '@shared/ops/pages';
import { type MarkerMove, moveMarkers, nudgeMarkers, placeMarkers, removeMarkers } from '@shared/ops/markers';
import {
  addPerson,
  type AddPersonOptions,
  createPerson,
  type PersonInput,
  type PersonPatch,
  removePerson,
  setPersonDefault,
  updatePerson,
} from '@shared/ops/people';

/** Undo history size (spec: at least 100 steps). */
const HISTORY_LIMIT = 300;
/** Consecutive edits with the same coalescing key within this window become one undo step. */
const COALESCE_MS = 1000;

interface DocState {
  song: Song;
  currentPageId: ID;
}

export interface SongActions {
  /** Replaces the whole document (open, new, recover) and clears the undo history. */
  loadSong: (song: Song) => void;
  renameSong: (title: string) => void;
  setCurrentPage: (pageId: ID) => void;
  goToPageOffset: (offset: number) => void;
  updatePageNotes: (pageId: ID, notes: string) => void;
  renamePage: (pageId: ID, title: string) => void;
  addPage: (mode: NewPageMode, afterPageId?: ID) => ID;
  duplicatePages: (pageIds: readonly ID[]) => ID[];
  deletePages: (pageIds: readonly ID[]) => void;
  movePages: (pageIds: readonly ID[], targetIndex: number) => void;
  moveMarkers: (moves: readonly MarkerMove[]) => void;
  nudgeMarkers: (personIds: readonly ID[], dx: number, dy: number) => void;
  placeMarkers: (markers: readonly Marker[]) => void;
  removeMarkers: (personIds: readonly ID[]) => void;
  addPerson: (input: PersonInput, options?: AddPersonOptions) => Person;
  /** Edits a person; `isDefault` (optional) updates the default cast in the same undo step. */
  updatePerson: (personId: ID, patch: PersonPatch, isDefault?: boolean) => void;
  removePerson: (personId: ID) => void;
  setPersonDefault: (personId: ID, isDefault: boolean) => void;
  undo: () => void;
  redo: () => void;
}

export type SongState = DocState & SongActions;

/** Key of the edit being applied right now (read by the history handler), if it may be coalesced. */
let pendingCoalesceKey: string | undefined;
const coalescing = { lastKey: undefined as string | undefined, lastTime: 0 };

function resetCoalescing(): void {
  coalescing.lastKey = undefined;
  coalescing.lastTime = 0;
}

export const useSongStore = create<SongState>()(
  temporal(
    (set, get) => {
      /** Applies a pure song operation to the document; no-ops (same object) are not recorded. */
      const mutate = (fn: (song: Song) => Song, coalesceKey?: string, extra?: Partial<DocState>): void => {
        pendingCoalesceKey = coalesceKey;
        try {
          set((s) => {
            const song = fn(s.song);
            if (song === s.song && !extra) return s;
            return { song, ...extra };
          });
        } finally {
          pendingCoalesceKey = undefined;
        }
      };
      const current = (): ID => get().currentPageId;

      // Placeholder until the start-up document is chosen (see bootstrap.ts).
      const initial = createSong({ title: '' });
      return {
        song: initial,
        currentPageId: initial.pages[0]?.id ?? '',

        loadSong: (song) => {
          resetCoalescing();
          set({ song, currentPageId: song.pages[0]?.id ?? '' });
          useSongStore.temporal.getState().clear();
        },
        renameSong: (title) => {
          const trimmed = title.trim();
          if (trimmed) mutate((s) => (s.title === trimmed ? s : { ...s, title: trimmed }));
        },

        setCurrentPage: (pageId) => {
          if (get().song.pages.some((p) => p.id === pageId)) set({ currentPageId: pageId });
        },
        goToPageOffset: (offset) => {
          const { song, currentPageId } = get();
          const index = song.pages.findIndex((p) => p.id === currentPageId);
          const target = song.pages[Math.max(0, Math.min(song.pages.length - 1, index + offset))];
          if (target) set({ currentPageId: target.id });
        },
        updatePageNotes: (pageId, notes) => mutate((s) => setPageNotes(s, pageId, notes), `notes:${pageId}`),
        renamePage: (pageId, title) => mutate((s) => renamePage(s, pageId, title)),

        addPage: (mode, afterPageId) => {
          const result = addPageAfter(get().song, afterPageId ?? current(), mode);
          mutate(() => result.song, undefined, { currentPageId: result.page.id });
          return result.page.id;
        },
        duplicatePages: (pageIds) => {
          const result = duplicatePages(get().song, pageIds);
          const first = result.newIds[0];
          if (first) mutate(() => result.song, undefined, { currentPageId: first });
          return result.newIds;
        },
        deletePages: (pageIds) => {
          const { song, currentPageId } = get();
          const next = deletePages(song, pageIds);
          if (next === song) return;
          // Keep the current page if it survives; otherwise go to the nearest remaining page.
          let pageId = currentPageId;
          if (!next.pages.some((p) => p.id === pageId)) {
            const oldIndex = song.pages.findIndex((p) => p.id === currentPageId);
            const before = song.pages.slice(0, oldIndex).filter((p) => next.pages.includes(p)).length;
            pageId = next.pages[Math.min(before, next.pages.length - 1)]?.id ?? next.pages[0]?.id ?? '';
          }
          mutate(() => next, undefined, { currentPageId: pageId });
        },
        movePages: (pageIds, targetIndex) => mutate((s) => movePages(s, pageIds, targetIndex)),

        moveMarkers: (moves) => mutate((s) => moveMarkers(s, current(), moves)),
        nudgeMarkers: (personIds, dx, dy) =>
          mutate((s) => nudgeMarkers(s, current(), personIds, dx, dy), `nudge:${current()}`),
        placeMarkers: (markers) => mutate((s) => placeMarkers(s, current(), markers)),
        removeMarkers: (personIds) => mutate((s) => removeMarkers(s, current(), personIds)),

        addPerson: (input, options) => {
          const person = createPerson(input);
          mutate((s) => addPerson(s, person, options));
          return person;
        },
        updatePerson: (personId, patch, isDefault) =>
          mutate((s) => {
            const next = updatePerson(s, personId, patch);
            return isDefault === undefined ? next : setPersonDefault(next, personId, isDefault);
          }),
        removePerson: (personId) => mutate((s) => removePerson(s, personId)),
        setPersonDefault: (personId, isDefault) => mutate((s) => setPersonDefault(s, personId, isDefault)),

        undo: () => {
          resetCoalescing();
          useSongStore.temporal.getState().undo();
        },
        redo: () => {
          resetCoalescing();
          useSongStore.temporal.getState().redo();
        },
      };
    },
    {
      limit: HISTORY_LIMIT,
      partialize: (s): DocState => ({ song: s.song, currentPageId: s.currentPageId }),
      // Navigation alone is not an undoable change; undo still restores the page you were on.
      equality: (past, now) => past.song === now.song,
      handleSet: (handleSet) => (pastState, replace, currentState, deltaState) => {
        const key = pendingCoalesceKey;
        const now = Date.now();
        if (key !== undefined && key === coalescing.lastKey && now - coalescing.lastTime < COALESCE_MS) {
          coalescing.lastTime = now;
          return;
        }
        coalescing.lastKey = key;
        coalescing.lastTime = now;
        (handleSet as unknown as (...args: unknown[]) => void)(pastState, replace, currentState, deltaState);
      },
    },
  ),
);

/** Reactive access to the undo history (e.g. to enable the undo/redo buttons). */
export function useHistory<T>(selector: (state: TemporalState<DocState>) => T): T {
  return useStore(useSongStore.temporal, selector);
}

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

/** The page before the current one, used for the onion-skin ghost. */
export function selectPreviousPage(s: SongState): Page | undefined {
  const index = s.song.pages.findIndex((p) => p.id === s.currentPageId);
  return index > 0 ? s.song.pages[index - 1] : undefined;
}
