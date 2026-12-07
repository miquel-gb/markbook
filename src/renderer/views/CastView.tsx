import { useMemo, useState } from 'react';
import { AlertTriangle, Pencil, Search, Trash2, X } from 'lucide-react';
import type { Person } from '@shared/model/types';
import { findDuplicateInitials, findSimilarColors } from '@shared/ops/people';
import { libraryPeopleNotInSong } from '@shared/ops/library';
import { removePersonFromCast } from '../actions';
import { addFromLibrary, copyCastFromSong, importPeopleFromCsv, saveCastToLibrary } from '../libraryActions';
import { useLibraryStore } from '../store/libraryStore';
import { PersonAvatar } from '../components/PersonAvatar';
import { Switch } from '../components/ui/Switch';
import { format, t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');
}

/** Whole-song cast table (mockup 04) with the people library panel beside it. */
export function CastView() {
  const song = useSongStore((s) => s.song);
  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const setPersonDefault = useSongStore((s) => s.setPersonDefault);
  const openPersonDialog = useDialogStore((s) => s.openPersonDialog);
  const [query, setQuery] = useState('');

  const pageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of song.pages)
      for (const m of p.markers) counts.set(m.personId, (counts.get(m.personId) ?? 0) + 1);
    return counts;
  }, [song.pages]);

  const similar = useMemo(() => findSimilarColors(song.people), [song.people]);
  const duplicates = useMemo(() => findDuplicateInitials(song.people), [song.people]);
  const flagged = new Set([...similar.flat(), ...duplicates.flat()].map((p) => p.id));
  const onPage = new Set(page?.markers.map((m) => m.personId));
  const defaults = new Set(song.defaultPersonIds);
  const total = song.pages.length;

  const q = normalize(query.trim());
  const visible = q
    ? song.people.filter((p) => normalize(p.name).includes(q) || normalize(p.initials).includes(q))
    : song.people;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-8 py-6">
        <div className="mb-4 flex items-start gap-4">
          <div className="flex-1">
            <h1 className="text-[22px] font-semibold">{t.cast.title}</h1>
            <p className="mt-0.5 text-muted">
              {format(t.cast.summary, { people: song.people.length, defaults: song.defaultPersonIds.length })}
            </p>
          </div>
          <label className="flex w-72 items-center gap-2 rounded-md border border-line bg-panel px-3 py-2 focus-within:border-accent">
            <Search size={14} className="text-muted" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.cast.search}
              aria-label={t.cast.search}
              className="flex-1 bg-transparent outline-none placeholder:text-faint"
            />
          </label>
          <button
            type="button"
            onClick={() => openPersonDialog({ mode: 'create' })}
            className="rounded-md bg-accent px-4 py-2 font-semibold text-accent-ink hover:brightness-110"
          >
            {t.cast.newPerson}
          </button>
        </div>

        {(similar.length > 0 || duplicates.length > 0) && (
          <div className="mb-4 space-y-1.5 rounded-[10px] border border-review/50 bg-review/10 px-4 py-3 text-review">
            {similar.map(([a, b]) => (
              <Warning
                key={`${a.id}-${b.id}`}
                text={format(t.cast.similarColors, { a: label(a), b: label(b) })}
                action={t.cast.changeColor}
                onAction={() => openPersonDialog({ mode: 'edit', personId: b.id })}
              />
            ))}
            {duplicates.map((group) => (
              <Warning
                key={group.map((p) => p.id).join('-')}
                text={format(t.cast.duplicateInitials, {
                  names: group.map((p) => p.name).join(', '),
                  initials: group[0]?.initials ?? '',
                })}
              />
            ))}
          </div>
        )}

        <div className="overflow-hidden rounded-lg border border-line">
          <table className="w-full border-collapse">
            <thead>
              <tr className="text-left text-[11px] font-semibold tracking-wider text-muted uppercase">
                <th className="w-14 py-3 pl-4" />
                <th className="py-3">{t.cast.columns.name}</th>
                <th className="py-3">{t.cast.columns.initials}</th>
                <th className="py-3">{t.cast.columns.isDefault}</th>
                <th className="py-3">{format(t.cast.columns.onPage, { number: pageIndex + 1 })}</th>
                <th className="py-3">{t.cast.columns.appearsIn}</th>
                <th className="w-24 py-3" />
              </tr>
            </thead>
            <tbody>
              {visible.map((person) => {
                const count = pageCounts.get(person.id) ?? 0;
                const present = onPage.has(person.id);
                return (
                  <tr
                    key={person.id}
                    className={`border-t border-line ${flagged.has(person.id) ? 'bg-review/5' : ''}`}
                  >
                    <td className="py-2 pl-4">
                      <PersonAvatar
                        initials={person.initials}
                        color={person.color}
                        textColor={person.textColor}
                      />
                    </td>
                    <td className="py-2">{person.name}</td>
                    <td className="py-2 font-mono text-muted">{person.initials}</td>
                    <td className="py-2">
                      <Switch
                        checked={defaults.has(person.id)}
                        onChange={(v) => setPersonDefault(person.id, v)}
                        label={t.sidebar.defaultToggle}
                      />
                    </td>
                    <td className={`py-2 ${present ? 'text-playing' : 'text-faint'}`}>
                      {present ? t.sidebar.onStage : t.sidebar.offStage}
                    </td>
                    <td className="py-2">
                      <div className="flex items-center gap-3">
                        <div className="h-1.5 w-32 overflow-hidden rounded-full bg-raised">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${total ? (count / total) * 100 : 0}%`,
                              background: person.color,
                            }}
                          />
                        </div>
                        <span className="text-[12px] text-muted">
                          {count}/{total}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 pr-4">
                      <div className="flex justify-end gap-1">
                        <IconAction
                          label={format(t.cast.editPerson, { name: person.name })}
                          onClick={() => openPersonDialog({ mode: 'edit', personId: person.id })}
                        >
                          <Pencil size={14} />
                        </IconAction>
                        <IconAction
                          label={format(t.cast.removePerson, { name: person.name })}
                          onClick={() => void removePersonFromCast(person.id)}
                        >
                          <Trash2 size={14} />
                        </IconAction>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="border-t border-line px-4 py-8 text-center text-muted">
              {song.people.length === 0 ? t.cast.empty : t.cast.noResults}
            </p>
          )}
        </div>
      </div>
      <LibraryPanel />
    </div>
  );
}

/** People library (mockup 04): people saved in the app that are not in this song. */
function LibraryPanel() {
  const song = useSongStore((s) => s.song);
  const library = useLibraryStore((s) => s.people);
  const available = useMemo(() => libraryPeopleNotInSong(library, song), [library, song]);
  const savedIds = new Set(library.map((p) => p.id));
  const unsaved = song.people.some((p) => !savedIds.has(p.id));
  const l = t.library;

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-l border-line px-5 py-6" aria-label={l.title}>
      <h2 className="text-[18px] font-semibold">{l.title}</h2>
      <p className="mt-1 mb-4 text-[12px] text-muted">{l.subtitle}</p>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto">
        {available.map((person) => (
          <li
            key={person.id}
            className="group flex items-center gap-3 rounded-lg border border-line px-3 py-2.5"
          >
            <PersonAvatar initials={person.initials} color={person.color} textColor={person.textColor} />
            <div className="min-w-0 flex-1">
              <p className="truncate">{person.name}</p>
              <p className="truncate text-[12px] text-faint">
                {person.songs.length ? format(l.alsoIn, { songs: person.songs.join(', ') }) : l.noSongs}
              </p>
            </div>
            <IconAction
              label={format(l.removeNamed, { name: person.name })}
              onClick={() => void useLibraryStore.getState().remove(person.id)}
            >
              <X size={14} />
            </IconAction>
            <button
              type="button"
              aria-label={format(l.addNamed, { name: person.name })}
              onClick={() => addFromLibrary(person)}
              className="rounded-md border border-line px-3 py-1.5 text-[14px] hover:bg-raised"
            >
              {l.add}
            </button>
          </li>
        ))}
        {available.length === 0 && <li className="py-6 text-center text-[14px] text-faint">{l.empty}</li>}
      </ul>
      <div className="mt-4 space-y-2">
        {unsaved && song.people.length > 0 && (
          <PanelButton onClick={() => void saveCastToLibrary()}>{l.saveCast}</PanelButton>
        )}
        <PanelButton onClick={() => void importPeopleFromCsv()}>{l.importCsv}</PanelButton>
        <PanelButton onClick={() => void copyCastFromSong()}>{l.copyCast}</PanelButton>
      </div>
    </aside>
  );
}

function PanelButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="w-full rounded-md border border-line py-2.5 text-[14px] hover:bg-raised"
    >
      {children}
    </button>
  );
}

function label(p: Person): string {
  return `${p.name} (${p.initials})`;
}

function Warning({ text, action, onAction }: { text: string; action?: string; onAction?: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <AlertTriangle size={15} className="shrink-0" />
      <span className="flex-1">{text}</span>
      {action && onAction && (
        <button type="button" onClick={onAction} className="font-semibold underline">
          {action}
        </button>
      )}
    </div>
  );
}

function IconAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-md p-1.5 text-muted hover:bg-raised hover:text-fg"
    >
      {children}
    </button>
  );
}
