import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addRecentEntry, RecentFiles, removeRecentEntry } from '../../src/main/files/recent';
import { RecoveryStore } from '../../src/main/files/recovery';
import { fileNameForTitle, readSongFile, writeSongFile } from '../../src/main/files/songFiles';
import { makeSong } from './fixtures';

const tempDir = (): string => mkdtempSync(join(tmpdir(), 'markbook-unit-'));

describe('song files on disk', () => {
  it('writes and reads back a song', async () => {
    const path = join(tempDir(), 'a.markbook');
    const song = makeSong();
    const written = await writeSongFile(path, song, new Date('2026-12-06T10:00:00Z'));
    expect(written).toEqual({ ok: true, savedAt: '2026-12-06T10:00:00.000Z' });
    const read = await readSongFile(path);
    expect(read).toMatchObject({ ok: true, song: { ...song, updatedAt: '2026-12-06T10:00:00.000Z' } });
  });

  it('accepts a UTF-8 BOM', async () => {
    const path = join(tempDir(), 'bom.markbook');
    await writeSongFile(path, makeSong());
    writeFileSync(path, `\uFEFF${readFileSync(path, 'utf8')}`);
    expect((await readSongFile(path)).ok).toBe(true);
  });

  it('reports missing and corrupt files without throwing', async () => {
    const dir = tempDir();
    expect(await readSongFile(join(dir, 'nope.markbook'))).toMatchObject({
      ok: false,
      error: { code: 'notFound' },
    });
    writeFileSync(join(dir, 'bad.markbook'), 'garbage');
    expect(await readSongFile(join(dir, 'bad.markbook'))).toMatchObject({
      ok: false,
      error: { code: 'invalidJson' },
    });
  });

  it('reports write failures', async () => {
    const dir = tempDir();
    const result = await writeSongFile(dir, makeSong()); // a directory cannot be overwritten by a file
    expect(result).toMatchObject({ ok: false, error: { code: 'writeFailed' } });
  });

  it('builds safe file names from titles', () => {
    expect(fileNameForTitle('Acto 1 · Baile')).toBe('Acto 1 · Baile.markbook');
    expect(fileNameForTitle('a/b:c*?')).toBe('abc.markbook');
    expect(fileNameForTitle('  ...  ')).toBe('Markbook.markbook');
  });
});

describe('recent files', () => {
  const entry = (path: string, title = path) => ({ path, title, openedAt: '2026-01-01T00:00:00Z' });

  it('moves re-opened files to the top and caps the list', () => {
    let list = ['a', 'b', 'c'].map((p) => entry(p));
    list = addRecentEntry(list, entry('b', 'B2'), 3);
    expect(list.map((e) => e.title)).toEqual(['B2', 'a', 'c']);
    list = addRecentEntry(list, entry('d'), 3);
    expect(list.map((e) => e.path)).toEqual(['d', 'b', 'a']);
    expect(removeRecentEntry(list, 'b').map((e) => e.path)).toEqual(['d', 'a']);
  });

  it('persists and flags files that no longer exist', async () => {
    const dir = tempDir();
    const existing = join(dir, 'x.markbook');
    await writeSongFile(existing, makeSong());
    const recent = new RecentFiles(dir);
    await recent.add(join(dir, 'gone.markbook'), { title: 'Gone', pageCount: 1, peopleCount: 0 });
    await recent.add(existing, { title: 'X', pageCount: 3, peopleCount: 2 });
    const list = await new RecentFiles(dir).list();
    expect(list.map((e) => [e.title, e.exists, e.pageCount])).toEqual([
      ['X', true, 3],
      ['Gone', false, 1],
    ]);
  });

  it('ignores a corrupt recent.json', async () => {
    const dir = tempDir();
    writeFileSync(join(dir, 'recent.json'), '{oops');
    expect(await new RecentFiles(dir).list()).toEqual([]);
  });
});

describe('recovery store', () => {
  it('round-trips a snapshot and clears it', async () => {
    const store = new RecoveryStore(tempDir());
    expect(await store.read()).toBeNull();
    const snapshot = { song: makeSong(), path: null, savedAt: '2026-12-06T10:00:00.000Z' };
    await store.write(snapshot);
    expect(await store.read()).toEqual(snapshot);
    await store.clear();
    expect(await store.read()).toBeNull();
  });

  it('discards invalid snapshots', async () => {
    const dir = tempDir();
    const store = new RecoveryStore(dir);
    await store.write({ song: makeSong(), path: null, savedAt: 'x' });
    const file = join(dir, 'recovery', 'autosave.json');
    writeFileSync(file, JSON.stringify({ song: { nope: true }, path: null, savedAt: 'x' }));
    expect(await store.read()).toBeNull();
  });
});
