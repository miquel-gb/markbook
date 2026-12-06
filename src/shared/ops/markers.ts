import { STAGE_HEIGHT, STAGE_WIDTH } from '../model/constants';
import type { ID, Marker, Song } from '../model/types';
import { updatePage } from './pages';

export interface Point {
  x: number;
  y: number;
}

/** Keeps a point inside the logical stage. */
export function clampToStage(p: Point): Point {
  return {
    x: Math.round(Math.max(0, Math.min(STAGE_WIDTH, p.x)) * 100) / 100,
    y: Math.round(Math.max(0, Math.min(STAGE_HEIGHT, p.y)) * 100) / 100,
  };
}

export interface MarkerMove extends Point {
  personId: ID;
}

/** Moves existing markers of a page to absolute positions (clamped to the stage). */
export function moveMarkers(song: Song, pageId: ID, moves: readonly MarkerMove[]): Song {
  const byId = new Map(moves.map((m) => [m.personId, m]));
  return updatePage(song, pageId, (page) => {
    let changed = false;
    const markers = page.markers.map((m) => {
      const move = byId.get(m.personId);
      if (!move) return m;
      const p = clampToStage(move);
      if (p.x === m.x && p.y === m.y) return m;
      changed = true;
      return { ...m, ...p };
    });
    return changed ? { ...page, markers } : page;
  });
}

/** Moves markers by a delta (e.g. keyboard arrows). */
export function nudgeMarkers(song: Song, pageId: ID, personIds: readonly ID[], dx: number, dy: number): Song {
  const page = song.pages.find((p) => p.id === pageId);
  if (!page) return song;
  const ids = new Set(personIds);
  const moves = page.markers
    .filter((m) => ids.has(m.personId))
    .map((m) => ({ personId: m.personId, x: m.x + dx, y: m.y + dy }));
  return moveMarkers(song, pageId, moves);
}

/**
 * Places markers on a page: people already on the page are moved, the rest are added.
 * People that are not in the song's cast are ignored. A person appears at most once per page.
 */
export function placeMarkers(song: Song, pageId: ID, markers: readonly Marker[]): Song {
  const cast = new Set(song.people.map((p) => p.id));
  const incoming = new Map<ID, Marker>();
  for (const m of markers) if (cast.has(m.personId)) incoming.set(m.personId, m);
  if (incoming.size === 0) return song;
  return updatePage(song, pageId, (page) => {
    const existing = new Set(page.markers.map((m) => m.personId));
    const updated = page.markers.map((m) => {
      const n = incoming.get(m.personId);
      return n ? { ...m, ...clampToStage(n) } : m;
    });
    const added = [...incoming.values()]
      .filter((m) => !existing.has(m.personId))
      .map((m) => ({ ...m, ...clampToStage(m) }));
    return { ...page, markers: [...updated, ...added] };
  });
}

/** Removes people from one page (they stay in the cast). */
export function removeMarkers(song: Song, pageId: ID, personIds: readonly ID[]): Song {
  const ids = new Set(personIds);
  return updatePage(song, pageId, (page) => {
    const markers = page.markers.filter((m) => !ids.has(m.personId));
    return markers.length === page.markers.length ? page : { ...page, markers };
  });
}

/**
 * Finds a free spot for a new marker: scans rows from the front of the stage (bottom) upwards,
 * from the centre outwards, and returns the first point not overlapping any existing marker.
 */
export function findFreeSpot(markers: readonly Point[], markerSize: number): Point {
  const step = markerSize * 1.4;
  const minDist = markerSize * 1.1;
  const cx = STAGE_WIDTH / 2;
  const columns = Math.floor((STAGE_WIDTH / 2 - markerSize) / step);
  for (let y = STAGE_HEIGHT * 0.8; y >= markerSize; y -= step) {
    for (let i = 0; i <= columns; i++) {
      for (const sign of i === 0 ? [1] : [1, -1]) {
        const x = cx + sign * i * step;
        if (markers.every((m) => Math.hypot(m.x - x, m.y - y) >= minDist)) {
          return { x: Math.round(x), y: Math.round(y) };
        }
      }
    }
  }
  return { x: cx, y: STAGE_HEIGHT / 2 };
}
