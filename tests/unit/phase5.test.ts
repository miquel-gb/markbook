import { describe, expect, it } from 'vitest';
import {
  DEFAULT_EXPORT_OPTIONS,
  ellipsize,
  LAYOUT,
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
  linkedTravelers,
  pageWithTravelArrows,
  setTravelBend,
  travelArrow,
  travelArrows,
  travelBendThrough,
  travelControlPoint,
  travelPathPoints,
  travelPaths,
} from '@shared/ops/formation';
import { addPageAfter } from '@shared/ops/pages';
import { songSchema } from '@shared/schema/song';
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

  it('curves a travel path through a dragged middle point', () => {
    const from = { x: 0, y: 0 };
    const to = { x: 100, y: 0 };
    // Straight: the middle of the path; tiny drags keep it straight.
    expect(travelControlPoint(from, to, undefined)).toEqual({ x: 50, y: 0 });
    expect(travelBendThrough(from, to, { x: 52, y: 3 })).toBeNull();
    const bend = travelBendThrough(from, to, { x: 60, y: -30 });
    expect(bend).toEqual({ along: 0.1, across: 0.3 });
    expect(travelControlPoint(from, to, bend ?? undefined)).toEqual({ x: 60, y: -30 });
    // The curve keeps its shape when the end moves.
    const m = travelControlPoint(from, { x: 200, y: 0 }, bend ?? undefined);
    expect(m).toEqual({ x: 120, y: -60 });
    expect(travelPathPoints({ personId: 'a', from, to })).toEqual([0, 0, 100, 0]);
    expect(travelPathPoints({ personId: 'a', from, to, ...(bend ? { bend } : {}) })).toEqual([
      0, 0, 60, -30, 100, 0,
    ]);
  });

  it('ends travel paths at the edge of the markers', () => {
    const from = { x: 0, y: 0 };
    const to = { x: 200, y: 0 };
    expect(travelPathPoints({ personId: 'a', from, to }, 34)).toEqual([34, 0, 166, 0]);
    // Curved: each end is pulled back towards the middle point, which stays where it is.
    const curved = travelPathPoints({ personId: 'a', from, to, bend: { along: 0, across: 0.5 } }, 34);
    expect(curved.slice(2, 4)).toEqual([100, -100]);
    expect(Math.hypot(curved[0] ?? 0, curved[1] ?? 0)).toBeCloseTo(34, 5);
    expect(Math.hypot((curved[4] ?? 0) - 200, curved[5] ?? 0)).toBeCloseTo(34, 5);
    // A short move is trimmed less, so the arrow keeps its direction.
    const [x0 = 0, , x1 = 0] = travelPathPoints({ personId: 'a', from, to: { x: 40, y: 0 } }, 34);
    expect(x1).toBeGreaterThan(x0);
  });

  it('stores the curve on the marker, exports it in arrows and leaves it out of new pages', () => {
    const song = makeSong();
    const bent = setTravelBend(song, 'pg2', 'a', { along: 0, across: 0.25 });
    const pg1b = bent.pages[0];
    const pg2b = bent.pages[1];
    if (!pg1b || !pg2b) throw new Error('fixture');
    expect(songSchema.safeParse(bent).success).toBe(true);
    const [path] = travelPaths(pg1b, pg2b);
    expect(path?.bend).toEqual({ along: 0, across: 0.25 });
    const [arrow] = travelArrows(pg1b, pg2b, people, 60, counterIds('ar'));
    expect(arrow).toMatchObject({ curved: true, travelOf: 'a' });
    expect(arrow?.points).toHaveLength(6);
    // People who already have a travel arrow get no second one.
    const withArrow = { ...pg2b, annotations: [...pg2b.annotations, ...(arrow ? [arrow] : [])] };
    expect([...linkedTravelers(withArrow)]).toEqual(['a']);
    expect(travelArrows(pg1b, withArrow, people, 60)).toEqual([]);
    // A page added after it copies positions but not the curve.
    const next = addPageAfter(bent, 'pg2', 'duplicatePositions', counterIds('np')).page;
    expect(next.markers.some((mk) => 'travelBend' in mk)).toBe(false);
    // Straightening removes the field.
    const straight = setTravelBend(bent, 'pg2', 'a', null);
    expect(straight.pages[1]?.markers.find((mk) => mk.personId === 'a')).not.toHaveProperty('travelBend');
  });

  it('adds the travel paths to a page for exports, without touching the song', () => {
    const song = setTravelBend(makeSong(), 'pg2', 'a', { along: 0, across: 0.25 });
    expect(pageWithTravelArrows(song, 0)).toBe(song.pages[0]);
    const page = pageWithTravelArrows(song, 1);
    const added = page?.annotations.slice(song.pages[1]?.annotations.length);
    expect(added).toHaveLength(1);
    expect(added?.[0]).toMatchObject({ type: 'arrow', travelOf: 'a', curved: true, dashed: true });
    expect(song.pages[1]?.annotations).toHaveLength(page ? page.annotations.length - 1 : 0);
    // A page that already has the person's travel arrow is drawn as it is.
    const withArrow = pageWithTravelArrows(song, 1);
    const linked = { ...song, pages: song.pages.map((pg, i) => (i === 1 && withArrow ? withArrow : pg)) };
    expect(pageWithTravelArrows(linked, 1)).toBe(linked.pages[1]);
    expect(pageWithTravelArrows(song, 9)).toBeUndefined();
  });

  it('keeps a short move visible between the markers', () => {
    const arrow = travelArrow({ personId: 'a', from: { x: 0, y: 0 }, to: { x: 40, y: 0 } }, people, 60);
    const [x0 = 0, , x1 = 0] = arrow.points;
    expect(x0).toBeGreaterThan(0);
    expect(x1).toBeGreaterThan(x0);
    expect(x1).toBeLessThan(40);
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
    labels: { page: 'Página 1', notesHeading: 'Notas', app: 'Markbook' },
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
    const bottom = layout.height - LAYOUT.margin;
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
    expect(first.stage.y).toBe(LAYOUT.margin);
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
    expect(none.stage.w).toBeGreaterThanOrEqual(first.stage.w);
  });
  const cast = (count: number) =>
    Array.from({ length: count }, (_, i) => ({
      id: `p${i}`,
      name: `Persona ${i + 1}`,
      initials: `P${i + 1}`,
      color: '#2962FF',
    }));

  it('gives the stage most of a 16:9 page and keeps side notes narrow', () => {
    const layout = layoutPdfPage({
      ...base,
      song: makeSong(),
      pageIndex: 0,
      exportIndex: 0,
      options: DEFAULT_EXPORT_OPTIONS,
    });
    expect(layout.stage.w / layout.width).toBeGreaterThan(0.75);
    const notes = layout.texts.find((t) => t.text === 'n1');
    expect(layout.width - LAYOUT.margin - (notes?.x ?? 0)).toBeGreaterThanOrEqual(
      LAYOUT.sideNotesMinWidth - 0.01,
    );
    expect(layout.width - LAYOUT.margin - (notes?.x ?? 0)).toBeLessThan(layout.width * 0.2);
  });

  it('reserves legend room for 25 people and shrinks the font for more', () => {
    const at = (count: number) =>
      layoutPdfPage({
        ...base,
        song: { ...makeSong(), people: cast(count) },
        pageIndex: 0,
        exportIndex: 0,
        options: DEFAULT_EXPORT_OPTIONS,
      });
    const few = at(3);
    const full = at(25);
    const many = at(40);
    expect(full.legendSize).toBe(LAYOUT.legendSize);
    expect(full.legend).toHaveLength(25);
    expect(many.legend).toHaveLength(40);
    expect(many.legendSize).toBeLessThan(LAYOUT.legendSize);
    expect(many.legendDot).toBeCloseTo(many.legendSize * LAYOUT.legendDotFactor, 5);
    // 40 people take no more room than 25: the stage stays the same size.
    expect(many.stage.w).toBeGreaterThanOrEqual(full.stage.w - 0.001);
    // Small casts use only the rows they need.
    expect(few.stage.w).toBeGreaterThanOrEqual(full.stage.w);
    for (const item of many.legend) expect(item.y).toBeLessThanOrEqual(many.height - LAYOUT.margin);
  });

  it('shrinks long notes before cutting them', () => {
    const song = makeSong();
    const long = Array.from({ length: 40 }, (_, i) => `Linea ${i + 1}`).join(String.fromCharCode(10));
    const withNotes = { ...song, pages: song.pages.map((p, i) => (i === 0 ? { ...p, notes: long } : p)) };
    const layout = layoutPdfPage({
      ...base,
      song: withNotes,
      pageIndex: 0,
      exportIndex: 0,
      options: DEFAULT_EXPORT_OPTIONS,
    });
    const lines = layout.texts.filter((t) => t.text.startsWith('Linea'));
    expect(lines[0]?.size).toBeLessThan(LAYOUT.notesSize);
    expect(lines[0]?.size).toBeGreaterThanOrEqual(LAYOUT.notesMinSize);
    expect(lines).toHaveLength(40);
    const huge = Array.from({ length: 200 }, (_, i) => `Linea ${i + 1}`).join(String.fromCharCode(10));
    const cut = layoutPdfPage({
      ...base,
      song: { ...song, pages: song.pages.map((p, i) => (i === 0 ? { ...p, notes: huge } : p)) },
      pageIndex: 0,
      exportIndex: 0,
      options: DEFAULT_EXPORT_OPTIONS,
    });
    const cutLines = cut.texts.filter((t) => t.text.startsWith('Linea'));
    expect(cutLines[0]?.size).toBe(LAYOUT.notesMinSize);
    expect(cutLines.at(-1)?.text.endsWith('…')).toBe(true);
    expect(cut.stage.w).toBeCloseTo(layout.stage.w, 5);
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
