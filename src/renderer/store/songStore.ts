import { create, useStore } from 'zustand';
import { temporal, type TemporalState } from 'zundo';
import type { Annotation, Asset, Background, ID, Marker, Page, Person, Song } from '@shared/model/types';
import {
  addAnnotations,
  type AnnotationStylePatch,
  removeAnnotations,
  reorderAnnotations,
  replaceAnnotation,
  type StackOrder,
  styleAnnotations,
  translateAnnotations,
} from '@shared/ops/annotations';
import {
  type SettingsPatch,
  setPageBackground,
  setSongBackground,
  updateSettings,
} from '@shared/ops/settings';
import {
  applyFormation,
  type FormationTool,
  travelArrow,
  travelArrows,
  travelPaths,
} from '@shared/ops/formation';
import { type ImportResult, importPeople } from '@shared/ops/library';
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
  /** Adds people to the cast (library, CSV, another song); same names are skipped. */
  importPeople: (people: Parameters<typeof importPeople>[1]) => ImportResult;
  addAnnotations: (annotations: readonly Annotation[]) => void;
  /** Replaces an annotation of the current page (geometry or text edits). */
  replaceAnnotation: (annotation: Annotation) => void;
  styleAnnotations: (ids: readonly ID[], patch: AnnotationStylePatch) => void;
  reorderAnnotations: (ids: readonly ID[], order: StackOrder) => void;
  /** Moves people (to absolute positions) and annotations (by a delta) as one undo step. */
  moveSelection: (moves: readonly MarkerMove[], annotationIds: readonly ID[], dx: number, dy: number) => void;
  /** Keyboard nudge of people and annotations (consecutive nudges are one undo step). */
  nudgeSelection: (personIds: readonly ID[], annotationIds: readonly ID[], dx: number, dy: number) => void;
  removeSelection: (personIds: readonly ID[], annotationIds: readonly ID[]) => void;
  /** Pastes markers and annotations on the current page as one undo step. */
  pasteItems: (markers: readonly Marker[], annotations: readonly Annotation[]) => void;
  applyFormation: (personIds: readonly ID[], tool: FormationTool) => void;
  /** Adds dashed arrows from each person's position on the previous page; returns their ids. */
  addTravelArrows: () => ID[];
  /** Turns the live travel path of a person into a curved arrow; returns its id. */
  convertTravelPath: (personId: ID) => ID | null;
  updateSettings: (patch: SettingsPatch) => void;
  setSongBackground: (background: Background, asset?: Asset) => void;
  /** null = use the song background again. */
  setPageBackground: (pageId: ID, background: Background | null, asset?: Asset) => void;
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

        importPeople: (people) => {
          const result = importPeople(get().song, people);
          mutate(() => result.song);
          return result;
        },
        addAnnotations: (annotations) => mutate((s) => addAnnotations(s, current(), annotations)),
        replaceAnnotation: (annotation) => mutate((s) => replaceAnnotation(s, current(), annotation)),
        styleAnnotations: (ids, patch) => mutate((s) => styleAnnotations(s, current(), ids, patch)),
        reorderAnnotations: (ids, order) => mutate((s) => reorderAnnotations(s, current(), ids, order)),
        moveSelection: (moves, annotationIds, dx, dy) =>
          mutate((s) =>
            translateAnnotations(moveMarkers(s, current(), moves), current(), annotationIds, dx, dy),
          ),
        nudgeSelection: (personIds, annotationIds, dx, dy) =>
          mutate(
            (s) =>
              translateAnnotations(
                nudgeMarkers(s, current(), personIds, dx, dy),
                current(),
                annotationIds,
                dx,
                dy,
              ),
            `nudge:${current()}`,
          ),
        removeSelection: (personIds, annotationIds) =>
          mutate((s) => removeAnnotations(removeMarkers(s, current(), personIds), current(), annotationIds)),
        pasteItems: (markers, annotations) =>
          mutate((s) => addAnnotations(placeMarkers(s, current(), markers), current(), annotations)),

        applyFormation: (personIds, tool) => mutate((s) => applyFormation(s, current(), personIds, tool)),
        addTravelArrows: () => {
          const state = get();
          const page = selectCurrentPage(state);
          const previous = selectPreviousPage(state);
          if (!page || !previous) return [];
          const arrows = travelArrows(previous, page, state.song.people, state.song.settings.markerSize);
          mutate((s) => addAnnotations(s, current(), arrows));
          return arrows.map((a) => a.id);
        },
        convertTravelPath: (personId) => {
          const state = get();
          const page = selectCurrentPage(state);
          const previous = selectPreviousPage(state);
          const path = page && previous && travelPaths(previous, page).find((p) => p.personId === personId);
          if (!path) return null;
          const arrow = travelArrow(path, state.song.people, state.song.settings.markerSize, undefined, true);
          mutate((s) => addAnnotations(s, current(), [arrow]));
          return arrow.id;
        },
        // Sliders and colour pickers send many changes: those to the same fields are one undo step.
        updateSettings: (patch) =>
          mutate((s) => updateSettings(s, patch), `settings:${Object.keys(patch).sort().join(',')}`),
        setSongBackground: (background, asset) =>
          mutate((s) => setSongBackground(s, background, asset), asset ? undefined : 'background:song'),
        setPageBackground: (pageId, background, asset) =>
          mutate(
            (s) => setPageBackground(s, pageId, background, asset),
            asset ? undefined : `background:${pageId}`,
          ),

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
