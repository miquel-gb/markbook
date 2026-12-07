import { describe, expect, it } from 'vitest';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Marker } from '@shared/model/types';
import { applyFormation } from '@shared/ops/formation';
import { FORMATION_SHAPES, SHAPE_SPACING_FACTOR, shapeMoves } from '@shared/ops/shapes';
import { makeSong } from './fixtures';

const SIZE = 70;
const SPACING = SIZE * SHAPE_SPACING_FACTOR;
const row = (n: number, y = 500): Marker[] =>
  Array.from({ length: n }, (_, i) => ({ personId: `p${i}`, x: 400 + i * 100, y }));
const distance = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe('shape formations', () => {
  it('needs at least two people', () => {
    for (const shape of FORMATION_SHAPES) expect(shapeMoves(row(1), shape, SIZE)).toEqual([]);
  });

  it.each(FORMATION_SHAPES)('%s: keeps everyone on the stage and apart', (shape) => {
    for (const n of [2, 5, 15, 40]) {
      const moves = shapeMoves(row(n), shape, SIZE);
      expect(moves).toHaveLength(n);
      for (const m of moves) {
        expect(m.x).toBeGreaterThanOrEqual(SIZE / 2);
        expect(m.x).toBeLessThanOrEqual(STAGE_WIDTH - SIZE / 2);
        expect(m.y).toBeGreaterThanOrEqual(SIZE / 2);
        expect(m.y).toBeLessThanOrEqual(STAGE_HEIGHT - SIZE / 2);
      }
      if (n <= 15) {
        for (const [i, a] of moves.entries())
          for (const b of moves.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(SIZE);
      }
    }
  });

  it.each(FORMATION_SHAPES)('%s: applying it again changes nothing', (shape) => {
    const first = shapeMoves(row(9), shape, SIZE);
    const again = shapeMoves(
      first.map((m) => ({ ...m })),
      shape,
      SIZE,
    );
    // Same places, up to the rounding to hundredths.
    const byId = new Map(first.map((m) => [m.personId, m]));
    for (const m of again) expect(distance(m, byId.get(m.personId) ?? m)).toBeLessThan(0.05);
  });

  it('circle: same distance from the centre, starting at the back', () => {
    const moves = shapeMoves(row(8), 'circle', SIZE);
    const cx = moves.reduce((s, m) => s + m.x, 0) / 8;
    const cy = moves.reduce((s, m) => s + m.y, 0) / 8;
    const radii = moves.map((m) => Math.hypot(m.x - cx, m.y - cy));
    for (const r of radii) expect(r).toBeCloseTo(radii[0] ?? 0, 0);
    expect((radii[0] ?? 0) * 2 * Math.PI).toBeGreaterThanOrEqual(SPACING * 8 - 1);
  });

  it('keeps the left-to-right order in lines, and the V points at the audience', () => {
    for (const shape of ['arc', 'diagonal', 'vee'] as const) {
      const moves = shapeMoves(row(7), shape, SIZE);
      const xs = moves.map((m) => m.x);
      expect(xs).toEqual(xs.toSorted((a, b) => a - b));
    }
    const vee = shapeMoves(row(7), 'vee', SIZE);
    const front = Math.max(...vee.map((m) => m.y));
    expect(vee[3]?.y).toBe(front);
    const arc = shapeMoves(row(7), 'arc', SIZE);
    expect(arc[3]?.y).toBe(Math.min(...arc.map((m) => m.y)));
  });

  it('diagonal: follows the slope of the selection', () => {
    const rising = row(5).map((m, i) => ({ ...m, y: 800 - i * 50 }));
    const moves = shapeMoves(rising, 'diagonal', SIZE);
    expect(moves[4]?.y).toBeLessThan(moves[0]?.y ?? 0);
    const falling = shapeMoves(row(5), 'diagonal', SIZE);
    expect(falling[4]?.y).toBeGreaterThan(falling[0]?.y ?? 0);
  });

  it('block: rows wider than deep, the front row keeps the front people', () => {
    const markers = [...row(5, 300), ...row(5, 700).map((m) => ({ ...m, personId: `f${m.personId}` }))];
    const moves = shapeMoves(markers, 'block', SIZE);
    const ys = [...new Set(moves.map((m) => m.y))].sort((a, b) => a - b);
    expect(ys).toHaveLength(2);
    expect(moves.filter((m) => m.personId.startsWith('f')).every((m) => m.y === ys[1])).toBe(true);
  });

  it('tresbolillo: nobody stands right behind someone in the next row', () => {
    for (const count of [5, 9, 14, 15, 20]) {
      const moves = shapeMoves(row(count), 'stagger', SIZE);
      const rows = [...new Set(moves.map((m) => m.y))].sort((a, b) => a - b);
      expect(rows.length).toBeGreaterThan(1);
      for (const [i, y] of rows.slice(1).entries()) {
        const back = moves.filter((m) => m.y === rows[i]);
        const front = moves.filter((m) => m.y === y);
        // Consecutive rows hold a different number of places, so their grids are shifted.
        for (const a of back)
          for (const b of front) expect(Math.abs(a.x - b.x)).toBeGreaterThan(SPACING * 0.5);
      }
    }
  });

  it('is applied to the selected people of a page through applyFormation', () => {
    const song = applyFormation(makeSong(), 'pg2', ['a', 'b'], 'circle');
    expect(song.pages[1]?.markers).not.toEqual(makeSong().pages[1]?.markers);
    expect(song.pages[0]).toEqual(makeSong().pages[0]);
  });
});
