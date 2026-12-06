/**
 * Formation tools for the selected people of a page: align, distribute, mirror, and the
 * travel paths from the previous page.
 */
import type { ArrowAnnotation, ID, Marker, Page, Person, Song } from '../model/types';
import { newId } from '../utils/id';
import { setArrowCurved } from './annotations';
import { type MarkerMove, moveMarkers } from './markers';

export type FormationTool = 'alignRow' | 'alignColumn' | 'distribute' | 'mirror';

const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * New positions for `markers` (the selection, at least two):
 * - alignRow: same y (the average), keeping x;
 * - alignColumn: same x (the average), keeping y;
 * - distribute: even spacing along the axis where they spread most, keeping the ends;
 * - mirror: flipped left↔right around the centre of the selection.
 */
export function formationMoves(markers: readonly Marker[], tool: FormationTool): MarkerMove[] {
  if (markers.length === 0 || (markers.length < 2 && tool !== 'mirror')) return [];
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
    case 'mirror': {
      const centre = (Math.min(...xs) + Math.max(...xs)) / 2;
      return markers.map((m) => ({ personId: m.personId, x: round(2 * centre - m.x), y: m.y }));
    }
  }
}

/** Applies a formation tool to the selected people of a page. */
export function applyFormation(song: Song, pageId: ID, personIds: readonly ID[], tool: FormationTool): Song {
  const page = song.pages.find((p) => p.id === pageId);
  if (!page) return song;
  const ids = new Set(personIds);
  return moveMarkers(
    song,
    pageId,
    formationMoves(
      page.markers.filter((m) => ids.has(m.personId)),
      tool,
    ),
  );
}

export interface TravelPath {
  personId: ID;
  from: { x: number; y: number };
  to: { x: number; y: number };
}

/** People who are on both pages and moved at least `minDistance` units. */
export function travelPaths(previous: Page, current: Page, minDistance = 1): TravelPath[] {
  const before = new Map(previous.markers.map((m) => [m.personId, m]));
  const paths: TravelPath[] = [];
  for (const m of current.markers) {
    const p = before.get(m.personId);
    if (p && Math.hypot(m.x - p.x, m.y - p.y) >= minDistance) {
      paths.push({ personId: m.personId, from: { x: p.x, y: p.y }, to: { x: m.x, y: m.y } });
    }
  }
  return paths;
}

/**
 * Dashed arrows in each person's colour from their previous position to the current one,
 * trimmed so they start and end at the edge of the markers. Short moves are skipped.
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

/** People whose travel already has an arrow on the page (their live path is not drawn). */
export function linkedTravelers(page: Page): Set<ID> {
  const result = new Set<ID>();
  for (const a of page.annotations) if (a.type === 'arrow' && a.travelOf) result.add(a.travelOf);
  return result;
}

/**
 * Arrow in the person's colour along one travel path, trimmed so it does not cover the
 * markers. `curved` bends it so its middle handle can be dragged straight away.
 */
export function travelArrow(
  { personId, from, to }: TravelPath,
  people: readonly Person[],
  markerSize: number,
  genId: () => ID = newId,
  curved = false,
): ArrowAnnotation {
  const color = people.find((p) => p.id === personId)?.color ?? '#FFFFFF';
  const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  // Short moves keep a visible arrow between the two markers.
  const base = markerSize / 2 + 6;
  const gap = len > base * 2 + 20 ? base : len / 4;
  const ux = (to.x - from.x) / len;
  const uy = (to.y - from.y) / len;
  const arrow: ArrowAnnotation = {
    id: genId(),
    type: 'arrow',
    points: [from.x + ux * gap, from.y + uy * gap, to.x - ux * gap, to.y - uy * gap].map(round),
    color,
    strokeWidth: 3,
    dashed: true,
    curved: false,
    travelOf: personId,
  };
  return curved ? setArrowCurved(arrow, true) : arrow;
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
