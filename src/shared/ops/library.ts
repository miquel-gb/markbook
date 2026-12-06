/**
 * Global people library (kept in the app's user data folder) and importing people into a
 * song from the library, another song or a CSV file.
 */
import type { ID, Person, Song } from '../model/types';
import { parseHex } from '../utils/color';
import { type IdGenerator, newId } from '../utils/id';
import { initialsFromName, normalizeInitials } from '../utils/initials';
import { addPerson, nextUnusedColor } from './people';

export interface LibraryPerson extends Person {
  /** Titles of songs the person was saved with, most recent first. */
  songs: string[];
}

/** Songs remembered per person ("También en: …"). */
export const MAX_SONGS_PER_PERSON = 5;

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLocaleLowerCase('es');
}

function withSong(songs: readonly string[], title: string | undefined): string[] {
  if (!title?.trim()) return [...songs];
  const t = title.trim();
  return [t, ...songs.filter((s) => s !== t)].slice(0, MAX_SONGS_PER_PERSON);
}

function personFields(p: Person): Person {
  return {
    id: p.id,
    name: p.name,
    initials: p.initials,
    color: p.color,
    ...(p.textColor ? { textColor: p.textColor } : {}),
  };
}

/**
 * Adds people to the library or updates them (same id, or same name), remembering `songTitle`.
 * Library entries keep the id of the person, so a song can tell who came from the library.
 */
export function saveToLibrary(
  library: readonly LibraryPerson[],
  people: readonly Person[],
  songTitle?: string,
): LibraryPerson[] {
  let next = [...library];
  for (const person of people) {
    const index = next.findIndex(
      (e) => e.id === person.id || normalizeName(e.name) === normalizeName(person.name),
    );
    const existing = next[index];
    const entry: LibraryPerson = {
      ...personFields(person),
      id: existing?.id ?? person.id,
      songs: withSong(existing?.songs ?? [], songTitle),
    };
    if (existing) next[index] = entry;
    else next = [...next, entry];
  }
  return next.sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export function removeFromLibrary(library: readonly LibraryPerson[], id: ID): LibraryPerson[] {
  return library.filter((e) => e.id !== id);
}

/**
 * Remembers that the library people in `song` appear in it (when the song is saved).
 * Returns the same array when nothing changes.
 */
export function recordSongInLibrary(library: LibraryPerson[], song: Song): LibraryPerson[] {
  const ids = new Set(song.people.map((p) => p.id));
  const title = song.title.trim();
  if (!title) return library;
  let changed = false;
  const next = library.map((e) => {
    if (!ids.has(e.id) || e.songs[0] === title) return e;
    changed = true;
    return { ...e, songs: withSong(e.songs, title) };
  });
  return changed ? next : library;
}

/** Library people that are not in the song (by id or by name). */
export function libraryPeopleNotInSong(library: readonly LibraryPerson[], song: Song): LibraryPerson[] {
  const ids = new Set(song.people.map((p) => p.id));
  const names = new Set(song.people.map((p) => normalizeName(p.name)));
  return library.filter((e) => !ids.has(e.id) && !names.has(normalizeName(e.name)));
}

export interface ImportResult {
  song: Song;
  added: Person[];
  /** People skipped because someone with the same name is already in the song. */
  skipped: number;
}

/**
 * Adds people to a song's cast, keeping their ids unless already used. Anyone whose name is
 * already in the song is skipped. Missing or invalid colours get an unused palette colour.
 */
export function importPeople(
  song: Song,
  incoming: readonly (Omit<Person, 'id' | 'color'> & { id?: ID; color?: string })[],
  genId: IdGenerator = newId,
): ImportResult {
  let next = song;
  const added: Person[] = [];
  let skipped = 0;
  for (const input of incoming) {
    const name = input.name.trim();
    if (!name) continue;
    if (next.people.some((p) => normalizeName(p.name) === normalizeName(name))) {
      skipped++;
      continue;
    }
    const id = input.id && !next.people.some((p) => p.id === input.id) ? input.id : genId();
    const color =
      input.color && parseHex(input.color) ? input.color.toUpperCase() : nextUnusedColor(next.people);
    const person: Person = {
      id,
      name,
      initials: normalizeInitials(input.initials) || initialsFromName(name),
      color,
      ...(input.textColor ? { textColor: input.textColor } : {}),
    };
    next = addPerson(next, person);
    added.push(person);
  }
  return { song: next, added, skipped };
}

export interface CsvPerson {
  name: string;
  initials: string;
  color?: string;
}

const HEADER_NAMES = new Set(['nombre', 'name', 'persona']);

function splitCsvLine(line: string, separator: string): string[] {
  const cells: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === separator) {
      cells.push(cell);
      cell = '';
    } else cell += ch;
  }
  cells.push(cell);
  return cells.map((c) => c.trim());
}

/**
 * Reads a simple CSV of people: `nombre,iniciales,color` (initials and colour optional).
 * Accepts `,`, `;` or tab separators, quoted cells and an optional header row.
 */
export function parsePeopleCsv(text: string): CsvPerson[] {
  const lines = text
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u)
    .filter((l) => l.trim());
  const first = lines[0] ?? '';
  const separator = [';', '\t', ','].find((s) => first.includes(s)) ?? ',';
  const rows = lines.map((l) => splitCsvLine(l, separator));
  if (rows[0] && HEADER_NAMES.has(normalizeName(rows[0][0] ?? ''))) rows.shift();
  return rows
    .map(([name = '', initials = '', color = '']) => {
      const hex = color.startsWith('#') ? color : color ? `#${color}` : '';
      return {
        name: name.trim(),
        initials: normalizeInitials(initials),
        ...(hex && parseHex(hex) ? { color: hex.toUpperCase() } : {}),
      };
    })
    .filter((p) => p.name);
}
