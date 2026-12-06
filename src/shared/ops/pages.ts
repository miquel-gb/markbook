import type { Annotation, ID, Page, Song } from '../model/types';
import { type IdGenerator, newId } from '../utils/id';
import { createPage, layoutRow } from './song';

/** Returns a copy of the song with one page replaced by `fn(page)`. Unknown ids leave the song as is. */
export function updatePage(song: Song, pageId: ID, fn: (page: Page) => Page): Song {
  let changed = false;
  const pages = song.pages.map((p) => {
    if (p.id !== pageId) return p;
    const next = fn(p);
    if (next !== p) changed = true;
    return next;
  });
  return changed ? { ...song, pages } : song;
}

export function pageIndexOf(song: Song, pageId: ID): number {
  return song.pages.findIndex((p) => p.id === pageId);
}

function cloneAnnotation(a: Annotation, genId: IdGenerator): Annotation {
  return { ...structuredClone(a), id: genId() };
}

/** Exact copy of a page (title, notes, markers, annotations) with fresh ids. */
export function clonePage(page: Page, genId: IdGenerator = newId): Page {
  return {
    ...structuredClone(page),
    id: genId(),
    annotations: page.annotations.map((a) => cloneAnnotation(a, genId)),
  };
}

export type NewPageMode = 'duplicatePositions' | 'defaultCastRow';

/**
 * Builds a new page. `duplicatePositions` copies only the marker positions of `source`
 * (the usual choreography workflow); `defaultCastRow` places the default cast in a centred row.
 */
export function buildNewPage(
  song: Song,
  source: Page | undefined,
  mode: NewPageMode,
  genId: IdGenerator = newId,
): Page {
  if (mode === 'duplicatePositions' && source) {
    // The page's own background (if any) usually still applies to the next position.
    // Travel curves belong to the move into the source page, not to the new one.
    const markers = source.markers.map(({ personId, x, y, label }) =>
      label === undefined ? { personId, x, y } : { personId, x, y, label },
    );
    const page = createPage({ markers }, genId);
    return source.backgroundOverride
      ? { ...page, backgroundOverride: { ...source.backgroundOverride } }
      : page;
  }
  if (mode === 'defaultCastRow') {
    return createPage({ markers: layoutRow(song.defaultPersonIds, song.settings.markerSize) }, genId);
  }
  return createPage({}, genId);
}

/** Inserts pages so that the first one ends up at `index` (clamped). */
export function insertPages(song: Song, index: number, pages: Page[]): Song {
  const at = Math.max(0, Math.min(index, song.pages.length));
  return { ...song, pages: [...song.pages.slice(0, at), ...pages, ...song.pages.slice(at)] };
}

/** Adds a new page right after `afterPageId` (or at the end if not found). */
export function addPageAfter(
  song: Song,
  afterPageId: ID,
  mode: NewPageMode,
  genId: IdGenerator = newId,
): { song: Song; page: Page } {
  const index = pageIndexOf(song, afterPageId);
  const source = song.pages[index];
  const page = buildNewPage(song, source, mode, genId);
  return { song: insertPages(song, index < 0 ? song.pages.length : index + 1, [page]), page };
}

/** Duplicates the given pages; each copy goes right after its original. Returns the new ids in page order. */
export function duplicatePages(
  song: Song,
  pageIds: readonly ID[],
  genId: IdGenerator = newId,
): { song: Song; newIds: ID[] } {
  const selected = new Set(pageIds);
  const newIds: ID[] = [];
  const pages: Page[] = [];
  for (const page of song.pages) {
    pages.push(page);
    if (selected.has(page.id)) {
      const copy = clonePage(page, genId);
      newIds.push(copy.id);
      pages.push(copy);
    }
  }
  return { song: newIds.length ? { ...song, pages } : song, newIds };
}

/** Deletes pages. A song always keeps at least one page: deleting all of them is refused. */
export function deletePages(song: Song, pageIds: readonly ID[]): Song {
  const remove = new Set(pageIds);
  const pages = song.pages.filter((p) => !remove.has(p.id));
  if (pages.length === 0 || pages.length === song.pages.length) return song;
  return { ...song, pages };
}

/**
 * Moves pages (keeping their relative order) so they are inserted before the page that was at
 * `targetIndex` in the current list; `targetIndex === pages.length` moves them to the end.
 */
export function movePages(song: Song, pageIds: readonly ID[], targetIndex: number): Song {
  const moving = new Set(pageIds);
  const moved = song.pages.filter((p) => moving.has(p.id));
  if (moved.length === 0) return song;
  const before = song.pages.slice(0, Math.max(0, targetIndex)).filter((p) => moving.has(p.id)).length;
  const rest = song.pages.filter((p) => !moving.has(p.id));
  const at = Math.max(0, Math.min(targetIndex - before, rest.length));
  const pages = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
  const same = pages.every((p, i) => p === song.pages[i]);
  return same ? song : { ...song, pages };
}

/** Sets or clears (empty / whitespace) a page title. */
export function renamePage(song: Song, pageId: ID, title: string): Song {
  const trimmed = title.trim();
  return updatePage(song, pageId, (p) => {
    if ((p.title ?? '') === trimmed) return p;
    const { title: _old, ...rest } = p;
    return trimmed ? { ...rest, title: trimmed } : rest;
  });
}

export function setPageNotes(song: Song, pageId: ID, notes: string): Song {
  return updatePage(song, pageId, (p) => (p.notes === notes ? p : { ...p, notes }));
}
