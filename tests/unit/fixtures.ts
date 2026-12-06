import type { Person, Song } from '@shared/model/types';
import { createSong } from '@shared/ops/song';

export function counterIds(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}${++n}`;
}

export const people: Person[] = [
  { id: 'a', name: 'Ana', initials: 'A', color: '#F44336' },
  { id: 'b', name: 'Bea', initials: 'B', color: '#2962FF' },
  { id: 'c', name: 'Carlos', initials: 'C', color: '#FFD600' },
];

/** Song with 3 people (a, c default) and 3 pages: pg1 (a, c), pg2 (a, b), pg3 (empty). */
export function makeSong(): Song {
  const song = createSong(
    { title: 'Test', people, defaultPersonIds: ['a', 'c'], now: new Date('2026-01-01T00:00:00Z') },
    counterIds('s'),
  );
  return {
    ...song,
    pages: [
      {
        id: 'pg1',
        title: 'Uno',
        notes: 'n1',
        markers: [
          { personId: 'a', x: 100, y: 100 },
          { personId: 'c', x: 300, y: 100 },
        ],
        annotations: [
          { id: 'an1', type: 'line', points: [0, 0, 10, 10], color: '#fff', strokeWidth: 2, dashed: false },
        ],
      },
      {
        id: 'pg2',
        notes: '',
        markers: [
          { personId: 'a', x: 500, y: 500 },
          { personId: 'b', x: 600, y: 500 },
        ],
        annotations: [],
      },
      { id: 'pg3', notes: '', markers: [], annotations: [] },
    ],
  };
}
