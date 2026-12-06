/**
 * Editor commands shared by menus, buttons and keyboard shortcuts.
 * They read fresh state from the stores, so they can be called from anywhere.
 */
import type { ID } from '@shared/model/types';
import { findFreeSpot } from '@shared/ops/markers';
import type { NewPageMode } from '@shared/ops/pages';
import { countPagesWithPerson } from '@shared/ops/people';
import { format, t } from './i18n';
import { askConfirm } from './store/dialogStore';
import { selectCurrentPage, useSongStore } from './store/songStore';
import { useUiStore } from './store/uiStore';

const song = () => useSongStore.getState();
const ui = () => useUiStore.getState();

/** Selected pages in document order (always at least the current page). */
export function selectedPagesInOrder(): ID[] {
  const selected = new Set([...ui().selectedPageIds, song().currentPageId]);
  return song()
    .song.pages.filter((p) => selected.has(p.id))
    .map((p) => p.id);
}

export function addPage(mode: NewPageMode, afterPageId?: ID): void {
  const id = song().addPage(mode, afterPageId);
  ui().setSelectedPages([id]);
}

/** Inserts a page before `pageId` that copies its positions. */
export function insertPageBefore(pageId: ID): void {
  const s = song();
  const index = s.song.pages.findIndex((p) => p.id === pageId);
  const newId = s.addPage('duplicatePositions', pageId);
  s.movePages([newId], index);
  ui().setSelectedPages([newId]);
}

export function duplicatePages(pageIds: ID[] = selectedPagesInOrder()): void {
  const newIds = song().duplicatePages(pageIds);
  if (newIds.length) ui().setSelectedPages(newIds);
}

export async function deletePages(pageIds: ID[] = selectedPagesInOrder()): Promise<void> {
  const total = song().song.pages.length;
  if (pageIds.length === 0 || pageIds.length >= total) return;
  const many = pageIds.length > 1;
  const ok = await askConfirm({
    title: many
      ? format(t.pages.confirmDelete.titleMany, { count: pageIds.length })
      : t.pages.confirmDelete.title,
    message: t.pages.confirmDelete.message,
    confirmLabel: t.pages.confirmDelete.confirm,
    cancelLabel: t.common.cancel,
    danger: true,
  });
  if (ok) song().deletePages(pageIds);
}

export function selectAllMarkers(): void {
  const page = selectCurrentPage(song());
  ui().setSelectedPersons(page?.markers.map((m) => m.personId) ?? []);
}

export function removeSelectedMarkers(): void {
  const ids = ui().selectedPersonIds;
  if (ids.length === 0) return;
  song().removeMarkers(ids);
  ui().setSelectedPersons([]);
}

export function copySelectedMarkers(): void {
  const ids = new Set(ui().selectedPersonIds);
  const page = selectCurrentPage(song());
  const markers = page?.markers.filter((m) => ids.has(m.personId)) ?? [];
  if (markers.length) ui().setClipboard(markers.map((m) => ({ ...m })));
}

/** Pastes copied markers at the same positions; people already on the page are moved there. */
export function pasteMarkers(): void {
  const clipboard = ui().clipboard;
  if (clipboard.length === 0) return;
  song().placeMarkers(clipboard);
  const cast = new Set(song().song.people.map((p) => p.id));
  ui().setSelectedPersons(clipboard.map((m) => m.personId).filter((id) => cast.has(id)));
}

export async function removePersonFromCast(personId: ID): Promise<void> {
  const s = song();
  const person = s.song.people.find((p) => p.id === personId);
  if (!person) return;
  const count = countPagesWithPerson(s.song, personId);
  const ok = await askConfirm({
    title: format(t.cast.confirmRemove.title, { name: person.name }),
    message: count > 0 ? format(t.cast.confirmRemove.message, { count }) : t.cast.confirmRemove.messageNone,
    confirmLabel: t.cast.confirmRemove.confirm,
    cancelLabel: t.common.cancel,
    danger: true,
  });
  if (ok) {
    s.removePerson(personId);
    ui().setSelectedPersons(ui().selectedPersonIds.filter((id) => id !== personId));
  }
}

/** Adds a person to the current page at a free spot (or selects them if already there). */
export function addPersonToCurrentPage(personId: ID): void {
  const page = selectCurrentPage(song());
  if (!page) return;
  if (!page.markers.some((m) => m.personId === personId)) {
    const spot = findFreeSpot(page.markers, song().song.settings.markerSize);
    song().placeMarkers([{ personId, ...spot }]);
  }
  ui().setSelectedPersons([personId]);
  ui().setFocusZone('stage');
}
