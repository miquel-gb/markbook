import { PERSON_PALETTE } from '../model/constants';
import type { ID, Person, Song } from '../model/types';
import { colorDistance } from '../utils/color';
import { type IdGenerator, newId } from '../utils/id';
import { initialsFromName, normalizeInitials } from '../utils/initials';
import { findFreeSpot, placeMarkers } from './markers';

/** Colours closer than this (CIE76 ΔE) trigger the "similar colours" warning. */
export const SIMILAR_COLOR_THRESHOLD = 25;

export interface PersonInput {
  name: string;
  initials?: string;
  color: string;
}

export function createPerson(input: PersonInput, genId: IdGenerator = newId): Person {
  const name = input.name.trim();
  const initials = normalizeInitials(input.initials ?? '') || initialsFromName(name);
  return { id: genId(), name, initials, color: input.color };
}

export interface AddPersonOptions {
  isDefault?: boolean;
  /** Also place the person on this page, at a free spot. */
  addToPageId?: ID;
}

export function addPerson(song: Song, person: Person, options: AddPersonOptions = {}): Song {
  if (song.people.some((p) => p.id === person.id)) return song;
  let next: Song = {
    ...song,
    people: [...song.people, person],
    defaultPersonIds: options.isDefault ? [...song.defaultPersonIds, person.id] : song.defaultPersonIds,
  };
  if (options.addToPageId) {
    const page = next.pages.find((p) => p.id === options.addToPageId);
    if (page) {
      const spot = findFreeSpot(page.markers, next.settings.markerSize);
      next = placeMarkers(next, page.id, [{ personId: person.id, ...spot }]);
    }
  }
  return next;
}

export type PersonPatch = Partial<Omit<Person, 'id'>>;

export function updatePerson(song: Song, personId: ID, patch: PersonPatch): Song {
  let changed = false;
  const people = song.people.map((p) => {
    if (p.id !== personId) return p;
    changed = true;
    const next = { ...p, ...patch };
    if (patch.initials !== undefined) next.initials = normalizeInitials(patch.initials) || p.initials;
    if (patch.name !== undefined) next.name = patch.name.trim() || p.name;
    return next;
  });
  return changed ? { ...song, people } : song;
}

/** Removes a person from the cast, the default cast and every page. */
export function removePerson(song: Song, personId: ID): Song {
  if (!song.people.some((p) => p.id === personId)) return song;
  return {
    ...song,
    people: song.people.filter((p) => p.id !== personId),
    defaultPersonIds: song.defaultPersonIds.filter((id) => id !== personId),
    pages: song.pages.map((page) =>
      page.markers.some((m) => m.personId === personId)
        ? { ...page, markers: page.markers.filter((m) => m.personId !== personId) }
        : page,
    ),
  };
}

/** Adds or removes a person from the default cast, keeping cast order. */
export function setPersonDefault(song: Song, personId: ID, isDefault: boolean): Song {
  const has = song.defaultPersonIds.includes(personId);
  if (has === isDefault || !song.people.some((p) => p.id === personId)) return song;
  const wanted = new Set(song.defaultPersonIds);
  if (isDefault) wanted.add(personId);
  else wanted.delete(personId);
  return { ...song, defaultPersonIds: song.people.map((p) => p.id).filter((id) => wanted.has(id)) };
}

export function countPagesWithPerson(song: Song, personId: ID): number {
  return song.pages.filter((page) => page.markers.some((m) => m.personId === personId)).length;
}

/** Groups of people sharing the same initials (only groups of 2+). */
export function findDuplicateInitials(people: readonly Person[]): Person[][] {
  const groups = new Map<string, Person[]>();
  for (const p of people) {
    const key = p.initials.toLocaleUpperCase('es');
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups.values()].filter((g) => g.length > 1);
}

/** Pairs of people whose colours are hard to tell apart. */
export function findSimilarColors(
  people: readonly Person[],
  threshold = SIMILAR_COLOR_THRESHOLD,
): Array<[Person, Person]> {
  const pairs: Array<[Person, Person]> = [];
  for (let i = 0; i < people.length; i++) {
    for (let j = i + 1; j < people.length; j++) {
      const a = people[i];
      const b = people[j];
      if (a && b && colorDistance(a.color, b.color) < threshold) pairs.push([a, b]);
    }
  }
  return pairs;
}

/** First palette colour nobody uses yet (falls back to cycling through the palette). */
export function nextUnusedColor(people: readonly Person[]): string {
  const used = new Set(people.map((p) => p.color.toUpperCase()));
  return (
    PERSON_PALETTE.find((c) => !used.has(c.toUpperCase())) ??
    PERSON_PALETTE[people.length % PERSON_PALETTE.length] ??
    '#FFFFFF'
  );
}
