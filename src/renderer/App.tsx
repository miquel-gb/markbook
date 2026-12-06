import { useEffect } from 'react';
import { t } from './i18n';
import { PersonDialogHost } from './components/PersonDialog';
import { TopBar } from './components/TopBar';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { useShortcuts } from './hooks/useShortcuts';
import { useSongStore } from './store/songStore';
import { useUiStore } from './store/uiStore';
import { CastView } from './views/CastView';
import { EditorView } from './views/EditorView';
import { PlaceholderView } from './views/PlaceholderView';

export function App() {
  const view = useUiStore((s) => s.view);
  const title = useSongStore((s) => s.song.title);
  useShortcuts();

  useEffect(() => {
    document.title = `${title} — ${t.app.name}`;
  }, [title]);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      {view === 'editor' && <EditorView />}
      {view === 'cast' && <CastView />}
      {view === 'settings' && <PlaceholderView title={t.nav.settings} />}
      <PersonDialogHost />
      <ConfirmDialog />
    </div>
  );
}
