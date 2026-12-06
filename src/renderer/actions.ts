/**
 * Editor commands shared by menus, buttons and keyboard shortcuts.
 * They read fresh state from the stores, so they can be called from anywhere.
 */
import type { ID } from '@shared/model/types';
import { cloneAnnotations } from '@shared/ops/annotations';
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

/** Selects everything on the current page (people and annotations). */
export function selectAll(): void {
  const page = selectCurrentPage(song());
  ui().setSelection(page?.markers.map((m) => m.personId) ?? [], page?.annotations.map((a) => a.id) ?? []);
}

export function clearSelection(): void {
  ui().setSelection([], []);
}

/**
 * Removes the selected people from the page and deletes the selected annotations; with a
 * travel path selected, makes it straight again.
 */
export function removeSelection(): void {
  const { selectedPersonIds, selectedAnnotationIds, selectedTravelId } = ui();
  if (selectedTravelId) {
    song().setTravelBend(selectedTravelId, null);
    return;
  }
  if (selectedPersonIds.length === 0 && selectedAnnotationIds.length === 0) return;
  song().removeSelection(selectedPersonIds, selectedAnnotationIds);
  clearSelection();
}

export function copySelection(): void {
  const people = new Set(ui().selectedPersonIds);
  const annotationIds = new Set(ui().selectedAnnotationIds);
  const page = selectCurrentPage(song());
  if (!page) return;
  const markers = page.markers.filter((m) => people.has(m.personId));
  const annotations = page.annotations.filter((a) => annotationIds.has(a.id));
  if (markers.length || annotations.length) {
    ui().setClipboard({
      markers: structuredClone(markers),
      annotations: structuredClone(annotations),
      sourcePageId: page.id,
    });
  }
}

/** Offset of annotations pasted on the page they were copied from, so they don't hide the originals. */
const PASTE_OFFSET = 24;

/**
 * Pastes copied items. People go to the same positions (anyone already on the page is moved
 * there); annotations are added as new copies.
 */
export function pasteClipboard(): void {
  const { markers, annotations, sourcePageId } = ui().clipboard;
  if (markers.length === 0 && annotations.length === 0) return;
  const offset = sourcePageId === song().currentPageId ? PASTE_OFFSET : 0;
  const copies = cloneAnnotations(annotations, offset, offset);
  song().pasteItems(markers, copies);
  const cast = new Set(song().song.people.map((p) => p.id));
  ui().setSelection(
    markers.map((m) => m.personId).filter((id) => cast.has(id)),
    copies.map((a) => a.id),
  );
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
