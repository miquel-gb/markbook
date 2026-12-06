import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ID, Marker } from '@shared/model/types';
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
  /** Stage zoom relative to "fit to window" (1 = fit). Zoom controls arrive later. */
  zoom: number;
  focusZone: FocusZone;
  /** People selected on the current page. */
  selectedPersonIds: ID[];
  /** Pages selected in the pages panel (the current page is always included). */
  selectedPageIds: ID[];
  /** Markers copied with Ctrl+C, pasted with Ctrl+V on any page. */
  clipboard: Marker[];
  setView: (view: MainView) => void;
  setTool: (tool: Tool) => void;
  toggleSidebar: () => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleGhost: () => void;
  setFocusZone: (zone: FocusZone) => void;
  setSelectedPersons: (ids: ID[]) => void;
  setSelectedPages: (ids: ID[]) => void;
  setClipboard: (markers: Marker[]) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      view: 'editor',
      tool: 'select',
      sidebarOpen: true,
      sidebarTab: 'notes',
      ghostEnabled: false,
      zoom: 1,
      focusZone: 'stage',
      selectedPersonIds: [],
      selectedPageIds: [],
      clipboard: [],
      setView: (view) => set({ view }),
      setTool: (tool) => set({ tool }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setSidebarTab: (sidebarTab) => set({ sidebarTab }),
      toggleGhost: () => set((s) => ({ ghostEnabled: !s.ghostEnabled })),
      setFocusZone: (focusZone) => set({ focusZone }),
      setSelectedPersons: (selectedPersonIds) => set({ selectedPersonIds }),
      setSelectedPages: (selectedPageIds) => set({ selectedPageIds }),
      setClipboard: (clipboard) => set({ clipboard }),
    }),
    {
      name: 'coreo.ui',
      version: 1,
      storage: createJSONStorage(() => localStorage),
      // Only preferences survive a restart.
      partialize: (s) => ({
        sidebarOpen: s.sidebarOpen,
        sidebarTab: s.sidebarTab,
        ghostEnabled: s.ghostEnabled,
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
      ...(keepPages ? {} : { selectedPageIds: [state.currentPageId] }),
    });
  }
});
