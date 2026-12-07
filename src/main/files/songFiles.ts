import { readFile } from 'node:fs/promises';
import type { Song } from '@shared/model/types';
import type { FileError } from '@shared/ipc';
import { parseSongJson, type RepairCode, serializeSong } from '@shared/schema/songFile';
import { errorMessage, isNotFound, writeFileAtomic } from './fsUtils';

export type ReadSongResult =
  { ok: true; song: Song; repairs: RepairCode[]; migratedFrom?: number } | { ok: false; error: FileError };

/** Reads and validates a .markbook file. Never throws. */
export async function readSongFile(path: string): Promise<ReadSongResult> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch (err) {
    return {
      ok: false,
      error: { code: isNotFound(err) ? 'notFound' : 'readFailed', details: errorMessage(err) },
    };
  }
  // Tolerate a UTF-8 BOM added by some editors.
  const result = parseSongJson(text.replace(/^\uFEFF/u, ''));
  return result.ok ? result : { ok: false, error: result.error };
}

/** Writes a song atomically. Returns the save time, or an error. Never throws. */
export async function writeSongFile(
  path: string,
  song: Song,
  now: Date = new Date(),
): Promise<{ ok: true; savedAt: string } | { ok: false; error: FileError }> {
  try {
    await writeFileAtomic(path, serializeSong(song, now));
    return { ok: true, savedAt: now.toISOString() };
  } catch (err) {
    return { ok: false, error: { code: 'writeFailed', details: errorMessage(err) } };
  }
}

/** Makes a safe default file name from a song title ("Acto 1 · Baile" → "Acto 1 · Baile.markbook"). */
/** A name that is valid on every OS (no reserved characters, no trailing dots or spaces). */
export function safeFileName(name: string, fallback = 'Markbook'): string {
  const clean = name
    // eslint-disable-next-line no-control-regex -- control characters are invalid in file names
    .replace(/[<>:"/\\|?*\u0000-\u001F]/gu, '')
    .trim()
    .replace(/[. ]+$/u, '');
  return clean || fallback;
}

export function fileNameForTitle(title: string): string {
  return `${safeFileName(title)}.markbook`;
}

export function hasSongExtension(path: string): boolean {
  return path.toLowerCase().endsWith('.markbook');
}
