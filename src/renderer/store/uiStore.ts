import { create } from 'zustand';

export type MainView = 'editor' | 'cast' | 'settings';
export type Tool = 'select' | 'text' | 'arrow' | 'line' | 'rect';
export type SidebarTab = 'notes' | 'cast';

/** UI-only state. Not part of the document and never undone. */
export interface UiState {
  view: MainView;
  tool: Tool;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  ghostEnabled: boolean;
  /** Stage zoom relative to "fit to window" (1 = fit). Zoom controls arrive later. */
  zoom: number;
  setView: (view: MainView) => void;
  setTool: (tool: Tool) => void;
  toggleSidebar: () => void;
  setSidebarTab: (tab: SidebarTab) => void;
  toggleGhost: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
  view: 'editor',
  tool: 'select',
  sidebarOpen: true,
  sidebarTab: 'notes',
  ghostEnabled: false,
  zoom: 1,
  setView: (view) => set({ view }),
  setTool: (tool) => set({ tool }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarTab: (sidebarTab) => set({ sidebarTab }),
  toggleGhost: () => set((s) => ({ ghostEnabled: !s.ghostEnabled })),
}));
