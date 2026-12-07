import { z } from 'zod';
import type { Background, Page, Song } from '../model/types';
import { createPage } from '../ops/song';
import { songSchema } from './song';

/** `.markbook` files: one JSON document per song, images embedded in base64. */
export { SONG_FILE_EXTENSION } from '../model/constants';
export const CURRENT_SCHEMA_VERSION = 1;

type RawDocument = Record<string, unknown>;
/** `migrations[n]` upgrades a document of schemaVersion n to n + 1 (and must set the new version). */
export type Migration = (doc: RawDocument) => RawDocument;
export type MigrationTable = Readonly<Record<number, Migration>>;

/** No older versions exist yet; add `0: (doc) => …` style entries when the format changes. */
export const MIGRATIONS: MigrationTable = {};

export type SongFileErrorCode =
  'invalidJson' | 'notAMarkbookFile' | 'newerVersion' | 'unsupportedVersion' | 'invalidContent';

export interface SongFileError {
  code: SongFileErrorCode;
  /** Technical details (English) for the "details" section of the error dialog. */
  details?: string;
}

/** Problems fixed automatically while opening a file that is valid but inconsistent. */
export type RepairCode =
  | 'duplicatePeople'
  | 'duplicatePageIds'
  | 'unknownMarkerPeople'
  | 'duplicateMarkers'
  | 'unknownDefaultPeople'
  | 'missingAsset'
  | 'noPages';

export type ParseSongResult =
  | { ok: true; song: Song; migratedFrom?: number; repairs: RepairCode[] }
  | { ok: false; error: SongFileError };

const MAX_DETAILS = 800;

export function parseSongJson(text: string, migrations: MigrationTable = MIGRATIONS): ParseSongResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (err) {
    return {
      ok: false,
      error: { code: 'invalidJson', details: err instanceof Error ? err.message : String(err) },
    };
  }
  return parseSongData(data, migrations);
}

export function parseSongData(data: unknown, migrations: MigrationTable = MIGRATIONS): ParseSongResult {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return { ok: false, error: { code: 'notAMarkbookFile' } };
  }
  const version = (data as RawDocument)['schemaVersion'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    return { ok: false, error: { code: 'notAMarkbookFile', details: 'Missing or invalid schemaVersion' } };
  }
  if (version > CURRENT_SCHEMA_VERSION) {
    return { ok: false, error: { code: 'newerVersion', details: `schemaVersion ${version}` } };
  }

  let doc = data as RawDocument;
  for (let v = version; v < CURRENT_SCHEMA_VERSION; v++) {
    const migrate = migrations[v];
    if (!migrate) {
      return { ok: false, error: { code: 'unsupportedVersion', details: `No migration from version ${v}` } };
    }
    doc = migrate(doc);
  }

  const parsed = songSchema.safeParse(doc);
  if (!parsed.success) {
    return {
      ok: false,
      error: { code: 'invalidContent', details: z.prettifyError(parsed.error).slice(0, MAX_DETAILS) },
    };
  }
  const { song, repairs } = repairSong(parsed.data);
  return {
    ok: true,
    song,
    repairs,
    ...(version < CURRENT_SCHEMA_VERSION ? { migratedFrom: version } : {}),
  };
}

/**
 * Fixes structurally valid but inconsistent documents instead of refusing to open them:
 * duplicate ids, markers of people not in the cast, a person twice on a page, missing images…
 */
export function repairSong(input: Song): { song: Song; repairs: RepairCode[] } {
  const repairs = new Set<RepairCode>();

  const seenPeople = new Set<string>();
  const people = input.people.filter((p) => {
    if (seenPeople.has(p.id)) {
      repairs.add('duplicatePeople');
      return false;
    }
    seenPeople.add(p.id);
    return true;
  });

  const defaultPersonIds = [...new Set(input.defaultPersonIds)].filter((id) => seenPeople.has(id));
  if (defaultPersonIds.length !== input.defaultPersonIds.length) repairs.add('unknownDefaultPeople');

  const assetIds = new Set(input.assets.map((a) => a.id));
  const fixBackground = (bg: Background): Background => {
    if (bg.kind === 'image' && !assetIds.has(bg.assetId)) {
      repairs.add('missingAsset');
      return { kind: 'color', color: '#000000' };
    }
    return bg;
  };

  const seenPages = new Set<string>();
  let pages: Page[] = input.pages
    .filter((page) => {
      if (seenPages.has(page.id)) {
        repairs.add('duplicatePageIds');
        return false;
      }
      seenPages.add(page.id);
      return true;
    })
    .map((page) => {
      const onPage = new Set<string>();
      const markers = page.markers.filter((m) => {
        if (!seenPeople.has(m.personId)) {
          repairs.add('unknownMarkerPeople');
          return false;
        }
        if (onPage.has(m.personId)) {
          repairs.add('duplicateMarkers');
          return false;
        }
        onPage.add(m.personId);
        return true;
      });
      const override = page.backgroundOverride ? fixBackground(page.backgroundOverride) : undefined;
      const { backgroundOverride: _drop, ...rest } = page;
      return { ...rest, markers, ...(override ? { backgroundOverride: override } : {}) };
    });
  if (pages.length === 0) {
    repairs.add('noPages');
    pages = [createPage()];
  }

  const song: Song = {
    ...input,
    people,
    defaultPersonIds,
    settings: { ...input.settings, background: fixBackground(input.settings.background) },
    pages,
  };
  return { song: repairs.size ? song : input, repairs: [...repairs] };
}

/** Serialises a song for disk, stamping `updatedAt`. */
export function serializeSong(song: Song, now: Date = new Date()): string {
  return JSON.stringify({ ...song, updatedAt: now.toISOString() }, null, 2);
}
