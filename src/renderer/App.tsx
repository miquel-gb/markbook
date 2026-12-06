import { useEffect } from 'react';
import { t } from './i18n';
import { TopBar } from './components/TopBar';
import { useSongStore } from './store/songStore';
import { useUiStore } from './store/uiStore';
import { EditorView } from './views/EditorView';
import { PlaceholderView } from './views/PlaceholderView';

export function App() {
  const view = useUiStore((s) => s.view);
  const title = useSongStore((s) => s.song.title);

  useEffect(() => {
    document.title = `${title} — ${t.app.name}`;
  }, [title]);

  return (
    <div className="flex h-full flex-col">
      <TopBar />
      {view === 'editor' && <EditorView />}
      {view === 'cast' && <PlaceholderView title={t.nav.cast} />}
      {view === 'settings' && <PlaceholderView title={t.nav.settings} />}
    </div>
  );
}
