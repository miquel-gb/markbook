import type { MenuCommand } from '@shared/ipc';
import { openManual } from './components/ManualDialog';
import { startPresentation } from './components/Presentation';
import { closeDocument, openDocument, saveDocument } from './documentActions';
import { isAnyDialogOpen, useDialogStore } from './store/dialogStore';
import { useFileStore } from './store/fileStore';

/** Commands that also work on the welcome screen. */
const HOME_COMMANDS = new Set<MenuCommand>(['newSong', 'open', 'manual']);

/** Runs a command from the native menu (macOS), like its button or shortcut would. */
export function runMenuCommand(command: MenuCommand): void {
  const { ready, home } = useFileStore.getState();
  if (!ready || isAnyDialogOpen() || (home && !HOME_COMMANDS.has(command))) return;
  const dialogs = useDialogStore.getState();
  switch (command) {
    case 'newSong':
      return dialogs.setNewSongDialog(true);
    case 'open':
      return void openDocument();
    case 'save':
      return void saveDocument();
    case 'saveAs':
      return void saveDocument(true);
    case 'exportPdf':
      return dialogs.setExportDialog('pdf');
    case 'exportImages':
      return dialogs.setExportDialog('png');
    case 'present':
      return startPresentation();
    case 'close':
      return void closeDocument();
    case 'manual':
      return openManual();
  }
}
