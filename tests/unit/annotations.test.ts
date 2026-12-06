import { describe, expect, it } from 'vitest';
import type { Annotation, ArrowAnnotation, ShapeAnnotation } from '@shared/model/types';
import {
  addAnnotations,
  applyStylePatch,
  cloneAnnotations,
  createArrowAnnotation,
  createShapeAnnotation,
  createTextAnnotation,
  DEFAULT_ANNOTATION_STYLE,
  DEFAULT_SHAPE_SIZE,
  removeAnnotations,
  reorderAnnotations,
  setArrowCurved,
  styleAnnotations,
  translateAnnotations,
} from '@shared/ops/annotations';
import { buildNewPage } from '@shared/ops/pages';
import { songSchema } from '@shared/schema/song';
import { makeSong } from './fixtures';

const style = DEFAULT_ANNOTATION_STYLE;
const page = (song: ReturnType<typeof makeSong>, id = 'pg1') => song.pages.find((p) => p.id === id)!;

describe('creating annotations', () => {
  it('builds shapes from two corners in any order', () => {
    const shape = createShapeAnnotation('rect', { x: 300, y: 200 }, { x: 100, y: 50 }, style);
    expect(shape).toMatchObject({ type: 'rect', x: 100, y: 50, w: 200, h: 150, stroke: style.color });
  });

  it('gives a default size to shapes drawn with a simple click', () => {
    const shape = createShapeAnnotation('ellipse', { x: 500, y: 500 }, { x: 503, y: 501 }, style);
    expect(shape).toMatchObject({ type: 'ellipse', w: DEFAULT_SHAPE_SIZE.w, h: DEFAULT_SHAPE_SIZE.h });
    expect(shape.x + shape.w / 2).toBe(500);
  });

  it('creates valid annotations for the file schema', () => {
    const song = addAnnotations(makeSong(), 'pg2', [
      createTextAnnotation({ x: 1, y: 2 }, 'Giro', style),
      createArrowAnnotation({ x: 0, y: 0 }, { x: 100, y: 0 }, style),
      createShapeAnnotation('rect', { x: 0, y: 0 }, { x: 50, y: 50 }, style),
    ]);
    expect(page(song, 'pg2').annotations).toHaveLength(3);
    expect(songSchema.safeParse(song).success).toBe(true);
  });
});

describe('editing annotations', () => {
  it('curves an arrow through a middle point and straightens it back', () => {
    const arrow = createArrowAnnotation({ x: 0, y: 0 }, { x: 100, y: 0 }, style);
    const curved = setArrowCurved(arrow, true);
    expect(curved.points).toHaveLength(6);
    expect(curved.points[2]).toBe(50);
    expect(curved.points[3]).not.toBe(0);
    expect(setArrowCurved(curved, false).points).toEqual([0, 0, 100, 0]);
  });

  it('applies only the style fields that make sense for each type', () => {
    const text = createTextAnnotation({ x: 0, y: 0 }, 'A', style);
    const patched = applyStylePatch(text, { color: '#FFFFFF', strokeWidth: 8, fontSize: 48 });
    expect(patched).toMatchObject({ color: '#FFFFFF', fontSize: 48 });
    expect(patched).not.toHaveProperty('strokeWidth');

    const shape = createShapeAnnotation('rect', { x: 0, y: 0 }, { x: 50, y: 50 }, style);
    const filled = applyStylePatch(shape, { color: '#FF5252', fill: '#FF525240', shapeKind: 'ellipse' });
    expect(filled).toMatchObject({ type: 'ellipse', stroke: '#FF5252', fill: '#FF525240' });
    expect(applyStylePatch(filled, { fill: null })).not.toHaveProperty('fill');

    const arrow = applyStylePatch(createArrowAnnotation({ x: 0, y: 0 }, { x: 9, y: 9 }, style), {
      curved: true,
    });
    expect((arrow as ArrowAnnotation).curved).toBe(true);
  });

  it('moves lines by their points and shapes by their corner', () => {
    const song = translateAnnotations(makeSong(), 'pg1', ['an1'], 5, -5);
    expect((page(song).annotations[0] as Annotation & { points: number[] }).points).toEqual([5, -5, 15, 5]);

    const shape = createShapeAnnotation('rect', { x: 10, y: 10 }, { x: 60, y: 60 }, style);
    const moved = translateAnnotations(addAnnotations(makeSong(), 'pg3', [shape]), 'pg3', [shape.id], 10, 20);
    expect(page(moved, 'pg3').annotations[0]).toMatchObject({ x: 20, y: 30 });
  });

  it('returns the same song when nothing changes', () => {
    const song = makeSong();
    expect(translateAnnotations(song, 'pg1', ['an1'], 0, 0)).toBe(song);
    expect(styleAnnotations(song, 'pg1', ['missing'], { color: '#000' })).toBe(song);
    expect(removeAnnotations(song, 'pg1', ['missing'])).toBe(song);
  });

  it('brings annotations to the front or sends them to the back', () => {
    const extra = ['x', 'y'].map((id): ShapeAnnotation => ({
      ...createShapeAnnotation('rect', { x: 0, y: 0 }, { x: 20, y: 20 }, style),
      id,
    }));
    const song = addAnnotations(makeSong(), 'pg1', extra);
    const ids = (s: typeof song) => page(s).annotations.map((a) => a.id);
    expect(ids(reorderAnnotations(song, 'pg1', ['an1'], 'front'))).toEqual(['x', 'y', 'an1']);
    expect(ids(reorderAnnotations(song, 'pg1', ['y'], 'back'))).toEqual(['y', 'an1', 'x']);
    expect(reorderAnnotations(song, 'pg1', ['y'], 'front')).toBe(song);
  });

  it('clones annotations with new ids and an offset', () => {
    const [copy] = cloneAnnotations(page(makeSong()).annotations, 24, 24);
    expect(copy?.id).not.toBe('an1');
    expect(copy).toMatchObject({ type: 'line', points: [24, 24, 34, 34] });
  });
});

describe('new pages', () => {
  it('keep the page background but start without annotations', () => {
    const song = makeSong();
    const source = { ...page(song), backgroundOverride: { kind: 'color' as const, color: '#112233' } };
    const next = buildNewPage(song, source, 'duplicatePositions');
    expect(next.backgroundOverride).toEqual({ kind: 'color', color: '#112233' });
    expect(next.annotations).toEqual([]);
  });
});

describe('file schema', () => {
  it('rejects lines with fewer than two points', () => {
    const song = makeSong();
    const bad = {
      ...song,
      pages: [{ ...page(song), annotations: [{ ...page(song).annotations[0], points: [1, 2] }] }],
    };
    expect(songSchema.safeParse(bad).success).toBe(false);
  });
});
