import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT_OPTIONS,
  ellipsize,
  layoutPdfPage,
  type MeasureText,
  pagesToExport,
  wrapText,
} from '@shared/export/layout';
import type { Marker } from '@shared/model/types';
import {
  alignmentGuides,
  applyFormation,
  formationMoves,
  travelArrows,
  travelPaths,
} from '@shared/ops/formation';
import {
  importPeople,
  type LibraryPerson,
  libraryPeopleNotInSong,
  parsePeopleCsv,
  recordSongInLibrary,
  removeFromLibrary,
  saveToLibrary,
} from '@shared/ops/library';
import { printColor } from '@shared/utils/color';
import { counterIds, makeSong, people } from './fixtures';

const m = (personId: string, x: number, y: number): Marker => ({ personId, x, y });

describe('formation tools', () => {
  const markers = [m('a', 100, 100), m('b', 400, 300), m('c', 1000, 200)];

  it('aligns in a row or a column at the average', () => {
    expect(formationMoves(markers, 'alignRow').map((p) => p.y)).toEqual([200, 200, 200]);
    expect(formationMoves(markers, 'alignColumn').map((p) => [p.x, p.y])).toEqual([
      [500, 100],
      [500, 300],
      [500, 200],
    ]);
  });

  it('distributes evenly along the widest axis, keeping the ends', () => {
    const moves = formationMoves(markers, 'distribute');
    expect(moves.map((p) => [p.personId, p.x, p.y])).toEqual([
      ['a', 100, 100],
      ['b', 550, 300],
      ['c', 1000, 200],
    ]);
    const vertical = formationMoves([m('a', 0, 0), m('b', 10, 900), m('c', 5, 100)], 'distribute');
    expect(vertical.map((p) => p.y)).toEqual([0, 450, 900]);
  });

  it('mirrors around the centre of the selection, even for one person', () => {
    expect(formationMoves(markers, 'mirror').map((p) => p.x)).toEqual([1000, 700, 100]);
    expect(formationMoves([m('a', 10, 10)], 'mirror')).toEqual([{ personId: 'a', x: 10, y: 10 }]);
    expect(formationMoves([m('a', 10, 10)], 'alignRow')).toEqual([]);
  });

  it('only moves the selected people of the page', () => {
    const song = applyFormation(makeSong(), 'pg2', ['a', 'b'], 'alignColumn');
    expect(song.pages[1]?.markers).toEqual([m('a', 550, 500), m('b', 550, 500)]);
    expect(song.pages[0]).toEqual(makeSong().pages[0]);
    expect(applyFormation(makeSong(), 'missing', ['a'], 'mirror').pages).toEqual(makeSong().pages);
  });
});

describe('travel paths', () => {
  const song = makeSong();
  const [pg1, pg2] = song.pages;

  it('lists people on both pages who moved', () => {
    if (!pg1 || !pg2) throw new Error('fixture');
    expect(travelPaths(pg1, pg2)).toEqual([
      { personId: 'a', from: { x: 100, y: 100 }, to: { x: 500, y: 500 } },
    ]);
    expect(travelPaths(pg1, pg1)).toEqual([]);
  });

  it('builds dashed arrows in the person colour, trimmed at the markers', () => {
    if (!pg1 || !pg2) throw new Error('fixture');
    const [arrow] = travelArrows(pg1, pg2, people, 60, counterIds('ar'));
    expect(arrow).toMatchObject({ id: 'ar1', type: 'arrow', color: '#F44336', dashed: true });
    const [x1 = 0, y1 = 0] = arrow?.points ?? [];
    expect(Math.hypot(x1 - 100, y1 - 100)).toBeCloseTo(36, 1);
  });
});

describe('alignment guides', () => {
  it('snaps to the closest x and y within the tolerance', () => {
    const others = [
      { x: 100, y: 500 },
      { x: 104, y: 900 },
    ];
    expect(alignmentGuides({ x: 103, y: 503 }, others, 6)).toEqual({ x: 104, y: 500 });
    expect(alignmentGuides({ x: 300, y: 300 }, others, 6)).toEqual({ x: null, y: null });
  });
});

describe('people library', () => {
  const ana = people[0];
  const bea = people[1];
  if (!ana || !bea) throw new Error('fixture');

  it('saves people, updating by id or name and remembering recent songs', () => {
    let library = saveToLibrary([], [bea, ana], 'Uno');
    expect(library.map((p) => p.name)).toEqual(['Ana', 'Bea']);
    library = saveToLibrary(library, [{ ...ana, id: 'other', color: '#000000' }], 'Dos');
    expect(library).toHaveLength(2);
    expect(library[0]).toMatchObject({ id: 'a', color: '#000000', songs: ['Dos', 'Uno'] });
    expect(removeFromLibrary(library, 'a').map((p) => p.id)).toEqual(['b']);
  });

  it('records the song of library people and keeps the array when nothing changes', () => {
    const library: LibraryPerson[] = [{ ...ana, songs: [] }];
    const song = makeSong();
    const recorded = recordSongInLibrary(library, song);
    expect(recorded[0]?.songs).toEqual(['Test']);
    expect(recordSongInLibrary(recorded, song)).toBe(recorded);
  });

  it('lists library people not in the song (by id or name)', () => {
    const library: LibraryPerson[] = [
      { ...ana, id: 'x', songs: [] },
      { id: 'z', name: 'Zoe', initials: 'Z', color: '#123456', songs: [] },
    ];
    expect(libraryPeopleNotInSong(library, makeSong()).map((p) => p.name)).toEqual(['Zoe']);
  });

  it('imports people, skipping names already in the song', () => {
    const { song, added, skipped } = importPeople(
      makeSong(),
      [
        { name: 'ána', initials: 'A' },
        { id: 'a', name: 'Zoe', initials: '', color: 'nope' },
        { name: '  ', initials: '' },
      ],
      counterIds('new'),
    );
    expect(skipped).toBe(1);
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ id: 'new1', name: 'Zoe', initials: 'Z' });
    expect(added[0]?.color).toMatch(/^#[0-9A-F]{6}$/u);
    expect(song.people).toHaveLength(4);
  });

  it('reads CSV with header, separators, quotes, BOM and optional columns', () => {
    const csv = '\uFEFFNombre;Iniciales;Color\r\n"Ruiz; Sergio";SR;e53935\n\nLola\n';
    expect(parsePeopleCsv(csv)).toEqual([
      { name: 'Ruiz; Sergio', initials: 'SR', color: '#E53935' },
      { name: 'Lola', initials: '' },
    ]);
    expect(parsePeopleCsv('Ana,AB,#zzzzzz')).toEqual([{ name: 'Ana', initials: 'AB' }]);
    expect(parsePeopleCsv('')).toEqual([]);
  });
});

describe('PDF layout', () => {
  // Every character is half the font size wide.
  const measure: MeasureText = (text, size) => text.length * size * 0.5;
  const base = {
    measure,
    date: '6 dic 2026',
    labels: { page: 'Página 1', notesHeading: 'Notas', app: 'Coreo' },
  };

  it('picks the pages to export', () => {
    const opts = DEFAULT_EXPORT_OPTIONS;
    expect(pagesToExport(4, 2, opts)).toEqual([0, 1, 2, 3]);
    expect(pagesToExport(4, 2, { ...opts, range: 'current' })).toEqual([2]);
    expect(pagesToExport(4, 0, { ...opts, range: 'custom', from: 3, to: 9 })).toEqual([2, 3]);
    expect(pagesToExport(4, 0, { ...opts, range: 'custom', from: 3, to: 1 })).toEqual([2]);
    expect(pagesToExport(0, 0, opts)).toEqual([]);
  });

  it('wraps and shortens text', () => {
    expect(wrapText('uno dos tres\n\ncuatro', 40, 10, measure)).toEqual(['uno dos', 'tres', '', 'cuatro']);
    expect(wrapText('abcdefghij', 20, 10, measure)).toEqual(['abcd', 'efgh', 'ij']);
    expect(ellipsize('abcdefghij', 30, 10, false, measure)).toBe('abcde…');
  });

  it('places header, a 16:9 stage, side notes and the legend inside the margins', () => {
    const song = makeSong();
    const layout = layoutPdfPage({
      ...base,
      song,
      pageIndex: 0,
      exportIndex: 0,
      options: DEFAULT_EXPORT_OPTIONS,
    });
    expect(layout.width).toBeCloseTo((297 * 72) / 25.4, 3);
    expect(layout.stage.w / layout.stage.h).toBeCloseTo(16 / 9, 5);
    expect(layout.texts.map((t) => t.text)).toEqual(
      expect.arrayContaining(['Test', 'Página 1', 'NOTAS', 'n1']),
    );
    expect(layout.legend.map((l) => l.initials)).toEqual(['A', 'B', 'C']);
    const notes = layout.texts.find((t) => t.text === 'n1');
    expect(notes?.x).toBeGreaterThan(layout.stage.x + layout.stage.w);
    const bottom = layout.height - 28;
    for (const item of layout.legend) expect(item.y).toBeLessThanOrEqual(bottom);
    expect(layout.stage.y + layout.stage.h).toBeLessThan(layout.legend[0]?.y ?? 0);
  });

  it('follows the options: no header, notes below, legend on the first page only', () => {
    const song = makeSong();
    const options = {
      ...DEFAULT_EXPORT_OPTIONS,
      header: false,
      notes: 'below',
      legend: 'first',
      paper: 'a4',
    } as const;
    const first = layoutPdfPage({ ...base, song, pageIndex: 0, exportIndex: 0, options });
    const second = layoutPdfPage({ ...base, song, pageIndex: 0, exportIndex: 1, options });
    expect(first.stage.y).toBe(28);
    expect(first.texts.some((t) => t.text === 'Test')).toBe(false);
    expect(first.texts.find((t) => t.text === 'n1')?.y).toBeGreaterThan(first.stage.y + first.stage.h);
    expect(first.legend).toHaveLength(3);
    expect(second.legend).toHaveLength(0);
    const none = layoutPdfPage({
      ...base,
      song,
      pageIndex: 0,
      exportIndex: 0,
      options: { ...options, notes: 'none' },
    });
    expect(none.texts.some((t) => t.text === 'n1')).toBe(false);
    expect(none.stage.w).toBeGreaterThan(first.stage.w);
  });
});

describe('printColor', () => {
  it('darkens light colours for white paper and keeps dark ones', () => {
    expect(printColor('#2962FF')).toBe('#2962FF');
    expect(printColor('#FFD600')).not.toBe('#FFD600');
    expect(printColor('#FFFFFF')).toBe('#262626');
    expect(printColor('#FFFFFF80')).toBe('#26262680');
    expect(printColor('nope')).toBe('nope');
  });
});
