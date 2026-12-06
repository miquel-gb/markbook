import { describe, expect, it } from 'vitest';
import {
  addPageAfter,
  deletePages,
  duplicatePages,
  movePages,
  renamePage,
  setPageNotes,
} from '@shared/ops/pages';
import { counterIds, makeSong } from './fixtures';

const order = (s: { pages: { id: string }[] }): string[] => s.pages.map((p) => p.id);

describe('addPageAfter', () => {
  it('duplicates only marker positions of the source page, right after it', () => {
    const song = makeSong();
    const { song: next, page } = addPageAfter(song, 'pg1', 'duplicatePositions', counterIds('n'));
    expect(order(next)).toEqual(['pg1', 'n1', 'pg2', 'pg3']);
    expect(page.markers).toEqual(song.pages[0]?.markers);
    expect(page.markers).not.toBe(song.pages[0]?.markers);
    expect(page.annotations).toEqual([]);
    expect(page.notes).toBe('');
    expect(page.title).toBeUndefined();
  });

  it('can start from the default cast in a row', () => {
    const { page } = addPageAfter(makeSong(), 'pg2', 'defaultCastRow', counterIds('n'));
    expect(page.markers.map((m) => m.personId)).toEqual(['a', 'c']);
  });

  it('appends at the end when the source is unknown', () => {
    const { song } = addPageAfter(makeSong(), 'nope', 'duplicatePositions', counterIds('n'));
    expect(order(song)).toEqual(['pg1', 'pg2', 'pg3', 'n1']);
  });
});

describe('duplicatePages', () => {
  it('copies everything with fresh ids, each copy after its original', () => {
    const song = makeSong();
    const { song: next, newIds } = duplicatePages(song, ['pg1', 'pg3'], counterIds('d'));
    expect(order(next)).toEqual(['pg1', 'd1', 'pg2', 'pg3', 'd3']);
    expect(newIds).toEqual(['d1', 'd3']);
    const copy = next.pages[1];
    expect(copy?.title).toBe('Uno');
    expect(copy?.notes).toBe('n1');
    expect(copy?.markers).toEqual(song.pages[0]?.markers);
    expect(copy?.annotations[0]?.id).toBe('d2');
  });
});

describe('deletePages', () => {
  it('deletes the given pages', () => {
    expect(order(deletePages(makeSong(), ['pg2']))).toEqual(['pg1', 'pg3']);
  });
  it('refuses to delete every page', () => {
    const song = makeSong();
    expect(deletePages(song, ['pg1', 'pg2', 'pg3'])).toBe(song);
  });
});

describe('movePages', () => {
  it.each([
    [['pg3'], 0, ['pg3', 'pg1', 'pg2']],
    [['pg1'], 3, ['pg2', 'pg3', 'pg1']],
    [['pg1'], 2, ['pg2', 'pg1', 'pg3']],
    [['pg1', 'pg3'], 1, ['pg1', 'pg3', 'pg2']],
    [['pg3', 'pg1'], 0, ['pg1', 'pg3', 'pg2']],
  ])('moves %j before index %i', (ids, target, expected) => {
    expect(order(movePages(makeSong(), ids, target))).toEqual(expected);
  });

  it('returns the same song when nothing changes', () => {
    const song = makeSong();
    expect(movePages(song, ['pg1'], 0)).toBe(song);
    expect(movePages(song, ['pg1'], 1)).toBe(song);
  });
});

describe('renamePage / setPageNotes', () => {
  it('trims titles and clears empty ones', () => {
    const song = makeSong();
    expect(renamePage(song, 'pg2', '  Puente ').pages[1]?.title).toBe('Puente');
    expect('title' in (renamePage(song, 'pg1', '   ').pages[0] ?? {})).toBe(false);
  });
  it('returns the same song when nothing changes', () => {
    const song = makeSong();
    expect(renamePage(song, 'pg1', 'Uno')).toBe(song);
    expect(setPageNotes(song, 'pg1', 'n1')).toBe(song);
    expect(setPageNotes(song, 'pg1', 'x').pages[0]?.notes).toBe('x');
  });
});
