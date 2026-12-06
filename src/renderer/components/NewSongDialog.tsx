import { type ReactNode, useId, useMemo, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { assetDataUrl } from '@shared/backgrounds';
import { setSongBackground } from '@shared/ops/settings';
import type { Person } from '@shared/model/types';
import { libraryPeopleNotInSong } from '@shared/ops/library';
import { createSong, type FirstPageMode } from '@shared/ops/song';
import { type PickedBackground, pickBackgroundImage } from '../backgroundActions';
import { startNewDocument } from '../documentActions';
import { format, t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { useLibraryStore } from '../store/libraryStore';
import { useSongStore } from '../store/songStore';
import { PersonAvatar } from './PersonAvatar';
import { Button, Modal } from './ui/Modal';
import { Switch } from './ui/Switch';

type BackgroundChoice = 'black' | 'grid' | 'image';

function normalize(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLocaleLowerCase('es');
}

export function NewSongDialogHost() {
  const open = useDialogStore((s) => s.newSongDialog);
  if (!open) return null;
  return <NewSongDialog onClose={() => useDialogStore.getState().setNewSongDialog(false)} />;
}

/**
 * "Nueva canción" (mockup 02). The cast can be copied from the open song; choosing people
 * from the global people library arrives with the library in phase 5.
 */
function NewSongDialog({ onClose }: { onClose: () => void }) {
  const source = useSongStore((s) => s.song);
  const library = useLibraryStore((s) => s.people);
  // The open song's cast first, then library people who are not in it (unticked).
  const [candidates] = useState<Person[]>(() => [
    ...source.people,
    ...libraryPeopleNotInSong(library, source).map(({ songs: _songs, ...person }) => person),
  ]);
  const fromLibrary = new Set(candidates.slice(source.people.length).map((p) => p.id));
  const [title, setTitle] = useState('');
  const [background, setBackground] = useState<BackgroundChoice>('black');
  const [image, setImage] = useState<PickedBackground | null>(null);
  const [firstPage, setFirstPage] = useState<FirstPageMode>('defaultCastRow');
  const [selected, setSelected] = useState(() => new Set(source.people.map((p) => p.id)));
  const [defaults, setDefaults] = useState(() => new Set(source.defaultPersonIds));
  const [query, setQuery] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const titleId = useId();
  const n = t.newSong;

  const visible = useMemo(() => {
    const q = normalize(query.trim());
    return q ? candidates.filter((p) => normalize(p.name).includes(q)) : candidates;
  }, [query, candidates]);

  const toggle = (set: Set<string>, id: string, on: boolean): Set<string> => {
    const next = new Set(set);
    if (on) next.add(id);
    else next.delete(id);
    return next;
  };

  const uploadImage = async (): Promise<void> => {
    const picked = await pickBackgroundImage(image?.background);
    if (picked) {
      setImage(picked);
      setBackground('image');
    }
  };

  const create = async (): Promise<void> => {
    if (!title.trim()) {
      setShowErrors(true);
      return;
    }
    const people = candidates.filter((p) => selected.has(p.id)).map((p) => ({ ...p }));
    const song = createSong({
      title: title.trim(),
      people,
      defaultPersonIds: people.map((p) => p.id).filter((id) => defaults.has(id)),
      firstPage,
      stageFrontLabel: t.stage.defaultFrontLabel,
    });
    song.settings.showGrid = background === 'grid';
    const withBackground =
      background === 'image' && image ? setSongBackground(song, image.background, image.asset) : song;
    onClose();
    await startNewDocument(withBackground);
  };

  return (
    <Modal
      title={n.title}
      onClose={onClose}
      widthClass="w-[880px]"
      footer={
        <div className="flex w-full items-center">
          <span className="flex-1 text-[12px] text-muted">{n.footerHint}</span>
          <div className="flex gap-2">
            <Button onClick={onClose}>{t.common.cancel}</Button>
            <Button variant="primary" onClick={() => void create()}>
              {n.create}
            </Button>
          </div>
        </div>
      }
    >
      <div className="grid grid-cols-2 gap-8">
        <div className="space-y-5">
          <div>
            <label htmlFor={titleId} className="mb-1.5 block text-[12px] text-muted">
              {n.songTitle}
            </label>
            <input
              id={titleId}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void create();
              }}
              placeholder={n.songTitlePlaceholder}
              className="w-full rounded-md border border-line bg-app px-3 py-2.5 outline-none focus:border-accent"
            />
            {showErrors && !title.trim() && (
              <p className="mt-1 text-[12px] text-red-400">{n.titleRequired}</p>
            )}
          </div>

          <fieldset>
            <legend className="mb-2 text-[12px] text-muted">{n.background}</legend>
            <div className="grid grid-cols-3 gap-2">
              <BackgroundOption
                label={n.backgroundBlack}
                active={background === 'black'}
                onClick={() => setBackground('black')}
              >
                <span className="block h-full w-full rounded bg-black" />
              </BackgroundOption>
              <BackgroundOption
                label={n.backgroundGrid}
                active={background === 'grid'}
                onClick={() => setBackground('grid')}
              >
                <span
                  className="block h-full w-full rounded bg-black"
                  style={{
                    backgroundImage:
                      'linear-gradient(#2a2d35 1px, transparent 1px), linear-gradient(90deg, #2a2d35 1px, transparent 1px)',
                    backgroundSize: '12px 12px',
                  }}
                />
              </BackgroundOption>
              <BackgroundOption
                label={image ? image.asset.name : n.backgroundUpload}
                active={background === 'image'}
                onClick={() => void uploadImage()}
              >
                {image ? (
                  <img
                    src={assetDataUrl(image.asset)}
                    alt=""
                    className="h-full w-full rounded bg-black object-contain"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center rounded bg-raised text-muted">
                    <Upload size={16} />
                  </span>
                )}
              </BackgroundOption>
            </div>
            <p className="mt-2 text-[12px] text-faint">{n.backgroundHint}</p>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="mb-2 text-[12px] text-muted">{n.firstPage}</legend>
            <RadioRow
              checked={firstPage === 'defaultCastRow'}
              onChange={() => setFirstPage('defaultCastRow')}
              label={n.firstPageRow}
            />
            <RadioRow
              checked={firstPage === 'empty'}
              onChange={() => setFirstPage('empty')}
              label={n.firstPageEmpty}
            />
          </fieldset>
        </div>

        <div className="flex min-h-0 flex-col">
          <p className="mb-1.5 text-[12px] text-muted">
            {format(n.cast, { selected: selected.size, total: candidates.length })}
          </p>
          {candidates.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-4 text-muted">{n.castEmpty}</p>
          ) : (
            <>
              <label className="mb-2 flex items-center gap-2 rounded-md border border-line bg-app px-3 py-2 focus-within:border-accent">
                <Search size={14} className="text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={n.search}
                  aria-label={n.search}
                  className="flex-1 bg-transparent outline-none placeholder:text-faint"
                />
              </label>
              <p className="mb-1 text-[11px] text-faint">
                {source.people.length > 0
                  ? format(n.castSource, { title: source.title || t.topBar.untitledSong })
                  : n.castFromLibrary}
              </p>
              <div className="flex justify-between px-2 pb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">
                <span>{n.personColumn}</span>
                <span>{n.defaultColumn}</span>
              </div>
              <ul className="max-h-72 space-y-1 overflow-y-auto">
                {visible.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-md bg-app px-2 py-1.5">
                    <input
                      type="checkbox"
                      aria-label={p.name}
                      checked={selected.has(p.id)}
                      onChange={(e) => setSelected((s) => toggle(s, p.id, e.target.checked))}
                      className="h-4 w-4 accent-accent"
                    />
                    <PersonAvatar initials={p.initials} color={p.color} textColor={p.textColor} />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    {fromLibrary.has(p.id) && (
                      <span className="text-[11px] text-faint">{t.library.fromLibrary}</span>
                    )}
                    <Switch
                      checked={defaults.has(p.id) && selected.has(p.id)}
                      onChange={(v) => {
                        setDefaults((d) => toggle(d, p.id, v));
                        if (v) setSelected((s) => toggle(s, p.id, true));
                      }}
                      label={`${n.defaultColumn}: ${p.name}`}
                    />
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

interface BackgroundOptionProps {
  label: string;
  active: boolean;
  onClick?: () => void;
  disabled?: boolean;
  hint?: string;
  children: ReactNode;
}

function BackgroundOption({
  label,
  active,
  onClick,
  disabled = false,
  hint,
  children,
}: BackgroundOptionProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={hint}
      aria-pressed={active}
      className={`rounded-lg border p-1.5 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? 'border-accent bg-accent-soft' : 'border-line hover:border-faint'
      } ${disabled ? 'border-dashed' : ''}`}
    >
      <span className="block h-14">{children}</span>
      <span className="mt-1.5 block truncate px-0.5 text-[12px]">{label}</span>
    </button>
  );
}

function RadioRow({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <label
      className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 ${
        checked ? 'border-accent/60 bg-accent-soft/60' : 'border-line'
      }`}
    >
      <input type="radio" checked={checked} onChange={onChange} className="h-4 w-4 accent-accent" />
      {label}
    </label>
  );
}
