/**
 * Shape formations: places the selected people on a circle, an arc, a diagonal, a V, a block or
 * staggered rows ("tresbolillo").
 * The shape is centred where the selection is and sized from the number of people, so applying
 * shapes one after another never makes them grow. People keep their order (left to right, or around the circle),
 * so nobody crosses the stage to reach a spot. On the stage, y grows towards the audience.
 */
import { STAGE_HEIGHT, STAGE_WIDTH } from '../model/constants';
import type { Marker } from '../model/types';
import type { MarkerMove, Point } from './markers';

export const FORMATION_SHAPES = ['circle', 'arc', 'diagonal', 'vee', 'block', 'stagger'] as const;
export type FormationShape = (typeof FORMATION_SHAPES)[number];

/** Centre-to-centre distance between neighbours, as a multiple of the marker size. */
export const SHAPE_SPACING_FACTOR = 2.2;

/** Angle of the diagonal: the diagonal of the 16:9 stage. */
const DIAGONAL_ANGLE = Math.atan2(STAGE_HEIGHT, STAGE_WIDTH);

interface Box {
  minX: number;
  minY: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

function boxOf(points: readonly Point[]): Box {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = Math.max(...xs) - minX;
  const h = Math.max(...ys) - minY;
  return { minX, minY, w, h, cx: minX + w / 2, cy: minY + h / 2 };
}

function centroid(points: readonly Point[]): Point {
  const n = points.length || 1;
  return {
    x: points.reduce((sum, p) => sum + p.x, 0) / n,
    y: points.reduce((sum, p) => sum + p.y, 0) / n,
  };
}

const round = (n: number): number => Math.round(n * 100) / 100;
const byX = (a: Point, b: Point): number => a.x - b.x || a.y - b.y;

/**
 * New positions for `markers` in `shape`. `markerSize` sets the minimum spacing and the margin
 * kept from the stage edges. Fewer than two people: no moves.
 */
export function shapeMoves(
  markers: readonly Marker[],
  shape: FormationShape,
  markerSize: number,
): MarkerMove[] {
  const n = markers.length;
  if (n < 2) return [];
  const spacing = markerSize * SHAPE_SPACING_FACTOR;
  const box = boxOf(markers);
  const pairs =
    shape === 'circle'
      ? circle(markers, box, spacing)
      : shape === 'block' || shape === 'stagger'
        ? block(markers, box, spacing, shape === 'stagger')
        : inOrder(markers, slotsInLine(shape, n, box, spacing, markers));
  // Same centre of mass as the selection, so applying the shape again leaves it in place.
  const from = centroid(markers);
  const to = centroid(pairs.map((p) => p.to));
  const fitted = fitInStage(
    pairs.map((p) => ({ x: p.to.x + from.x - to.x, y: p.to.y + from.y - to.y })),
    markerSize / 2 + 10,
  );
  return pairs.map((p, i) => {
    const to = fitted[i] ?? p.to;
    return { personId: p.personId, x: round(to.x), y: round(to.y) };
  });
}

interface Assignment {
  personId: string;
  to: Point;
}

/** Matches people and slots, both ordered left to right. */
function inOrder(markers: readonly Marker[], slots: Point[]): Assignment[] {
  const people = [...markers].sort(byX);
  const sorted = [...slots].sort(byX);
  return people.map((m, i) => ({ personId: m.personId, to: sorted[i] ?? m }));
}

/** Slots of the shapes that run from left to right: arc, diagonal and V. */
function slotsInLine(
  shape: Exclude<FormationShape, 'circle' | 'block'>,
  n: number,
  box: Box,
  spacing: number,
  markers: readonly Marker[],
): Point[] {
  const t = (k: number): number => k / (n - 1);
  if (shape === 'diagonal') {
    const length = spacing * (n - 1);
    // Follow the way the selection already slopes; front-right by default.
    const sign = covariance(markers) < 0 ? -1 : 1;
    const dx = Math.cos(DIAGONAL_ANGLE) * length;
    const dy = Math.sin(DIAGONAL_ANGLE) * length * sign;
    return Array.from({ length: n }, (_, k) => ({
      x: box.cx - dx / 2 + dx * t(k),
      y: box.cy - dy / 2 + dy * t(k),
    }));
  }
  if (shape === 'arc') {
    // An arch: the middle at the back, the ends towards the audience.
    const width = spacing * (n - 1);
    const depth = width * 0.3;
    return Array.from({ length: n }, (_, k) => ({
      x: box.cx - width / 2 + width * t(k),
      y: box.cy - depth / 2 + depth * (2 * t(k) - 1) ** 2,
    }));
  }
  // V: the point towards the audience, the arms going back.
  const width = spacing * (n - 1) * 0.75;
  const depth = width * 0.5;
  return Array.from({ length: n }, (_, k) => ({
    x: box.cx - width / 2 + width * t(k),
    y: box.cy + depth / 2 - depth * Math.abs(2 * t(k) - 1),
  }));
}

function covariance(points: readonly Point[]): number {
  const box = boxOf(points);
  return points.reduce((sum, p) => sum + (p.x - box.cx) * (p.y - box.cy), 0);
}

/**
 * Circle around the centre of the selection, starting at the back. People keep their order
 * around the centre; the rotation that moves them least is chosen.
 */
function circle(markers: readonly Marker[], box: Box, spacing: number): Assignment[] {
  const n = markers.length;
  const radius = Math.max((spacing * n) / (2 * Math.PI), spacing / 2);
  const slots = Array.from({ length: n }, (_, k) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * k) / n;
    return { x: box.cx + Math.cos(angle) * radius, y: box.cy + Math.sin(angle) * radius };
  });
  const angleOf = (p: Point): number => {
    const a = Math.atan2(p.y - box.cy, p.x - box.cx) + Math.PI / 2;
    return a < 0 ? a + 2 * Math.PI : a;
  };
  const people = [...markers].sort((a, b) => angleOf(a) - angleOf(b) || byX(a, b));
  let best = 0;
  let bestCost = Infinity;
  for (let shift = 0; shift < n; shift++) {
    let cost = 0;
    for (const [i, m] of people.entries()) {
      const s = slots[(i + shift) % n];
      if (s) cost += (s.x - m.x) ** 2 + (s.y - m.y) ** 2;
    }
    if (cost < bestCost) {
      bestCost = cost;
      best = shift;
    }
  }
  return people.map((m, i) => ({ personId: m.personId, to: slots[(i + best) % n] ?? m }));
}

/**
 * Rows facing the audience, wider than deep. People keep their front-to-back order between rows
 * and their left-to-right order within a row; the front row takes whoever is left over.
 *
 * Staggered ("tresbolillo"): rows alternate between `cols` and `cols - 1` places, each shifted
 * half a gap, so nobody stands right behind someone else. A shorter last row stays on its
 * row's half-gap grid, so the staggering holds; it is centred as closely as that grid allows.
 */
function block(markers: readonly Marker[], box: Box, spacing: number, staggered: boolean): Assignment[] {
  const n = markers.length;
  const cols = Math.min(n, Math.ceil(Math.sqrt(n * 1.8)));
  const capacity = (r: number): number => (staggered && r % 2 === 1 ? cols - 1 : cols);
  const sizes: number[] = [];
  for (let left = n, r = 0; left > 0; r++) {
    const size = Math.min(left, capacity(r));
    sizes.push(size);
    left -= size;
  }
  const gapX = spacing * 1.2;
  // Staggered rows can be closer: the nearest neighbour in the next row is half a gap aside.
  const gapY = staggered ? spacing * 0.8 : spacing;
  const byRow = [...markers].sort((a, b) => a.y - b.y || a.x - b.x);
  const result: Assignment[] = [];
  let start = 0;
  for (const [r, size] of sizes.entries()) {
    const row = byRow.slice(start, start + size).sort(byX);
    start += size;
    const y = box.cy - ((sizes.length - 1) * gapY) / 2 + r * gapY;
    // Places of a full row of this kind, centred; a shorter row takes the middle ones.
    const places = staggered ? capacity(r) : size;
    const first = Math.floor((places - size) / 2);
    const left = box.cx - ((places - 1) * gapX) / 2;
    for (const [c, m] of row.entries())
      result.push({ personId: m.personId, to: { x: left + (first + c) * gapX, y } });
  }
  return result;
}

/** Scales the points down (around their centre) and moves them so all stay `margin` inside the stage. */
function fitInStage(points: readonly Point[], margin: number): Point[] {
  const box = boxOf(points);
  const maxW = STAGE_WIDTH - 2 * margin;
  const maxH = STAGE_HEIGHT - 2 * margin;
  const scale = Math.min(1, box.w > 0 ? maxW / box.w : 1, box.h > 0 ? maxH / box.h : 1);
  const scaled = points.map((p) => ({
    x: box.cx + (p.x - box.cx) * scale,
    y: box.cy + (p.y - box.cy) * scale,
  }));
  const b = boxOf(scaled);
  const dx = Math.max(margin - b.minX, Math.min(0, STAGE_WIDTH - margin - (b.minX + b.w)));
  const dy = Math.max(margin - b.minY, Math.min(0, STAGE_HEIGHT - margin - (b.minY + b.h)));
  return scaled.map((p) => ({ x: p.x + dx, y: p.y + dy }));
}
