import { describe, expect, it } from 'vitest';
import { createDemoSong } from '@shared/fixtures/demoSong';
import { parseSongData, parseSongJson, repairSong, serializeSong } from '@shared/schema/songFile';
import { makeSong } from './fixtures';

const now = new Date('2026-12-06T12:00:00.000Z');

describe('serializeSong / parseSongJson round trip', () => {
  it('reads back exactly what was written (except updatedAt)', () => {
    const song = createDemoSong();
    const result = parseSongJson(serializeSong(song, now));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.repairs).toEqual([]);
    expect(result.song).toEqual({ ...song, updatedAt: now.toISOString() });
  });

  it('keeps image backgrounds and embedded assets', () => {
    const song = makeSong();
    song.assets = [{ id: 'img', mime: 'image/png', name: 'plano.png', dataBase64: 'iVBORw0KGgo=' }];
    song.settings = {
      ...song.settings,
      background: { kind: 'image', assetId: 'img', fit: 'cover', opacity: 0.5 },
    };
    const result = parseSongJson(serializeSong(song, now));
    expect(result.ok && result.song.assets).toEqual(song.assets);
    expect(result.ok && result.song.settings.background).toEqual(song.settings.background);
  });

  it('ignores unknown keys from newer minor versions', () => {
    const data = { ...(JSON.parse(serializeSong(makeSong(), now)) as object), futureFeature: { x: 1 } };
    const result = parseSongData(data);
    expect(result.ok).toBe(true);
    expect(result.ok && 'futureFeature' in result.song).toBe(false);
  });
});

describe('parseSongJson errors', () => {
  it('rejects text that is not JSON', () => {
    const result = parseSongJson('{ this is not json');
    expect(result).toMatchObject({ ok: false, error: { code: 'invalidJson' } });
  });

  it('rejects JSON that is not a song', () => {
    expect(parseSongJson('[1,2,3]')).toMatchObject({ ok: false, error: { code: 'notAMarkbookFile' } });
    expect(parseSongJson('{"hello":"world"}')).toMatchObject({
      ok: false,
      error: { code: 'notAMarkbookFile' },
    });
  });

  it('rejects files from a newer version', () => {
    const data = { ...(JSON.parse(serializeSong(makeSong(), now)) as object), schemaVersion: 99 };
    expect(parseSongData(data)).toMatchObject({ ok: false, error: { code: 'newerVersion' } });
  });

  it('explains which field is wrong', () => {
    const data = JSON.parse(serializeSong(makeSong(), now)) as { pages: { markers: { x: unknown }[] }[] };
    data.pages[0]!.markers[0]!.x = 'left';
    const result = parseSongData(data);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('invalidContent');
    expect(result.error.details).toContain('pages');
    expect(result.error.details).toContain('markers');
  });
});

describe('migrations', () => {
  it('applies migrations in order from old versions', () => {
    const current = JSON.parse(serializeSong(makeSong(), now)) as Record<string, unknown>;
    const { title, ...rest } = current;
    const v0 = { ...rest, schemaVersion: 0, name: title };
    const migrations = {
      0: (doc: Record<string, unknown>) => {
        const { name, ...rest } = doc;
        return { ...rest, title: name, schemaVersion: 1 };
      },
    };
    const result = parseSongData(v0, migrations);
    expect(result).toMatchObject({ ok: true, migratedFrom: 0, song: { title: 'Test' } });
  });

  it('reports versions with no migration path', () => {
    const data = { ...(JSON.parse(serializeSong(makeSong(), now)) as object), schemaVersion: 0 };
    expect(parseSongData(data, {})).toMatchObject({ ok: false, error: { code: 'unsupportedVersion' } });
  });
});

describe('repairSong', () => {
  it('returns the same object when nothing is wrong', () => {
    const song = makeSong();
    expect(repairSong(song)).toEqual({ song, repairs: [] });
    expect(repairSong(song).song).toBe(song);
  });

  it('fixes inconsistent references instead of failing', () => {
    const song = makeSong();
    song.people = [...song.people, { ...song.people[0]! }];
    song.defaultPersonIds = ['a', 'ghost'];
    song.settings = {
      ...song.settings,
      background: { kind: 'image', assetId: 'missing', fit: 'contain', opacity: 1 },
    };
    song.pages[0]!.markers = [
      { personId: 'a', x: 1, y: 1 },
      { personId: 'a', x: 2, y: 2 },
      { personId: 'ghost', x: 3, y: 3 },
    ];
    song.pages.push({ ...song.pages[1]! });
    const { song: fixed, repairs } = repairSong(song);
    expect(repairs.sort()).toEqual(
      [
        'duplicateMarkers',
        'duplicatePageIds',
        'duplicatePeople',
        'missingAsset',
        'unknownDefaultPeople',
        'unknownMarkerPeople',
      ].sort(),
    );
    expect(fixed.people).toHaveLength(3);
    expect(fixed.defaultPersonIds).toEqual(['a']);
    expect(fixed.settings.background).toEqual({ kind: 'color', color: '#000000' });
    expect(fixed.pages[0]?.markers).toEqual([{ personId: 'a', x: 1, y: 1 }]);
    expect(fixed.pages).toHaveLength(3);
  });

  it('adds an empty page to a song without pages', () => {
    const song = { ...makeSong(), pages: [] };
    const { song: fixed, repairs } = repairSong(song);
    expect(repairs).toEqual(['noPages']);
    expect(fixed.pages).toHaveLength(1);
  });
});
