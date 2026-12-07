import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Annotation, ID, Marker, ShapeKind } from '@shared/model/types';
import { type AnnotationStyle, DEFAULT_ANNOTATION_STYLE } from '@shared/ops/annotations';
import { useSongStore } from './songStore';

export type MainView = 'editor' | 'cast' | 'settings';
export type Tool = 'select' | 'text' | 'arrow' | 'line' | 'rect';
export type SidebarTab = 'notes' | 'cast';
/** Which zone keyboard shortcuts such as Delete or Ctrl+A apply to. */
export type FocusZone = 'stage' | 'pages';

/** UI-only state. Not part of the document and never undone. */
export interface UiState {
  view: MainView;
  tool: Tool;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  ghostEnabled: boolean;
  /** Dashed lines from each person's position on the previous page. */
  pathsEnabled: boolean;
  /** People glide to their new places when the page changes (editor and presentation). */
  animatePages: boolean;
  /** Stage zoom relative to "fit to window" (1 = fit, up to MAX_ZOOM). Not saved. */
  zoom: number;
  focusZone: FocusZone;
  /** People selected on the current page. */
  selectedPersonIds: ID[];
  /** Pages selected in the pages panel (the current page is always included). */
  selectedPageIds: ID[];
  /** Annotations selected on the current page. */
  selectedAnnotationIds: ID[];
  /** Person whose travel path (from the previous page) is selected, to curve it. */
  selectedTravelId: ID | null;
  /** Look of the next annotation drawn (last style used). */
  annotationStyle: AnnotationStyle;
  /** What the shape tool (R) draws. */
  shapeKind: ShapeKind;
  /** Items copied with Ctrl+C, pasted with Ctrl+V on any page. */
  clipboard: Clipboard;
  setView: (view: MainView) => void;
  /** Sets the zoom, clamped to [1, MAX_ZOOM]. */
  setZoom: (zoom: number) => void;
  setTool: (tool: Tool) => void;
  toggleSidebar: () => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleGhost: () => void;
  togglePaths: () => void;
  toggleAnimatePages: () => void;
  setFocusZone: (zone: FocusZone) => void;
  setSelectedPersons: (ids: ID[]) => void;
  setSelectedPages: (ids: ID[]) => void;
  setSelectedAnnotations: (ids: ID[]) => void;
  /** Replaces the whole stage selection (people and annotations). */
  setSelection: (personIds: ID[], annotationIds: ID[]) => void;
  /** Selects a travel path (and nothing else), or clears it with null. */
  setSelectedTravel: (personId: ID | null) => void;
  setAnnotationStyle: (patch: Partial<AnnotationStyle>) => void;
  setShapeKind: (kind: ShapeKind) => void;
  setClipboard: (clipboard: Clipboard) => void;
}

export interface Clipboard {
  markers: Marker[];
  annotations: Annotation[];
  /** Page the items were copied from (pasted annotations are offset when pasting there). */
  sourcePageId: ID | null;
}

export const EMPTY_CLIPBOARD: Clipboard = { markers: [], annotations: [], sourcePageId: null };

/** Largest stage zoom (×3 the "fit to window" size). */
export const MAX_ZOOM = 3;
/** Zoom levels used by the zoom buttons and Ctrl+= / Ctrl+-. */
export const ZOOM_STEPS = [1, 1.25, 1.5, 2, 2.5, 3] as const;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.round(Math.min(Math.max(zoom, 1), MAX_ZOOM) * 100) / 100;
}

/** Next zoom step up (direction 1) or down (-1) from `zoom`. */
export function stepZoom(zoom: number, direction: 1 | -1): number {
  if (direction === 1) return ZOOM_STEPS.find((z) => z > zoom + 0.001) ?? MAX_ZOOM;
  return [...ZOOM_STEPS].reverse().find((z) => z < zoom - 0.001) ?? 1;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      view: 'editor',
      tool: 'select',
      sidebarOpen: true,
      sidebarTab: 'notes',
      ghostEnabled: false,
      pathsEnabled: false,
      animatePages: true,
      zoom: 1,
      focusZone: 'stage',
      selectedPersonIds: [],
      selectedPageIds: [],
      selectedAnnotationIds: [],
      selectedTravelId: null,
      annotationStyle: DEFAULT_ANNOTATION_STYLE,
      shapeKind: 'rect',
      clipboard: EMPTY_CLIPBOARD,
      setView: (view) => set({ view }),
      setZoom: (zoom) => set({ zoom: clampZoom(zoom) }),
      setTool: (tool) => set({ tool }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      toggleGhost: () => set((s) => ({ ghostEnabled: !s.ghostEnabled })),
      togglePaths: () => set((s) => ({ pathsEnabled: !s.pathsEnabled })),
      toggleAnimatePages: () => set((s) => ({ animatePages: !s.animatePages })),
      setFocusZone: (focusZone) => set({ focusZone }),
      setSelectedPersons: (selectedPersonIds) => set({ selectedPersonIds, selectedTravelId: null }),
      setSelectedPages: (selectedPageIds) => set({ selectedPageIds }),
      setSelectedAnnotations: (selectedAnnotationIds) =>
        set({ selectedAnnotationIds, selectedTravelId: null }),
      setSelection: (selectedPersonIds, selectedAnnotationIds) =>
        set({ selectedPersonIds, selectedAnnotationIds, selectedTravelId: null }),
      setSelectedTravel: (selectedTravelId) =>
        set(
          selectedTravelId
            ? { selectedTravelId, selectedPersonIds: [], selectedAnnotationIds: [] }
            : { selectedTravelId: null },
        ),
      setAnnotationStyle: (patch) => set((s) => ({ annotationStyle: { ...s.annotationStyle, ...patch } })),
      setShapeKind: (shapeKind) => set({ shapeKind }),
      setClipboard: (clipboard) => set({ clipboard }),
    }),
    {
      name: 'markbook.ui',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only preferences survive a restart.
      partialize: (s) => ({
        sidebarOpen: s.sidebarOpen,
        sidebarTab: s.sidebarTab,
        ghostEnabled: s.ghostEnabled,
        pathsEnabled: s.pathsEnabled,
        animatePages: s.animatePages,
        annotationStyle: s.annotationStyle,
        shapeKind: s.shapeKind,
      }),
    },
  ),
);

// Changing page (navigation, undo, deleting pages…) clears the marker selection and
// resets the page selection to the new current page.
useSongStore.subscribe((state, prev) => {
  if (state.currentPageId !== prev.currentPageId) {
    const ui = useUiStore.getState();
    const keepPages = ui.selectedPageIds.includes(state.currentPageId) && ui.selectedPageIds.length > 1;
    useUiStore.setState({
      selectedPersonIds: [],
      selectedAnnotationIds: [],
      selectedTravelId: null,
      ...(keepPages ? {} : { selectedPageIds: [state.currentPageId] }),
    });
  }
});
