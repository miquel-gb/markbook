import { type DragEvent, type MouseEvent, memo, useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import type { Asset, ID, Page, Person, SongSettings } from '@shared/model/types';
import { addPage, deletePages, duplicatePages, insertPageBefore, selectedPagesInOrder } from '../actions';
import { PAGE_DRAG_MIME } from '../canvas/dnd';
import { PageCanvas } from '../canvas/PageCanvas';
import { format, t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';
import { ContextMenu, type MenuEntry } from './ui/ContextMenu';

const THUMB_WIDTH = 144;

interface MenuState {
  x: number;
  y: number;
  pageId: ID;
}

export function PagesPanel() {
  const pages = useSongStore((s) => s.song.pages);
  const people = useSongStore((s) => s.song.people);
  const settings = useSongStore((s) => s.song.settings);
  const assets = useSongStore((s) => s.song.assets);
  const currentPageId = useSongStore((s) => s.currentPageId);
  const selectedPageIds = useUiStore((s) => s.selectedPageIds);
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [renamingId, setRenamingId] = useState<ID | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const draggedIds = useRef<ID[]>([]);
  const activeRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentPageId]);

  const selected = new Set([...selectedPageIds, currentPageId]);

  const onItemClick = (e: MouseEvent, pageId: ID, index: number): void => {
    const ui = useUiStore.getState();
    const song = useSongStore.getState();
    if (e.shiftKey) {
      const from = pages.findIndex((p) => p.id === song.currentPageId);
      const [a, b] = from < index ? [from, index] : [index, from];
      ui.setSelectedPages(pages.slice(a, b + 1).map((p) => p.id));
      return;
    }
    if (e.ctrlKey || e.metaKey) {
      const ids = ui.selectedPageIds.includes(pageId)
        ? ui.selectedPageIds.filter((id) => id !== pageId)
        : [...ui.selectedPageIds, pageId];
      if (ids.length === 0) return;
      ui.setSelectedPages(ids);
      if (pageId !== song.currentPageId && ids.includes(pageId)) song.setCurrentPage(pageId);
      else if (!ids.includes(song.currentPageId) && ids[0]) song.setCurrentPage(ids[0]);
      return;
    }
    song.setCurrentPage(pageId);
    ui.setSelectedPages([pageId]);
  };

  const onContextMenu = (e: MouseEvent, pageId: ID): void => {
    e.preventDefault();
    if (!selected.has(pageId)) {
      useSongStore.getState().setCurrentPage(pageId);
      useUiStore.getState().setSelectedPages([pageId]);
    }
    setMenu({ x: e.clientX, y: e.clientY, pageId });
  };

  // ── Reordering with HTML5 drag & drop ───────────────────────────────────────────────────
  const onDragStart = (e: DragEvent, pageId: ID): void => {
    draggedIds.current = selected.has(pageId) ? selectedPagesInOrder() : [pageId];
    e.dataTransfer.setData(PAGE_DRAG_MIME, draggedIds.current.join(','));
    e.dataTransfer.effectAllowed = 'move';
  };

  const onDragOverItem = (e: DragEvent<HTMLLIElement>, index: number): void => {
    if (!e.dataTransfer.types.includes(PAGE_DRAG_MIME)) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    setDropIndex(e.clientY < rect.top + rect.height / 2 ? index : index + 1);
  };

  const onDrop = (e: DragEvent): void => {
    if (dropIndex === null || !e.dataTransfer.types.includes(PAGE_DRAG_MIME)) return;
    e.preventDefault();
    useSongStore.getState().movePages(draggedIds.current, dropIndex);
    setDropIndex(null);
  };

  const menuItems = (pageId: ID): MenuEntry[] => {
    const ids = selectedPagesInOrder();
    const many = ids.length > 1;
    return [
      {
        label: t.pages.menu.newAfter,
        shortcut: 'Ctrl+Enter',
        onSelect: () => addPage('duplicatePositions', pageId),
      },
      { label: t.pages.menu.newWithDefaultCast, onSelect: () => addPage('defaultCastRow', pageId) },
      'separator',
      { label: t.pages.menu.insertBefore, onSelect: () => insertPageBefore(pageId) },
      { label: t.pages.menu.insertAfter, onSelect: () => addPage('duplicatePositions', pageId) },
      'separator',
      {
        label: many ? format(t.pages.menu.duplicateMany, { count: ids.length }) : t.pages.menu.duplicate,
        shortcut: 'Ctrl+D',
        onSelect: () => duplicatePages(ids),
      },
      { label: t.pages.menu.rename, disabled: many, onSelect: () => setRenamingId(pageId) },
      {
        label: t.pages.menu.travelArrows,
        disabled: many || pages[0]?.id === pageId,
        onSelect: () => {
          const song = useSongStore.getState();
          song.setCurrentPage(pageId);
          const ids = song.addTravelArrows();
          useUiStore.getState().setSelection([], ids);
        },
      },
      {
        label: t.pages.menu.background,
        disabled: many,
        onSelect: () => useDialogStore.getState().setPageBackgroundDialog(pageId),
      },
      'separator',
      {
        label: many ? format(t.pages.menu.deleteMany, { count: ids.length }) : t.pages.menu.delete,
        shortcut: 'Supr',
        danger: true,
        disabled: ids.length >= pages.length,
        onSelect: () => void deletePages(ids),
      },
    ];
  };

  return (
    <aside
      className="flex w-[220px] shrink-0 flex-col border-r border-line bg-app"
      aria-label={t.pages.heading}
      onMouseDown={() => useUiStore.getState().setFocusZone('pages')}
    >
      <h2 className="px-3 pt-4 pb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t.pages.heading}
      </h2>
      <ol
        className="flex-1 overflow-y-auto px-2 pb-2"
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropIndex(null);
        }}
        onDrop={onDrop}
      >
        {pages.map((page, index) => (
          <li
            key={page.id}
            ref={page.id === currentPageId ? activeRef : undefined}
            className="relative py-0.5"
            onDragOver={(e) => onDragOverItem(e, index)}
          >
            {dropIndex === index && <DropLine position="top" />}
            <PageItem
              page={page}
              index={index}
              people={people}
              settings={settings}
              assets={assets}
              current={page.id === currentPageId}
              selected={selected.has(page.id)}
              renaming={renamingId === page.id}
              onClick={onItemClick}
              onContextMenu={onContextMenu}
              onDragStart={onDragStart}
              onDragEnd={() => setDropIndex(null)}
              onStartRename={setRenamingId}
              onFinishRename={() => setRenamingId(null)}
            />
            {dropIndex === pages.length && index === pages.length - 1 && <DropLine position="bottom" />}
          </li>
        ))}
      </ol>
      <div className="border-t border-line p-2">
        <button
          type="button"
          title={t.pages.newPageHint}
          onClick={() => addPage('duplicatePositions')}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-line py-2 text-muted hover:border-faint hover:text-fg"
        >
          <Plus size={14} />
          {t.pages.newPage}
        </button>
      </div>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menuItems(menu.pageId)} onClose={() => setMenu(null)} />
      )}
    </aside>
  );
}

function DropLine({ position }: { position: 'top' | 'bottom' }) {
  return (
    <span
      className={`pointer-events-none absolute right-1 left-1 h-0.5 rounded bg-accent ${
        position === 'top' ? '-top-px' : '-bottom-px'
      }`}
    />
  );
}

interface PageItemProps {
  page: Page;
  index: number;
  people: readonly Person[];
  settings: SongSettings;
  assets: readonly Asset[];
  current: boolean;
  selected: boolean;
  renaming: boolean;
  onClick: (e: MouseEvent, pageId: ID, index: number) => void;
  onContextMenu: (e: MouseEvent, pageId: ID) => void;
  onDragStart: (e: DragEvent, pageId: ID) => void;
  onDragEnd: () => void;
  onStartRename: (pageId: ID) => void;
  onFinishRename: () => void;
}

const PageItem = memo(function PageItem(props: PageItemProps) {
  const { page, index, current, selected, renaming } = props;
  const highlight = current ? 'bg-raised' : selected ? 'bg-accent-soft/60' : 'hover:bg-panel';
  return (
    <div
      role="button"
      tabIndex={-1}
      aria-current={current ? 'true' : undefined}
      aria-label={`${index + 1}. ${page.title ?? t.pages.untitled}`}
      draggable={!renaming}
      onClick={(e) => props.onClick(e, page.id, index)}
      onContextMenu={(e) => props.onContextMenu(e, page.id)}
      onDragStart={(e) => props.onDragStart(e, page.id)}
      onDragEnd={props.onDragEnd}
      className={`flex w-full cursor-default gap-2 rounded-lg p-2 text-left outline-none ${highlight}`}
    >
      <span className="w-5 shrink-0 pt-0.5 text-right text-[12px] text-muted">{index + 1}</span>
      <span className="min-w-0 flex-1">
        <span
          className={`block overflow-hidden rounded-md border-2 ${
            current ? 'border-accent' : selected ? 'border-accent/50' : 'border-transparent'
          }`}
          style={{ width: THUMB_WIDTH + 4 }}
        >
          <PageCanvas
            width={THUMB_WIDTH}
            page={page}
            pageNumber={index + 1}
            people={props.people}
            settings={props.settings}
            assets={props.assets}
            detail="thumbnail"
          />
        </span>
        {renaming ? (
          <RenameInput page={page} onDone={props.onFinishRename} />
        ) : (
          <span
            className={`mt-1.5 block truncate ${page.title ? '' : 'text-faint italic'}`}
            onDoubleClick={(e) => {
              e.stopPropagation();
              props.onStartRename(page.id);
            }}
          >
            {page.title ?? t.pages.untitled}
          </span>
        )}
      </span>
    </div>
  );
});

function RenameInput({ page, onDone }: { page: Page; onDone: () => void }) {
  const [value, setValue] = useState(page.title ?? '');
  const done = useRef(false);
  const commit = (save: boolean): void => {
    if (done.current) return;
    done.current = true;
    if (save) useSongStore.getState().renamePage(page.id, value);
    onDone();
  };
  return (
    <input
      autoFocus
      aria-label={t.pages.renameLabel}
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onBlur={() => commit(true)}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter') commit(true);
        if (e.key === 'Escape') commit(false);
      }}
      className="mt-1 w-full rounded border border-accent bg-panel px-1.5 py-0.5 outline-none"
    />
  );
}
