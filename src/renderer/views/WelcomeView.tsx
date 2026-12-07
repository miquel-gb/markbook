import { useEffect, useState } from 'react';
import { BookOpen, FolderOpen, Plus, Sparkles, X } from 'lucide-react';
import type { RecentFile } from '@shared/ipc';
import { openManual } from '../components/Manual';
import { Logo } from '../components/TopBar';
import { openDocument, openExampleSong } from '../documentActions';
import { format, t } from '../i18n';
import { formatRelativeTime } from '../relativeTime';
import { useDialogStore } from '../store/dialogStore';

/** Show a filter box once the recent list is this long. */
const FILTER_FROM = 6;

/**
 * Start screen: continue with the last song, create, open or try the example, and the list
 * of recent songs.
 */
export function WelcomeView() {
  const [recent, setRecent] = useState<RecentFile[] | null>(null);
  const [filter, setFilter] = useState('');
  // Relative times are computed once, when the screen opens.
  const [now] = useState(() => Date.now());
  const [version, setVersion] = useState<string | null>(null);
  const w = t.welcome;

  useEffect(() => {
    void window.markbook.getAppInfo().then((info) => setVersion(info.version));
  }, []);

  useEffect(() => {
    let alive = true;
    window.markbook.listRecent().then(
      (list) => alive && setRecent(list),
      () => alive && setRecent([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  const forget = async (path: string): Promise<void> => {
    await window.markbook.removeRecent(path);
    setRecent((list) => (list ?? []).filter((r) => r.path !== path));
  };

  const list = recent ?? [];
  const latest = list.find((r) => r.exists) ?? null;
  const query = filter.trim().toLocaleLowerCase('es');
  const shown = query
    ? list.filter((r) => `${r.title} ${r.path}`.toLocaleLowerCase('es').includes(query))
    : list;

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-4">
        <Logo />
        <span className="text-[16px] font-bold">{t.app.name}</span>
        <button
          type="button"
          onClick={openManual}
          title="F1"
          className="ml-auto flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-1.5 hover:border-muted"
        >
          <BookOpen size={14} />
          {w.manual}
        </button>
      </header>

      <main
        aria-label={w.label}
        data-recent-loaded={recent !== null}
        className="mx-auto grid min-h-0 w-full max-w-[1280px] flex-1 grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] gap-7 overflow-y-auto px-8 py-7"
      >
        <section className="flex flex-col gap-4">
          {recent === null ? (
            <div className="h-[150px]" />
          ) : latest ? (
            <div className="flex flex-col items-start gap-1 rounded-xl border border-accent bg-accent-soft px-5 py-[18px]">
              <span className="text-[12px] text-accent">{w.continueLabel}</span>
              <strong className="text-[24px] font-bold">{latest.title || t.topBar.untitledSong}</strong>
              <span className="text-muted">{describe(latest, now)}</span>
              <button
                type="button"
                data-testid="welcome-continue"
                onClick={() => void openDocument(latest.path)}
                className="mt-2.5 rounded-xl bg-accent px-6 py-2 font-semibold text-accent-ink hover:brightness-110"
              >
                {w.open}
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-start gap-1 rounded-xl border border-line bg-panel px-5 py-[18px]">
              <strong className="text-[24px] font-bold">{w.emptyTitle}</strong>
              <span className="text-muted">{w.emptyMessage}</span>
            </div>
          )}

          <div className="grid grid-cols-3 gap-3">
            <ActionCard
              icon={<Plus size={18} />}
              title={w.newSong}
              hint={w.newSongHint}
              shortcut="Ctrl+N"
              onClick={() => useDialogStore.getState().setNewSongDialog(true)}
            />
            <ActionCard
              icon={<FolderOpen size={18} />}
              title={w.openSong}
              hint={w.openSongHint}
              shortcut="Ctrl+O"
              onClick={() => void openDocument()}
            />
            <ActionCard
              icon={<Sparkles size={18} />}
              title={w.example}
              hint={w.exampleHint}
              onClick={openExampleSong}
            />
          </div>

          <div className="flex flex-col items-start gap-1.5 rounded-[10px] border border-line bg-panel px-4 py-3.5 text-muted">
            <strong className="font-semibold text-fg">{w.tipsTitle}</strong>
            <ul className="grid list-disc gap-1 pl-[18px]">
              {w.tips.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
            <button type="button" onClick={openManual} className="text-accent underline underline-offset-2">
              {w.manualLink}
            </button>
          </div>
        </section>

        <section className="flex min-w-0 flex-col gap-2.5">
          <div className="flex items-center gap-3">
            <h2 className="text-[16px] font-bold">{w.recent}</h2>
            {list.length >= FILTER_FROM && (
              <input
                aria-label={w.filterLabel}
                placeholder={w.filter}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                className="ml-auto w-48 rounded-md border border-line bg-app px-2.5 py-1"
              />
            )}
          </div>
          {recent !== null && list.length === 0 && <p className="text-muted">{w.recentEmpty}</p>}
          {list.length > 0 && shown.length === 0 && (
            <p className="text-muted">{format(w.noMatches, { query: filter })}</p>
          )}
          <ul className="grid gap-1.5" aria-label={w.recent}>
            {shown.map((r) => (
              <li key={r.path} className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={!r.exists}
                  title={r.path}
                  onClick={() => void openDocument(r.path)}
                  className={`flex min-w-0 flex-1 flex-col gap-0.5 rounded-lg border bg-panel px-3 py-2.5 text-left ${
                    r.exists ? 'border-line hover:border-faint' : 'border-dashed border-line opacity-60'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <strong className="truncate font-semibold">{r.title || t.topBar.untitledSong}</strong>
                    {r.exists ? (
                      <span className="ml-auto shrink-0 text-[12px] text-muted">
                        {format(w.ago, { time: formatRelativeTime(Date.parse(r.openedAt), now) })}
                      </span>
                    ) : (
                      <span className="badge ml-auto shrink-0 text-danger">{w.missing}</span>
                    )}
                  </span>
                  <span className="truncate text-[12px] text-muted">
                    {r.exists ? [describeCounts(r), shortenPath(r.path)].filter(Boolean).join(' · ') : r.path}
                  </span>
                </button>
                <button
                  type="button"
                  title={w.remove}
                  aria-label={format(w.removeNamed, { title: r.title || t.topBar.untitledSong })}
                  onClick={() => void forget(r.path)}
                  className="rounded-md p-1.5 text-muted hover:text-fg"
                >
                  <X size={14} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="shrink-0 py-3 text-center text-[12px] text-faint" data-testid="welcome-credits">
        {version ? format(w.credits, { version }) : ' '}
      </footer>
    </div>
  );
}

function ActionCard({
  icon,
  title,
  hint,
  shortcut,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  hint: string;
  shortcut?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={shortcut}
      className="flex flex-col items-start gap-1.5 rounded-[10px] border border-line bg-panel p-3.5 text-left hover:border-accent"
    >
      <span className="grid h-7 w-7 place-items-center text-accent" aria-hidden="true">
        {icon}
      </span>
      <strong className="font-semibold">{title}</strong>
      <span className="text-[12px] text-muted">{hint}</span>
    </button>
  );
}

/** "6 páginas · 15 personas" (empty for entries saved by older versions). */
function describeCounts(r: RecentFile): string {
  const w = t.welcome;
  const parts: string[] = [];
  if (r.pageCount !== undefined) {
    parts.push(r.pageCount === 1 ? w.pagesOne : format(w.pages, { count: r.pageCount }));
  }
  if (r.peopleCount !== undefined) {
    parts.push(r.peopleCount === 1 ? w.peopleOne : format(w.people, { count: r.peopleCount }));
  }
  return parts.join(' · ');
}

/** Counts, or when the song was opened if the counts are unknown. */
function describe(r: RecentFile, now: number): string {
  return (
    describeCounts(r) ||
    format(t.welcome.openedAgo, { time: formatRelativeTime(Date.parse(r.openedAt), now) })
  );
}

/** "…\Markbook\Acto 1.markbook": the file and its folder. */
export function shortenPath(path: string): string {
  const parts = path.split(/[\\/]/u).filter(Boolean);
  if (parts.length <= 2) return path;
  const sep = path.includes('\\') ? '\\' : '/';
  return `…${sep}${parts.slice(-2).join(sep)}`;
}
