import { useMemo } from 'react';
import { contrastTextColor } from '@shared/utils/color';
import type { Person } from '@shared/model/types';
import { format, t } from '../i18n';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';
import { type SidebarTab, useUiStore } from '../store/uiStore';

/** Right zone: notes of the current page and the song's cast. Hidden with the toolbar toggle. */
export function Sidebar() {
  const tab = useUiStore((s) => s.sidebarTab);
  const setTab = useUiStore((s) => s.setSidebarTab);
  const castCount = useSongStore((s) => s.song.people.length);

  const tabs: ReadonlyArray<{ id: SidebarTab; label: string }> = [
    { id: 'notes', label: t.sidebar.notesTab },
    { id: 'cast', label: format(t.sidebar.castTab, { count: castCount }) },
  ];

  return (
    <aside
      className="flex w-[320px] shrink-0 flex-col border-l border-line bg-app"
      aria-label={t.sidebar.notesTab}
    >
      <div className="grid grid-cols-2 gap-1 border-b border-line p-3" role="tablist">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-md py-1.5 font-medium ${
              tab === item.id ? 'bg-raised text-fg' : 'text-muted hover:text-fg'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === 'notes' ? <NotesTab /> : <CastTab />}
    </aside>
  );
}

function NotesTab() {
  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const updatePageNotes = useSongStore((s) => s.updatePageNotes);
  if (!page) return null;

  return (
    <section className="flex min-h-0 flex-1 flex-col p-3">
      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
        {format(t.sidebar.notesHeading, { number: pageIndex + 1 })}
      </h3>
      <textarea
        key={page.id}
        value={page.notes}
        onChange={(e) => updatePageNotes(page.id, e.target.value)}
        placeholder={t.sidebar.notesPlaceholder}
        spellCheck
        className="min-h-0 flex-1 resize-none rounded-lg border border-line bg-panel p-3 text-[14px] leading-relaxed text-fg outline-none placeholder:text-faint focus:border-accent"
      />
    </section>
  );
}

function CastTab() {
  const people = useSongStore((s) => s.song.people);
  const page = useSongStore(selectCurrentPage);
  const onStage = useMemo(() => new Set(page?.markers.map((m) => m.personId)), [page]);

  return (
    <section className="flex min-h-0 flex-1 flex-col p-3">
      <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t.sidebar.castHeading}
      </h3>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {people.map((person) => (
          <CastRow key={person.id} person={person} present={onStage.has(person.id)} />
        ))}
      </ul>
    </section>
  );
}

function CastRow({ person, present }: { person: Person; present: boolean }) {
  return (
    <li className={`flex items-center gap-3 rounded-md px-2 py-1.5 ${present ? '' : 'opacity-40'}`}>
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
        style={{ background: person.color, color: person.textColor ?? contrastTextColor(person.color) }}
      >
        {person.initials}
      </span>
      <span className="min-w-0 flex-1 truncate">{person.name}</span>
      <span className={`text-[11px] ${present ? 'text-emerald-400' : 'text-faint'}`}>
        {present ? t.sidebar.onStage : t.sidebar.offStage}
      </span>
    </li>
  );
}
