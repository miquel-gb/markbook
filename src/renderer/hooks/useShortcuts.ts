import { useEffect } from 'react';
import {
  addPage,
  clearSelection,
  copySelection,
  deletePages,
  duplicatePages,
  pasteClipboard,
  removeSelection,
  selectAll,
} from '../actions';
import { openManual } from '../components/ManualDialog';
import { startPresentation } from '../components/Presentation';
import { openDocument, saveDocument } from '../documentActions';
import { isAnyDialogOpen, useDialogStore } from '../store/dialogStore';
import { useFileStore } from '../store/fileStore';
import { useSongStore } from '../store/songStore';
import { stepZoom, type Tool, useUiStore } from '../store/uiStore';

const TOOL_KEYS: Record<string, Tool> = { v: 'select', t: 'text', a: 'arrow', l: 'line', r: 'rect' };
const NUDGE_SMALL = 1;
const NUDGE_LARGE = 10;

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    target.closest('input, textarea, select, [contenteditable="true"]') !== null
  );
}

/** Global keyboard shortcuts (see "Atajos de teclado" in SPEC.md). Ctrl = Cmd on macOS. */
export function useShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isAnyDialogOpen() || e.defaultPrevented || !useFileStore.getState().ready) return;
      const song = useSongStore.getState();
      const ui = useUiStore.getState();
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const handled = (fn: () => void): void => {
        e.preventDefault();
        fn();
      };

      // Welcome screen: only new, open and the manual.
      if (useFileStore.getState().home) {
        if (mod && !e.altKey && key === 'n') handled(() => useDialogStore.getState().setNewSongDialog(true));
        else if (mod && !e.altKey && key === 'o') handled(() => void openDocument());
        else if (key === 'F1') handled(openManual);
        return;
      }

      // Shortcuts that also work while typing in a text field.
      if (mod && !e.altKey) {
        if (key === 'z') return handled(e.shiftKey ? song.redo : song.undo);
        if (key === 'y') return handled(song.redo);
        if (key === 'b') return handled(ui.toggleSidebar);
        if (key === 's') return handled(() => void saveDocument(e.shiftKey));
        if (key === 'o') return handled(() => void openDocument());
        if (key === 'n') return handled(() => useDialogStore.getState().setNewSongDialog(true));
        if (key === 'p') return handled(() => useDialogStore.getState().setExportDialog('pdf'));
      }
      if (key === 'F5' && !mod) return handled(startPresentation);
      if (key === 'F1' && !mod) return handled(openManual);
      if (isTextField(e.target) || ui.view !== 'editor') return;

      if (mod && !e.altKey) {
        if (key === 'Enter') return handled(() => addPage('duplicatePositions'));
        if (key === 'd') return handled(() => duplicatePages());
        if (key === 'a') return handled(selectAll);
        if (key === 'c') return handled(copySelection);
        if (key === 'v') return handled(pasteClipboard);
        if (key === '+' || key === '=') return handled(() => ui.setZoom(stepZoom(ui.zoom, 1)));
        if (key === '-') return handled(() => ui.setZoom(stepZoom(ui.zoom, -1)));
        if (key === '0') return handled(() => ui.setZoom(1));
        if (key === "'") {
          return handled(() => song.updateSettings({ showGrid: !song.song.settings.showGrid }));
        }
        return;
      }
      if (e.altKey) return;

      switch (key) {
        case 'PageUp':
          return handled(() => song.goToPageOffset(-1));
        case 'PageDown':
          return handled(() => song.goToPageOffset(1));
        case 'Delete':
        case 'Backspace':
          if (ui.focusZone === 'pages') return handled(() => void deletePages());
          return handled(removeSelection);
        case 'Escape':
          // First leave a drawing tool, then clear the selection.
          return handled(() => (ui.tool !== 'select' ? ui.setTool('select') : clearSelection()));
        case 'ArrowLeft':
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowDown': {
          if (ui.focusZone === 'pages' && (key === 'ArrowUp' || key === 'ArrowDown')) {
            return handled(() => song.goToPageOffset(key === 'ArrowUp' ? -1 : 1));
          }
          const { selectedPersonIds, selectedAnnotationIds } = ui;
          if (selectedPersonIds.length === 0 && selectedAnnotationIds.length === 0) return;
          const step = e.shiftKey ? NUDGE_LARGE : NUDGE_SMALL;
          const dx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
          const dy = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
          return handled(() => song.nudgeSelection(selectedPersonIds, selectedAnnotationIds, dx, dy));
        }
        case 'o':
          return handled(ui.toggleGhost);
        default: {
          const tool = TOOL_KEYS[key];
          if (tool && !e.shiftKey) handled(() => ui.setTool(tool));
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
