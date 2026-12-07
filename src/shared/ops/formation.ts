/**
 * Formation tools for the selected people of a page: align, distribute and shapes, and the
 * travel paths from the previous page.
 */
import type { ArrowAnnotation, ID, Marker, Page, Person, Song, TravelBend } from '../model/types';
import { newId } from '../utils/id';
import { type MarkerMove, moveMarkers, type Point } from './markers';
import { FORMATION_SHAPES, type FormationShape, shapeMoves } from './shapes';

export type FormationTool = 'alignRow' | 'alignColumn' | 'distribute';
/** What the selection bar can do to the selected people: a tool or a shape. */
export type FormationAction = FormationTool | FormationShape;

const isShape = (action: FormationAction): action is FormationShape =>
  (FORMATION_SHAPES as readonly string[]).includes(action);

const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * New positions for `markers` (the selection, at least two):
 * - alignRow: same y (the average), keeping x;
 * - alignColumn: same x (the average), keeping y;
 * - distribute: even spacing along the axis where they spread most, keeping the ends.
 */
export function formationMoves(markers: readonly Marker[], tool: FormationTool): MarkerMove[] {
  if (markers.length < 2) return [];
  const xs = markers.map((m) => m.x);
  const ys = markers.map((m) => m.y);
  const avg = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
  switch (tool) {
    case 'alignRow': {
      const y = round(avg(ys));
      return markers.map((m) => ({ personId: m.personId, x: m.x, y }));
    }
    case 'alignColumn': {
      const x = round(avg(xs));
      return markers.map((m) => ({ personId: m.personId, x, y: m.y }));
    }
    case 'distribute': {
      const spreadX = Math.max(...xs) - Math.min(...xs);
      const spreadY = Math.max(...ys) - Math.min(...ys);
      const axis: 'x' | 'y' = spreadX >= spreadY ? 'x' : 'y';
      const sorted = [...markers].sort((a, b) => a[axis] - b[axis] || a.personId.localeCompare(b.personId));
      const first = sorted[0]?.[axis] ?? 0;
      const last = sorted[sorted.length - 1]?.[axis] ?? 0;
      const step = (last - first) / (sorted.length - 1);
      return sorted.map((m, i) => ({
        personId: m.personId,
        x: m.x,
        y: m.y,
        [axis]: round(first + step * i),
      }));
    }
  }
}

/** Applies a formation tool or shape to the selected people of a page. */
export function applyFormation(
  song: Song,
  pageId: ID,
  personIds: readonly ID[],
  action: FormationAction,
): Song {
  const page = song.pages.find((p) => p.id === pageId);
  if (!page) return song;
  const ids = new Set(personIds);
  const selected = page.markers.filter((m) => ids.has(m.personId));
  const moves = isShape(action)
    ? shapeMoves(selected, action, song.settings.markerSize)
    : formationMoves(selected, action);
  return moveMarkers(song, pageId, moves);
}

export interface TravelPath {
  personId: ID;
  from: Point;
  to: Point;
  /** Present when the path is curved. */
  bend?: TravelBend;
}

/** People who are on both pages and moved at least `minDistance` units. */
export function travelPaths(previous: Page, current: Page, minDistance = 1): TravelPath[] {
  const before = new Map(previous.markers.map((m) => [m.personId, m]));
  const paths: TravelPath[] = [];
  for (const m of current.markers) {
    const p = before.get(m.personId);
    if (p && Math.hypot(m.x - p.x, m.y - p.y) >= minDistance) {
      const path: TravelPath = { personId: m.personId, from: { x: p.x, y: p.y }, to: { x: m.x, y: m.y } };
      if (m.travelBend) path.bend = { ...m.travelBend };
      paths.push(path);
    }
  }
  return paths;
}

/** Point the curve passes through (the middle of the straight path when there is no bend). */
export function travelControlPoint(from: Point, to: Point, bend: TravelBend | undefined): Point {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  if (!bend) return { x: mx, y: my };
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // "Across" is to the left of the direction of travel: (dy, -dx) in screen coordinates.
  return { x: mx + dx * bend.along + dy * bend.across, y: my + dy * bend.along - dx * bend.across };
}

/**
 * Bend that makes the curve pass through `point`; null when the point is so close to the
 * straight middle that the path is better left straight.
 */
export function travelBendThrough(
  from: Point,
  to: Point,
  point: Point,
  straightWithin = 8,
): TravelBend | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return null;
  const ox = point.x - (from.x + to.x) / 2;
  const oy = point.y - (from.y + to.y) / 2;
  if (Math.hypot(ox, oy) < straightWithin) return null;
  const r = (n: number): number => Math.round(n * 10000) / 10000;
  return { along: r((ox * dx + oy * dy) / len2), across: r((ox * dy - oy * dx) / len2) };
}

/**
 * Konva points of a travel path: two points when straight, three (through the middle) when
 * curved. Each end is pulled back by `trim` towards the middle so the arrow starts and ends
 * at the edge of the markers instead of their centre; short moves are trimmed less so the
 * arrow never vanishes or flips.
 */
export function travelPathPoints(path: TravelPath, trim = 0): number[] {
  const { from, to } = path;
  const m = travelControlPoint(from, to, path.bend);
  const len = Math.hypot(to.x - from.x, to.y - from.y);
  const gap = len > trim * 2 + 20 ? trim : len / 4;
  const towards = (p: Point, q: Point): Point => {
    const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { x: p.x + ((q.x - p.x) / d) * gap, y: p.y + ((q.y - p.y) / d) * gap };
  };
  const start = gap > 0 ? towards(from, path.bend ? m : to) : from;
  const end = gap > 0 ? towards(to, path.bend ? m : from) : to;
  return path.bend ? [start.x, start.y, m.x, m.y, end.x, end.y] : [start.x, start.y, end.x, end.y];
}

/**
 * Dashed arrows in each person's colour from their previous position to the current one,
 * trimmed so they start and end at the edge of the markers, and curved like the travel path.
 * Short moves and people who already have such an arrow on the page are skipped.
 */
export function travelArrows(
  previous: Page,
  current: Page,
  people: readonly Person[],
  markerSize: number,
  genId: () => ID = newId,
): ArrowAnnotation[] {
  const linked = linkedTravelers(current);
  return travelPaths(previous, current, markerSize)
    .filter((path) => !linked.has(path.personId))
    .map((path) => travelArrow(path, people, markerSize, genId));
}

/** People whose travel already has an arrow on the page. */
export function linkedTravelers(page: Page): Set<ID> {
  const result = new Set<ID>();
  for (const a of page.annotations) if (a.type === 'arrow' && a.travelOf) result.add(a.travelOf);
  return result;
}

/** Arrow in the person's colour along one travel path, trimmed so it does not cover the markers. */
export function travelArrow(
  path: TravelPath,
  people: readonly Person[],
  markerSize: number,
  genId: () => ID = newId,
): ArrowAnnotation {
  const { personId } = path;
  const color = people.find((p) => p.id === personId)?.color ?? '#FFFFFF';
  const points = travelPathPoints(path, markerSize / 2 + 6);
  return {
    id: genId(),
    type: 'arrow',
    points: points.map(round),
    color,
    strokeWidth: 3,
    dashed: true,
    curved: Boolean(path.bend),
    travelOf: personId,
  };
}

/**
 * Page `pageIndex` with its travel paths from the previous page added as arrows (with their
 * curves), for exports. People who already have a travel arrow on the page are left out, as in
 * the editor. The first page has no paths.
 */
export function pageWithTravelArrows(song: Song, pageIndex: number): Page | undefined {
  const page = song.pages[pageIndex];
  const previous = song.pages[pageIndex - 1];
  if (!page || !previous) return page;
  const linked = linkedTravelers(page);
  const arrows = travelPaths(previous, page)
    .filter((path) => !linked.has(path.personId))
    .map((path) => travelArrow(path, song.people, song.settings.markerSize, () => `travel-${path.personId}`));
  return arrows.length ? { ...page, annotations: [...page.annotations, ...arrows] } : page;
}

/** Sets or removes (null) the curve of a person's travel path into `pageId`. */
export function setTravelBend(song: Song, pageId: ID, personId: ID, bend: TravelBend | null): Song {
  return {
    ...song,
    pages: song.pages.map((page) =>
      page.id !== pageId
        ? page
        : {
            ...page,
            markers: page.markers.map((m) => {
              if (m.personId !== personId) return m;
              if (bend) return { ...m, travelBend: bend };
              const { travelBend: _removed, ...rest } = m;
              return rest;
            }),
          },
    ),
  };
}

export interface GuideSnap {
  /** x of another marker the point lines up with (vertical guide), if any. */
  x: number | null;
  /** y of another marker the point lines up with (horizontal guide), if any. */
  y: number | null;
}

/** Smart guides: the closest x and y of `others` within `tolerance` of `point`. */
export function alignmentGuides(
  point: { x: number; y: number },
  others: readonly { x: number; y: number }[],
  tolerance: number,
): GuideSnap {
  let x: number | null = null;
  let y: number | null = null;
  let bestX = tolerance;
  let bestY = tolerance;
  for (const o of others) {
    const dx = Math.abs(o.x - point.x);
    const dy = Math.abs(o.y - point.y);
    if (dx <= bestX) {
      bestX = dx;
      x = o.x;
    }
    if (dy <= bestY) {
      bestY = dy;
      y = o.y;
    }
  }
  return { x, y };
}
