import { STAGE_HEIGHT, STAGE_WIDTH, defaultSongSettings } from '../model/constants';
import type { ID, Marker, Page, Person, Song } from '../model/types';
import { type IdGenerator, newId } from '../utils/id';

export interface CreatePageOptions {
  title?: string;
  notes?: string;
  markers?: Marker[];
}

export function createPage(options: CreatePageOptions = {}, genId: IdGenerator = newId): Page {
  return {
    id: genId(),
    ...(options.title ? { title: options.title } : {}),
    notes: options.notes ?? '',
    markers: options.markers ?? [],
    annotations: [],
  };
}

/** Horizontal gap between markers when laid out in a row, as a multiple of the marker size. */
const ROW_SPACING_FACTOR = 1.6;

/**
 * Places the given people in a single horizontal row centred on the stage.
 * If they do not fit at the preferred spacing, the spacing shrinks to fit the stage width.
 */
export function layoutRow(personIds: readonly ID[], markerSize: number): Marker[] {
  const n = personIds.length;
  if (n === 0) return [];
  const margin = markerSize;
  const available = STAGE_WIDTH - 2 * margin;
  const spacing = n > 1 ? Math.min(markerSize * ROW_SPACING_FACTOR, available / (n - 1)) : 0;
  const totalWidth = spacing * (n - 1);
  const startX = (STAGE_WIDTH - totalWidth) / 2;
  const y = STAGE_HEIGHT / 2;
  return personIds.map((personId, i) => ({ personId, x: round2(startX + i * spacing), y }));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export type FirstPageMode = 'defaultCastRow' | 'empty';

export interface CreateSongOptions {
  title: string;
  people?: Person[];
  defaultPersonIds?: ID[];
  firstPage?: FirstPageMode;
  stageFrontLabel?: string;
  now?: Date;
}

/** Creates a new song with a single first page. */
export function createSong(options: CreateSongOptions, genId: IdGenerator = newId): Song {
  const people = options.people ?? [];
  const knownIds = new Set(people.map((p) => p.id));
  const defaultPersonIds = (options.defaultPersonIds ?? []).filter((id) => knownIds.has(id));
  const settings = defaultSongSettings(options.stageFrontLabel);
  const firstPageMarkers =
    (options.firstPage ?? 'defaultCastRow') === 'defaultCastRow'
      ? layoutRow(defaultPersonIds, settings.markerSize)
      : [];
  const timestamp = (options.now ?? new Date()).toISOString();
  return {
    schemaVersion: 1,
    id: genId(),
    title: options.title,
    createdAt: timestamp,
    updatedAt: timestamp,
    people,
    defaultPersonIds,
    settings,
    assets: [],
    pages: [createPage({ markers: firstPageMarkers }, genId)],
  };
}
