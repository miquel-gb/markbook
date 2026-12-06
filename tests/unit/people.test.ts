import { describe, expect, it } from 'vitest';
import { PERSON_PALETTE } from '@shared/model/constants';
import {
  addPerson,
  countPagesWithPerson,
  createPerson,
  findDuplicateInitials,
  findSimilarColors,
  nextUnusedColor,
  removePerson,
  setPersonDefault,
  updatePerson,
} from '@shared/ops/people';
import { colorDistance } from '@shared/utils/color';
import { counterIds, makeSong, people } from './fixtures';

describe('createPerson', () => {
  it('generates initials when not given and normalises typed ones', () => {
    expect(createPerson({ name: ' Sergio Ruiz ', color: '#00BFA5' }, counterIds()).initials).toBe('SR');
    expect(createPerson({ name: 'Sergio', initials: 'sr2x', color: '#00BFA5' }, counterIds()).initials).toBe(
      'SR2',
    );
  });
});

describe('addPerson', () => {
  const dani = { id: 'd', name: 'Dani', initials: 'D', color: '#00BFA5' };

  it('adds to the cast, optionally to the default cast and the current page', () => {
    const song = addPerson(makeSong(), dani, { isDefault: true, addToPageId: 'pg3' });
    expect(song.people.at(-1)).toEqual(dani);
    expect(song.defaultPersonIds).toContain('d');
    expect(song.pages[2]?.markers.map((m) => m.personId)).toEqual(['d']);
  });

  it('ignores duplicates', () => {
    const song = makeSong();
    expect(addPerson(song, people[0]!)).toBe(song);
  });
});

describe('updatePerson', () => {
  it('patches fields and keeps initials valid', () => {
    const song = updatePerson(makeSong(), 'a', { name: 'Ana B.', initials: 'ab', color: '#000000' });
    expect(song.people[0]).toEqual({ id: 'a', name: 'Ana B.', initials: 'AB', color: '#000000' });
    expect(updatePerson(song, 'a', { initials: '  ', name: '' }).people[0]?.initials).toBe('AB');
  });
});

describe('removePerson', () => {
  it('removes the person from the cast, defaults and all pages', () => {
    const song = removePerson(makeSong(), 'a');
    expect(song.people.map((p) => p.id)).toEqual(['b', 'c']);
    expect(song.defaultPersonIds).toEqual(['c']);
    expect(song.pages.flatMap((p) => p.markers).some((m) => m.personId === 'a')).toBe(false);
  });
});

describe('setPersonDefault', () => {
  it('keeps cast order', () => {
    const song = setPersonDefault(makeSong(), 'b', true);
    expect(song.defaultPersonIds).toEqual(['a', 'b', 'c']);
    expect(setPersonDefault(song, 'a', false).defaultPersonIds).toEqual(['b', 'c']);
  });
});

describe('analysis helpers', () => {
  it('counts pages with a person', () => {
    expect(countPagesWithPerson(makeSong(), 'a')).toBe(2);
    expect(countPagesWithPerson(makeSong(), 'c')).toBe(1);
  });

  it('finds duplicate initials', () => {
    const dupes = findDuplicateInitials([...people, { id: 'x', name: 'Alba', initials: 'a', color: '#fff' }]);
    expect(dupes.map((g) => g.map((p) => p.id))).toEqual([['a', 'x']]);
  });

  it('finds similar colours', () => {
    const similar = findSimilarColors([
      ...people,
      { id: 'x', name: 'Xavi', initials: 'X', color: '#FF5252' },
    ]);
    expect(similar.map(([a, b]) => [a.id, b.id])).toEqual([['a', 'x']]);
    expect(colorDistance('#000000', '#000000')).toBe(0);
  });

  it('suggests the first unused palette colour', () => {
    expect(nextUnusedColor([])).toBe(PERSON_PALETTE[0]);
    expect(
      nextUnusedColor([{ id: 'x', name: 'X', initials: 'X', color: PERSON_PALETTE[0]!.toLowerCase() }]),
    ).toBe(PERSON_PALETTE[1]);
  });
});
