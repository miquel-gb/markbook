import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Play } from 'lucide-react';
import type { RecentFile } from '@shared/ipc';
import { closeDocument, openDocument, saveDocument } from '../documentActions';
import { format, t } from '../i18n';
import { formatRelativeTime } from '../relativeTime';
import { askText, useDialogStore } from '../store/dialogStore';
import { useFileStore, useIsDirty } from '../store/fileStore';
import { useSongStore } from '../store/songStore';
import { type MainView, useUiStore } from '../store/uiStore';
import { openManual } from './ManualDialog';
import { startPresentation } from './Presentation';
import { ContextMenu, type MenuEntry } from './ui/ContextMenu';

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
    <header className="flex h-12 shrink-0 items-center gap-4 border-b border-line bg-panel px-4">
      <div className="flex items-center gap-2">
        <Logo />
        <span className="text-[16px] font-bold">{t.app.name}</span>
      </div>

      <SongMenuButton title={title || t.topBar.untitledSong} />

      <nav
        className="flex items-center gap-0.5 rounded-lg border border-line bg-app p-0.5"
        aria-label={t.nav.views}
      >
        {VIEWS.map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => setView(v.id)}
            aria-current={view === v.id ? 'page' : undefined}
            className={`rounded-md px-3 py-1 ${
              view === v.id ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:text-fg'
            }`}
          >
            {v.label}
          </button>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-3">
        <SaveStatus />
        <button
          type="button"
          onClick={startPresentation}
          title="F5"
          className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-1.5 hover:border-muted"
        >
          <Play size={12} fill="currentColor" />
          {t.topBar.present}
        </button>
        <button
          type="button"
          onClick={() => useDialogStore.getState().setExportDialog('pdf')}
          title="Ctrl+P"
          className="rounded-md border border-accent bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:brightness-110"
        >
          {t.topBar.exportPdf}
        </button>
      </div>
    </header>
  );
}

function SongMenuButton({ title }: { title: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState<{ x: number; y: number; recent: RecentFile[] } | null>(null);

  const open = async (): Promise<void> => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (!rect) return;
    const recent = await window.markbook.listRecent();
    setMenu({ x: rect.left, y: rect.bottom + 4, recent });
  };

  const items = (recent: RecentFile[]): MenuEntry[] => {
    const m = t.songMenu;
    const currentPath = useFileStore.getState().filePath;
    const others = recent.filter((r) => r.path !== currentPath);
    return [
      {
        label: m.newSong,
        shortcut: 'Ctrl+N',
        onSelect: () => useDialogStore.getState().setNewSongDialog(true),
      },
      { label: m.open, shortcut: 'Ctrl+O', onSelect: () => void openDocument() },
      { heading: m.recent },
      ...(others.length
        ? others.map((r) => ({
            label: r.exists ? r.title || r.path : format(m.missing, { title: r.title }),
            hint: r.path,
            disabled: !r.exists,
            onSelect: () => void openDocument(r.path),
          }))
        : [{ label: m.noRecent, disabled: true, onSelect: () => undefined }]),
      'separator',
      { label: m.save, shortcut: 'Ctrl+S', onSelect: () => void saveDocument() },
      { label: m.saveAs, shortcut: 'Ctrl+Shift+S', onSelect: () => void saveDocument(true) },
      'separator',
      { label: m.rename, onSelect: () => void renameSong() },
      'separator',
      {
        label: m.exportPdf,
        shortcut: 'Ctrl+P',
        onSelect: () => useDialogStore.getState().setExportDialog('pdf'),
      },
      { label: m.exportImages, onSelect: () => useDialogStore.getState().setExportDialog('png') },
      { label: m.present, shortcut: 'F5', onSelect: startPresentation },
      'separator',
      { label: m.manual, shortcut: 'F1', onSelect: openManual },
      'separator',
      { label: m.close, onSelect: () => void closeDocument() },
    ];
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => void open()}
        aria-haspopup="menu"
        aria-label={`${t.topBar.songMenu}: ${title}`}
        className="flex items-center gap-2 rounded-md border border-line bg-panel px-3 py-1.5 font-semibold hover:border-muted"
      >
        <span className="max-w-72 truncate">{title}</span>
        <ChevronDown size={14} className="text-muted" />
      </button>
      {menu && <ContextMenu x={menu.x} y={menu.y} items={items(menu.recent)} onClose={() => setMenu(null)} />}
    </>
  );
}

export async function renameSong(): Promise<void> {
  const m = t.songMenu;
  const title = await askText({
    title: m.renameTitle,
    label: m.renameLabel,
    initialValue: useSongStore.getState().song.title,
    confirmLabel: m.renameConfirm,
  });
  if (title) useSongStore.getState().renameSong(title);
}

/** "Cambios sin guardar" / "Guardado hace 3 min", refreshed every 30 s. */
function SaveStatus() {
  const dirty = useIsDirty();
  const lastSavedAt = useFileStore((s) => s.lastSavedAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  if (dirty) {
    return (
      <span className="badge text-accent" role="status" data-testid="save-status">
        {t.topBar.unsaved}
      </span>
    );
  }
  if (lastSavedAt === null) return null;
  // A save that happened after the last tick counts as "just now".
  const ago = formatRelativeTime(lastSavedAt, Math.max(now, lastSavedAt));
  return (
    <span
      className="flex items-center gap-1 text-[12px] text-playing"
      role="status"
      data-testid="save-status"
    >
      <Check size={13} aria-hidden="true" />
      {ago === t.relativeTime.moment ? t.topBar.savedJustNow : format(t.topBar.savedAgo, { time: ago })}
    </span>
  );
}

/** One tape "X" on the floor: two strips crossed, moved by (dx, dy) on the 64×64 icon grid. */
function TapeMark({ dx, dy, big, color }: { dx: number; dy: number; big?: boolean; color: string }) {
  const strip = big ? { x: 20, y: 28, width: 24, height: 8 } : { x: 24, y: 29, width: 16, height: 6 };
  const [a, b] = big ? [42, -46] : [45, -45];
  return (
    <g transform={`translate(${dx} ${dy})`} fill={color}>
      <rect {...strip} rx={1.5} transform={`rotate(${a} 32 32)`} />
      <rect {...strip} rx={1.5} transform={`rotate(${b} 32 32)`} />
    </g>
  );
}

/** Markbook logo: three tape marks, one colour per performer (same design as build/icon.png). */
export function Logo() {
  return (
    <svg width="22" height="22" viewBox="10 10 46 46" aria-hidden="true">
      <TapeMark dx={-9} dy={-9} color="#E8E8EA" />
      <TapeMark dx={10} dy={-6} color="#5CC8A0" />
      <TapeMark dx={0} dy={11} big color="#F2B84B" />
    </svg>
  );
}
