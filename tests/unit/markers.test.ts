import { describe, expect, it } from 'vitest';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import {
  clampToStage,
  findFreeSpot,
  moveMarkers,
  nudgeMarkers,
  placeMarkers,
  removeMarkers,
} from '@shared/ops/markers';
import { makeSong } from './fixtures';

describe('clampToStage', () => {
  it('keeps points inside the stage', () => {
    expect(clampToStage({ x: -5, y: 5000 })).toEqual({ x: 0, y: STAGE_HEIGHT });
    expect(clampToStage({ x: 10.123, y: 20 })).toEqual({ x: 10.12, y: 20 });
  });
});

describe('moveMarkers / nudgeMarkers', () => {
  it('moves only the listed markers and clamps them', () => {
    const song = moveMarkers(makeSong(), 'pg1', [{ personId: 'a', x: 99999, y: 50 }]);
    expect(song.pages[0]?.markers).toEqual([
      { personId: 'a', x: STAGE_WIDTH, y: 50 },
      { personId: 'c', x: 300, y: 100 },
    ]);
  });
  it('does not touch other pages', () => {
    const song = makeSong();
    const next = moveMarkers(song, 'pg1', [{ personId: 'a', x: 1, y: 1 }]);
    expect(next.pages[1]).toBe(song.pages[1]);
  });
  it('returns the same song for no-op moves', () => {
    const song = makeSong();
    expect(moveMarkers(song, 'pg1', [{ personId: 'a', x: 100, y: 100 }])).toBe(song);
  });
  it('nudges by a delta', () => {
    const song = nudgeMarkers(makeSong(), 'pg1', ['a', 'c'], 10, -1);
    expect(song.pages[0]?.markers.map((m) => [m.x, m.y])).toEqual([
      [110, 99],
      [310, 99],
    ]);
  });
});

describe('placeMarkers', () => {
  it('adds new people and moves people already on the page', () => {
    const song = placeMarkers(makeSong(), 'pg1', [
      { personId: 'a', x: 1, y: 2 },
      { personId: 'b', x: 3, y: 4 },
    ]);
    expect(song.pages[0]?.markers).toEqual([
      { personId: 'a', x: 1, y: 2 },
      { personId: 'c', x: 300, y: 100 },
      { personId: 'b', x: 3, y: 4 },
    ]);
  });
  it('ignores people outside the cast', () => {
    const song = makeSong();
    expect(placeMarkers(song, 'pg1', [{ personId: 'zzz', x: 1, y: 1 }])).toBe(song);
  });
});

describe('removeMarkers', () => {
  it('removes people from one page only', () => {
    const song = removeMarkers(makeSong(), 'pg1', ['a']);
    expect(song.pages[0]?.markers.map((m) => m.personId)).toEqual(['c']);
    expect(song.pages[1]?.markers.map((m) => m.personId)).toEqual(['a', 'b']);
  });
});

describe('findFreeSpot', () => {
  it('uses the front centre of an empty stage', () => {
    expect(findFreeSpot([], 70)).toEqual({ x: STAGE_WIDTH / 2, y: Math.round(STAGE_HEIGHT * 0.8) });
  });
  it('avoids occupied spots', () => {
    const taken = findFreeSpot([], 70);
    const next = findFreeSpot([taken], 70);
    expect(Math.hypot(next.x - taken.x, next.y - taken.y)).toBeGreaterThanOrEqual(77);
  });
});
