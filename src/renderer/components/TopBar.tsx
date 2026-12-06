import { ChevronDown, Play } from 'lucide-react';
import { t } from '../i18n';
import { useSongStore } from '../store/songStore';
import { type MainView, useUiStore } from '../store/uiStore';

const VIEWS: ReadonlyArray<{ id: MainView; label: string }> = [
  { id: 'editor', label: t.nav.editor },
  { id: 'cast', label: t.nav.cast },
  { id: 'settings', label: t.nav.settings },
];

export function TopBar() {
  const title = useSongStore((s) => s.song.title);
  const view = useUiStore((s) => s.view);
  const setView = useUiStore((s) => s.setView);

  return (
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-app px-4">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="text-[15px] font-semibold">{t.app.name}</span>
      </div>

      <button
        type="button"
        className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 text-[13px] hover:bg-raised"
        title={t.topBar.songMenu}
      >
        <span className="max-w-72 truncate">{title}</span>
        <ChevronDown size={14} className="text-muted" />
      </button>

      <nav className="flex items-center gap-1" aria-label={t.topBar.songMenu}>
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            aria-current={view === v.id ? 'page' : undefined}
            className={`rounded-md px-3 py-1.5 ${
              view === v.id ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        <button
          type="button"
          disabled
          className="flex items-center gap-2 rounded-md border border-line px-3 py-1.5 disabled:opacity-60"
        >
          <Play size={12} fill="currentColor" />
          {t.topBar.present}
        </button>
        <button
          type="button"
          disabled
          className="rounded-md bg-fg px-3.5 py-1.5 font-semibold text-app disabled:opacity-60"
        >
          {t.topBar.exportPdf}
        </button>
      </div>
    </header>
  );
}

function Logo() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="4" cy="5" r="3" fill="#E040FB" />
      <circle cx="13" cy="4" r="3" fill="#FFD600" />
      <circle cx="9" cy="13" r="3" fill="#26C6DA" />
    </svg>
  );
}
