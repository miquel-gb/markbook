import { ExportDialogHost } from './components/ExportDialog';
import { ManualDialogHost } from './components/ManualDialog';
import { NewSongDialogHost } from './components/NewSongDialog';
import { PageBackgroundDialogHost } from './components/PageBackgroundDialog';
import { PersonDialogHost } from './components/PersonDialog';
import { PresentationHost } from './components/Presentation';
import { TopBar } from './components/TopBar';
import { RequestDialog } from './components/ui/RequestDialog';
import { useDocumentLifecycle } from './hooks/useDocumentLifecycle';
import { useShortcuts } from './hooks/useShortcuts';
import { useFileStore } from './store/fileStore';
import { useUiStore } from './store/uiStore';
import { CastView } from './views/CastView';
import { EditorView } from './views/EditorView';
import { SettingsView } from './views/SettingsView';
import { WelcomeView } from './views/WelcomeView';

export function App() {
  const view = useUiStore((s) => s.view);
  const ready = useFileStore((s) => s.ready);
  const home = useFileStore((s) => s.home);
  useShortcuts();
  useDocumentLifecycle();

  return (
    <div className="flex h-full flex-col">
      {ready && home && <WelcomeView />}
      {ready && !home && (
        <>
          <TopBar />
          {view === 'editor' && <EditorView />}
          {view === 'cast' && <CastView />}
          {view === 'settings' && <SettingsView />}
        </>
      )}
      {ready && (
        <>
          <PersonDialogHost />
          <PageBackgroundDialogHost />
          <NewSongDialogHost />
          <ExportDialogHost />
          <PresentationHost />
          <ManualDialogHost />
        </>
      )}
      {/* Outside the `ready` gate: start-up may ask about recovering unsaved work. */}
      <RequestDialog />
    </div>
  );
}
