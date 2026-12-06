import { describe, expect, it } from 'vitest';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Person } from '@shared/model/types';
import { createPage, createSong, layoutRow } from '@shared/ops/song';
import { createDemoSong } from '@shared/fixtures/demoSong';

function counterIds(): () => string {
  let n = 0;
  return () => `id${++n}`;
}

const _people: Person[] = [
  { id: 'a', name: 'Ana', initials: 'A', color: '#F44336' },
  { id: 'b', name: 'Bea', initials: 'B', color: '#2962FF' },
  { id: 'c', name: 'Carlos', initials: 'C', color: '#FFD600' },
];

describe('createPage', () => {
  it('creates an empty page with an id', () => {
    expect(createPage({}, counterIds())).toEqual({ id: 'id1', notes: '', markers: [], annotations: [] });
  });
  it('keeps the title when given', () => {
    expect(createPage({ title: 'Intro' }, counterIds()).title).toBe('Intro');
  });
});

describe('layoutRow', () => {
  it('returns nothing for no people', () => {
    expect(layoutRow([], 70)).toEqual([]);
  });
  it('centres a single person', () => {
    expect(layoutRow(['a'], 70)).toEqual([{ personId: 'a', x: STAGE_WIDTH / 2, y: STAGE_HEIGHT / 2 }]);
  });
  it('centres the row and keeps order', () => {
    const row = layoutRow(['a', 'b', 'c'], 70);
    expect(row.map((m) => m.personId)).toEqual(['a', 'b', 'c']);
    expect(row[1]?.x).toBe(STAGE_WIDTH / 2);
    expect(row.every((m) => m.y === STAGE_HEIGHT / 2)).toBe(true);
  });
  it('shrinks spacing so a large cast stays on stage', () => {
    const many = Array.from({ length: 40 }, (_, i) => `p${i}`);
    const row = layoutRow(many, 70);
    expect(Math.min(...row.map((m) => m.x))).toBeGreaterThanOrEqual(70);
    expect(Math.max(...row.map((m) => m.x))).toBeLessThanOrEqual(STAGE_WIDTH - 70);
  });
});

describe('createSong', () => {
  const now = new Date('2026-12-06T10:00:00.000Z');

  it('creates a song with one page and the default cast in a row', () => {
    const song = createSong(
      { title: 'Acto 2', people: _people, defaultPersonIds: ['a', 'c'], now, stageFrontLabel: 'PÚBLICO' },
      counterIds(),
    );
    expect(song.schemaVersion).toBe(1);
    expect(song.createdAt).toBe(now.toISOString());
    expect(song.settings.background).toEqual({ kind: 'color', color: '#000000' });
    expect(song.settings.stageFrontLabel).toBe('PÚBLICO');
    expect(song.pages).toHaveLength(1);
    expect(song.pages[0]?.markers.map((m) => m.personId)).toEqual(['a', 'c']);
  });

  it('creates an empty first page on request', () => {
    const song = createSong({
      title: 'X',
      people: _people,
      defaultPersonIds: ['a'],
      firstPage: 'empty',
      now,
    });
    expect(song.pages[0]?.markers).toEqual([]);
  });

  it('drops default ids that are not in the cast', () => {
    const song = createSong({ title: 'X', people: _people, defaultPersonIds: ['a', 'zzz'], now });
    expect(song.defaultPersonIds).toEqual(['a']);
  });
});

describe('demo song', () => {
  it('has unique people per page and markers inside the stage', () => {
    const song = createDemoSong();
    const personIds = new Set(song.people.map((p) => p.id));
    for (const page of song.pages) {
      const ids = page.markers.map((m) => m.personId);
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of page.markers) {
        expect(personIds.has(m.personId)).toBe(true);
        expect(m.x).toBeGreaterThanOrEqual(0);
        expect(m.x).toBeLessThanOrEqual(STAGE_WIDTH);
        expect(m.y).toBeGreaterThanOrEqual(0);
        expect(m.y).toBeLessThanOrEqual(STAGE_HEIGHT);
      }
    }
  });
});

describe('demo song initials', () => {
  it('has unique initials', () => {
    const initials = createDemoSong().people.map((p) => p.initials);
    expect(new Set(initials).size).toBe(initials.length);
  });
});
