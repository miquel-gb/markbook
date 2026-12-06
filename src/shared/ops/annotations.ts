import type {
  Annotation,
  ArrowAnnotation,
  ID,
  LineAnnotation,
  ShapeAnnotation,
  ShapeKind,
  Song,
  TextAnnotation,
} from '../model/types';
import { newId } from '../utils/id';
import { updatePage } from './pages';
import type { Point } from './markers';

/** Look of new annotations; the editor remembers the last one used. */
export interface AnnotationStyle {
  color: string;
  strokeWidth: number;
  dashed: boolean;
  fontSize: number;
}

export const DEFAULT_ANNOTATION_STYLE: AnnotationStyle = {
  color: '#FFD54F',
  strokeWidth: 4,
  dashed: false,
  fontSize: 32,
};

/** Colours offered in the properties panel. */
export const ANNOTATION_PALETTE: readonly string[] = [
  '#FFD54F',
  '#FFFFFF',
  '#8AB4FF',
  '#FF5252',
  '#69F0AE',
  '#FF80AB',
  '#FFAB40',
  '#9AA0AA',
];

export const STROKE_WIDTHS: readonly number[] = [2, 4, 8];
export const FONT_SIZES: readonly number[] = [24, 32, 48, 72];
/** Shapes smaller than this (logical units) after drawing get a default size instead. */
export const MIN_SHAPE_SIZE = 12;
export const DEFAULT_SHAPE_SIZE = { w: 240, h: 160 };

const round = (n: number): number => Math.round(n * 100) / 100;

export function createTextAnnotation(at: Point, text: string, style: AnnotationStyle): TextAnnotation {
  return {
    id: newId(),
    type: 'text',
    x: round(at.x),
    y: round(at.y),
    text,
    fontSize: style.fontSize,
    color: style.color,
    rotation: 0,
  };
}

export function createArrowAnnotation(from: Point, to: Point, style: AnnotationStyle): ArrowAnnotation {
  return {
    id: newId(),
    type: 'arrow',
    points: [from.x, from.y, to.x, to.y].map(round),
    color: style.color,
    strokeWidth: style.strokeWidth,
    dashed: style.dashed,
    curved: false,
  };
}

export function createLineAnnotation(from: Point, to: Point, style: AnnotationStyle): LineAnnotation {
  return {
    id: newId(),
    type: 'line',
    points: [from.x, from.y, to.x, to.y].map(round),
    color: style.color,
    strokeWidth: style.strokeWidth,
    dashed: style.dashed,
  };
}

/** A shape from two opposite corners (any order). Tiny drags get a default size. */
export function createShapeAnnotation(
  kind: ShapeKind,
  a: Point,
  b: Point,
  style: AnnotationStyle,
): ShapeAnnotation {
  let x = Math.min(a.x, b.x);
  let y = Math.min(a.y, b.y);
  let w = Math.abs(b.x - a.x);
  let h = Math.abs(b.y - a.y);
  if (w < MIN_SHAPE_SIZE && h < MIN_SHAPE_SIZE) {
    ({ w, h } = DEFAULT_SHAPE_SIZE);
    x = a.x - w / 2;
    y = a.y - h / 2;
  }
  return {
    id: newId(),
    type: kind,
    x: round(x),
    y: round(y),
    w: round(Math.max(w, 1)),
    h: round(Math.max(h, 1)),
    stroke: style.color,
    rotation: 0,
    strokeWidth: style.strokeWidth,
    dashed: style.dashed,
  };
}

/** Colour of any annotation (shapes call it `stroke`). */
export function annotationColor(a: Annotation): string {
  return 'stroke' in a ? a.stroke : a.color;
}

/** Middle point used to bend a straight arrow into a curve. */
export function curveMidpoint(points: readonly number[]): Point {
  const [x0 = 0, y0 = 0] = points;
  const x1 = points[points.length - 2] ?? x0;
  const y1 = points[points.length - 1] ?? y0;
  const len = Math.hypot(x1 - x0, y1 - y0) || 1;
  // Bow to the left of the direction of travel by a fifth of the length.
  const bow = len / 5;
  return { x: (x0 + x1) / 2 + ((y1 - y0) / len) * bow, y: (y0 + y1) / 2 - ((x1 - x0) / len) * bow };
}

/** Makes an arrow straight or curved, adding/removing the middle point. */
export function setArrowCurved(a: ArrowAnnotation, curved: boolean): ArrowAnnotation {
  if (a.curved === curved) return a;
  const [x0 = 0, y0 = 0] = a.points;
  const x1 = a.points[a.points.length - 2] ?? x0;
  const y1 = a.points[a.points.length - 1] ?? y0;
  if (!curved) return { ...a, curved, points: [x0, y0, x1, y1] };
  const m = curveMidpoint(a.points);
  return { ...a, curved, points: [x0, y0, round(m.x), round(m.y), x1, y1] };
}

/** Style fields that can be changed on a selection of mixed annotations. */
export interface AnnotationStylePatch {
  color?: string;
  strokeWidth?: number;
  dashed?: boolean;
  fontSize?: number;
  curved?: boolean;
  /** Fill of shapes: a colour, or null to remove it. */
  fill?: string | null;
  shapeKind?: ShapeKind;
}

/** Applies the fields of a style patch that make sense for this annotation type. */
export function applyStylePatch(a: Annotation, patch: AnnotationStylePatch): Annotation {
  switch (a.type) {
    case 'text':
      return {
        ...a,
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.fontSize !== undefined ? { fontSize: patch.fontSize } : {}),
      };
    case 'arrow': {
      const next: ArrowAnnotation = {
        ...a,
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.strokeWidth !== undefined ? { strokeWidth: patch.strokeWidth } : {}),
        ...(patch.dashed !== undefined ? { dashed: patch.dashed } : {}),
      };
      return patch.curved !== undefined ? setArrowCurved(next, patch.curved) : next;
    }
    case 'line':
      return {
        ...a,
        ...(patch.color !== undefined ? { color: patch.color } : {}),
        ...(patch.strokeWidth !== undefined ? { strokeWidth: patch.strokeWidth } : {}),
        ...(patch.dashed !== undefined ? { dashed: patch.dashed } : {}),
      };
    case 'rect':
    case 'ellipse': {
      const next: ShapeAnnotation = {
        ...a,
        ...(patch.color !== undefined ? { stroke: patch.color } : {}),
        ...(patch.strokeWidth !== undefined ? { strokeWidth: patch.strokeWidth } : {}),
        ...(patch.dashed !== undefined ? { dashed: patch.dashed } : {}),
        ...(patch.shapeKind !== undefined ? { type: patch.shapeKind } : {}),
      };
      if (patch.fill === null) delete next.fill;
      else if (patch.fill !== undefined) next.fill = patch.fill;
      return next;
    }
  }
}

/** Moves an annotation by a delta. */
export function translateAnnotation(a: Annotation, dx: number, dy: number): Annotation {
  if (a.type === 'arrow' || a.type === 'line') {
    return { ...a, points: a.points.map((v, i) => round(v + (i % 2 === 0 ? dx : dy))) };
  }
  return { ...a, x: round(a.x + dx), y: round(a.y + dy) };
}

// ── Song operations ─────────────────────────────────────────────────────────────────────────

export function addAnnotations(song: Song, pageId: ID, annotations: readonly Annotation[]): Song {
  if (annotations.length === 0) return song;
  return updatePage(song, pageId, (page) => ({
    ...page,
    annotations: [...page.annotations, ...annotations],
  }));
}

function mapAnnotations(song: Song, pageId: ID, ids: readonly ID[], fn: (a: Annotation) => Annotation): Song {
  const wanted = new Set(ids);
  return updatePage(song, pageId, (page) => {
    let changed = false;
    const annotations = page.annotations.map((a) => {
      if (!wanted.has(a.id)) return a;
      const next = fn(a);
      if (next !== a) changed = true;
      return next;
    });
    return changed ? { ...page, annotations } : page;
  });
}

/** Replaces one annotation (e.g. after editing its text or geometry). Type and id are kept. */
export function replaceAnnotation(song: Song, pageId: ID, annotation: Annotation): Song {
  return mapAnnotations(song, pageId, [annotation.id], () => annotation);
}

export function styleAnnotations(
  song: Song,
  pageId: ID,
  ids: readonly ID[],
  patch: AnnotationStylePatch,
): Song {
  return mapAnnotations(song, pageId, ids, (a) => applyStylePatch(a, patch));
}

export function translateAnnotations(
  song: Song,
  pageId: ID,
  ids: readonly ID[],
  dx: number,
  dy: number,
): Song {
  if (dx === 0 && dy === 0) return song;
  return mapAnnotations(song, pageId, ids, (a) => translateAnnotation(a, dx, dy));
}

export function removeAnnotations(song: Song, pageId: ID, ids: readonly ID[]): Song {
  const wanted = new Set(ids);
  return updatePage(song, pageId, (page) => {
    const annotations = page.annotations.filter((a) => !wanted.has(a.id));
    return annotations.length === page.annotations.length ? page : { ...page, annotations };
  });
}

export type StackOrder = 'front' | 'back';

/** Brings annotations to the front (drawn last) or sends them to the back, keeping their order. */
export function reorderAnnotations(song: Song, pageId: ID, ids: readonly ID[], order: StackOrder): Song {
  const wanted = new Set(ids);
  return updatePage(song, pageId, (page) => {
    const moving = page.annotations.filter((a) => wanted.has(a.id));
    if (moving.length === 0) return page;
    const rest = page.annotations.filter((a) => !wanted.has(a.id));
    const annotations = order === 'front' ? [...rest, ...moving] : [...moving, ...rest];
    const same = annotations.every((a, i) => a === page.annotations[i]);
    return same ? page : { ...page, annotations };
  });
}

/** Copies of annotations with new ids (paste), optionally shifted. */
export function cloneAnnotations(annotations: readonly Annotation[], dx = 0, dy = 0): Annotation[] {
  return annotations.map((a) => ({ ...translateAnnotation(a, dx, dy), id: newId() }));
}

/** The same annotation with every colour passed through `fn` (e.g. for printing on white). */
export function mapAnnotationColors(a: Annotation, fn: (color: string) => string): Annotation {
  if ('stroke' in a) return { ...a, stroke: fn(a.stroke), ...(a.fill ? { fill: fn(a.fill) } : {}) };
  return { ...a, color: fn(a.color) };
}
