import { type FormEvent, useId, useMemo, useState } from 'react';
import { PERSON_PALETTE } from '@shared/model/constants';
import type { Person } from '@shared/model/types';
import { nextUnusedColor, SIMILAR_COLOR_THRESHOLD } from '@shared/ops/people';
import { colorDistance } from '@shared/utils/color';
import { initialsFromName, MAX_INITIALS, normalizeInitials } from '@shared/utils/initials';
import { format, t } from '../i18n';
import { type PersonDialogState, useDialogStore } from '../store/dialogStore';
import { useLibraryStore } from '../store/libraryStore';
import { useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';
import { PersonAvatar } from './PersonAvatar';
import { Button, Modal } from './ui/Modal';

/** Renders the person dialog when it is open. */
export function PersonDialogHost() {
  const state = useDialogStore((s) => s.personDialog);
  const close = useDialogStore((s) => s.closePersonDialog);
  if (!state) return null;
  const key = state.mode === 'edit' ? state.personId : 'new';
  return <PersonDialog key={key} state={state} onClose={close} />;
}

function PersonDialog({ state, onClose }: { state: PersonDialogState; onClose: () => void }) {
  const people = useSongStore((s) => s.song.people);
  const defaultIds = useSongStore((s) => s.song.defaultPersonIds);
  const editing: Person | undefined =
    state.mode === 'edit' ? people.find((p) => p.id === state.personId) : undefined;
  const others = useMemo(() => people.filter((p) => p.id !== editing?.id), [people, editing]);

  const [name, setName] = useState(editing?.name ?? '');
  const [typedInitials, setTypedInitials] = useState(editing?.initials ?? '');
  const [initialsTouched, setInitialsTouched] = useState(editing !== undefined);
  const [color, setColor] = useState(editing?.color ?? nextUnusedColor(people));
  const [isDefault, setIsDefault] = useState(editing ? defaultIds.includes(editing.id) : true);
  const [addToPage, setAddToPage] = useState(true);
  const inLibrary = useLibraryStore((s) => (editing ? s.people.some((p) => p.id === editing.id) : false));
  const [toLibrary, setToLibrary] = useState(inLibrary);
  const [showErrors, setShowErrors] = useState(false);
  const ids = { name: useId(), initials: useId(), color: useId() };

  const initials = initialsTouched ? normalizeInitials(typedInitials) : initialsFromName(name);
  const usedColors = new Set(others.map((p) => p.color.toUpperCase()));
  const sameInitials = others.filter((p) => initials && p.initials === initials);
  const similarColor = others.filter((p) => colorDistance(p.color, color) < SIMILAR_COLOR_THRESHOLD);
  const nameMissing = name.trim().length === 0;

  const submit = (e?: FormEvent): void => {
    e?.preventDefault();
    if (nameMissing || !initials) {
      setShowErrors(true);
      return;
    }
    const store = useSongStore.getState();
    let saved: Person;
    if (editing) {
      store.updatePerson(editing.id, { name, initials, color }, isDefault);
      saved = { ...editing, name: name.trim(), initials, color };
    } else {
      saved = store.addPerson(
        { name, initials, color },
        { isDefault, ...(addToPage ? { addToPageId: store.currentPageId } : {}) },
      );
      if (addToPage) useUiStore.getState().setSelectedPersons([saved.id]);
    }
    // Library people are kept up to date when edited; others only if asked to.
    if (toLibrary || inLibrary) void useLibraryStore.getState().save([saved], store.song.title);
    onClose();
  };

  const names = (list: Person[]): string => list.map((p) => p.name).join(', ');

  return (
    <Modal
      title={editing ? t.personDialog.editTitle : t.personDialog.createTitle}
      onClose={onClose}
      widthClass="w-[720px]"
      footer={
        <>
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={() => submit()}>
            {editing ? t.personDialog.submitEdit : t.personDialog.submitCreate}
          </Button>
        </>
      }
    >
      <form className="flex gap-7" onSubmit={submit}>
        <div className="w-44 shrink-0">
          <p className="mb-2 text-[12px] text-muted">{t.personDialog.preview}</p>
          <div className="flex h-24 items-center justify-center rounded-lg bg-black">
            <PersonAvatar initials={initials || '?'} color={color} size={52} />
          </div>
          <div className="mt-2 flex h-16 items-center justify-center rounded-lg bg-white">
            <PersonAvatar initials={initials || '?'} color={color} size={38} outlined />
          </div>
          <p className="mt-2 text-[11px] leading-snug text-faint">{t.personDialog.previewHint}</p>
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          <div className="flex gap-3">
            <label className="flex-1" htmlFor={ids.name}>
              <span className="mb-1.5 block text-[12px] text-muted">{t.personDialog.name}</span>
              <input
                id={ids.name}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={t.personDialog.namePlaceholder}
                className="w-full rounded-md border border-line bg-app px-3 py-2 outline-none focus:border-accent"
              />
            </label>
            <label className="w-28" htmlFor={ids.initials}>
              <span className="mb-1.5 block text-[12px] text-muted">{t.personDialog.initials}</span>
              <input
                id={ids.initials}
                value={initials}
                maxLength={MAX_INITIALS + 2}
                onChange={(e) => {
                  setTypedInitials(e.target.value);
                  setInitialsTouched(e.target.value.trim().length > 0);
                }}
                className="w-full rounded-md border border-line bg-app px-3 py-2 font-semibold outline-none focus:border-accent"
              />
            </label>
          </div>
          <div className="-mt-2 space-y-1 text-[12px]">
            <p className="text-faint">{t.personDialog.initialsHint}</p>
            {showErrors && nameMissing && <p className="text-red-400">{t.personDialog.nameRequired}</p>}
            {sameInitials.length > 0 && (
              <p className="text-warn">
                {format(t.personDialog.duplicateInitials, { names: names(sameInitials) })}
              </p>
            )}
          </div>

          <fieldset>
            <legend className="mb-2 text-[12px] text-muted">{t.personDialog.color}</legend>
            <div className="grid grid-cols-10 gap-2">
              {PERSON_PALETTE.map((c) => {
                const active = c.toUpperCase() === color.toUpperCase();
                return (
                  <button
                    key={c}
                    type="button"
                    aria-label={c}
                    aria-pressed={active}
                    onClick={() => setColor(c)}
                    className={`relative h-9 w-9 rounded-full ${
                      active ? 'ring-2 ring-fg ring-offset-2 ring-offset-panel' : ''
                    }`}
                    style={{ background: c }}
                  >
                    {usedColors.has(c.toUpperCase()) && (
                      <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-panel bg-faint" />
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[12px] text-faint">
              {t.personDialog.colorHint}{' '}
              <label htmlFor={ids.color} className="cursor-pointer text-accent underline">
                {t.personDialog.customColor}
              </label>
              <input
                id={ids.color}
                type="color"
                value={color.length === 7 ? color : '#ffffff'}
                onChange={(e) => setColor(e.target.value.toUpperCase())}
                className="sr-only"
              />
            </p>
            {similarColor.length > 0 && (
              <p className="mt-1 text-[12px] text-warn">
                {format(t.personDialog.similarColor, { names: names(similarColor) })}
              </p>
            )}
          </fieldset>

          <div className="space-y-2.5 pt-1">
            <Checkbox checked={isDefault} onChange={setIsDefault} label={t.personDialog.isDefault} />
            {!editing && (
              <Checkbox checked={addToPage} onChange={setAddToPage} label={t.personDialog.addToPage} />
            )}
            {!inLibrary && (
              <Checkbox checked={toLibrary} onChange={setToLibrary} label={t.personDialog.saveToLibrary} />
            )}
          </div>
          {/* Lets Enter submit from any field. */}
          <button type="submit" className="hidden" />
        </div>
      </form>
    </Modal>
  );
}

function Checkbox({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex items-center gap-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-accent"
      />
      <span>{label}</span>
    </label>
  );
}
