import { useMemo } from 'react';
import { Pencil } from 'lucide-react';
import type { Person } from '@shared/model/types';
import { format, t } from '../i18n';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';
import { type SidebarTab, useUiStore } from '../store/uiStore';
import { useDialogStore } from '../store/dialogStore';
import { addPersonToCurrentPage } from '../actions';
import { PERSON_DRAG_MIME } from '../canvas/dnd';
import { PersonAvatar } from './PersonAvatar';
import { Switch } from './ui/Switch';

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
      aria-label={t.sidebar.label}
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
              tab === item.id ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:text-fg'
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
  const defaults = useSongStore((s) => s.song.defaultPersonIds);
  const page = useSongStore(selectCurrentPage);
  const selected = useUiStore((s) => s.selectedPersonIds);
  const openPersonDialog = useDialogStore((s) => s.openPersonDialog);
  const onStage = useMemo(() => new Set(page?.markers.map((m) => m.personId)), [page]);
  const defaultSet = new Set(defaults);
  const selectedSet = new Set(selected);

  return (
    <section className="flex min-h-0 flex-1 flex-col p-3">
      <h3 className="mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t.sidebar.castHeading}
      </h3>
      <p className="mb-2 text-[11px] text-faint">{t.sidebar.castHint}</p>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto">
        {people.map((person) => (
          <CastRow
            key={person.id}
            person={person}
            present={onStage.has(person.id)}
            selected={selectedSet.has(person.id)}
            isDefault={defaultSet.has(person.id)}
            onEdit={() => openPersonDialog({ mode: 'edit', personId: person.id })}
          />
        ))}
      </ul>
      <button
        type="button"
        onClick={() => openPersonDialog({ mode: 'create' })}
        className="mt-2 rounded-md border border-dashed border-line py-2 text-muted hover:border-faint hover:text-fg"
      >
        {t.sidebar.newPerson}
      </button>
    </section>
  );
}

interface CastRowProps {
  person: Person;
  present: boolean;
  selected: boolean;
  isDefault: boolean;
  onEdit: () => void;
}

function CastRow({ person, present, selected, isDefault, onEdit }: CastRowProps) {
  const setPersonDefault = useSongStore((s) => s.setPersonDefault);
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(PERSON_DRAG_MIME, person.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={() => addPersonToCurrentPage(person.id)}
      onDoubleClick={onEdit}
      title={person.name}
      className={`group flex cursor-grab items-center gap-3 rounded-md px-2 py-1.5 hover:bg-raised ${
        selected ? 'bg-accent-soft' : ''
      }`}
    >
      <span className={`flex min-w-0 flex-1 items-center gap-3 ${present ? '' : 'opacity-40'}`}>
        <PersonAvatar initials={person.initials} color={person.color} textColor={person.textColor} />
        <span className="min-w-0 flex-1 truncate">{person.name}</span>
      </span>
      <button
        type="button"
        aria-label={format(t.cast.editPerson, { name: person.name })}
        title={format(t.cast.editPerson, { name: person.name })}
        onClick={(e) => {
          e.stopPropagation();
          onEdit();
        }}
        className="rounded p-1 text-muted opacity-0 group-hover:opacity-100 hover:text-fg"
      >
        <Pencil size={13} />
      </button>
      <span onClick={(e) => e.stopPropagation()}>
        <Switch
          checked={isDefault}
          onChange={(v) => setPersonDefault(person.id, v)}
          label={t.sidebar.defaultToggle}
        />
      </span>
    </li>
  );
}
