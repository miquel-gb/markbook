import type { SongSettings } from './types';

/** Logical stage size (16:9). Every stored coordinate uses these units. */
export const STAGE_WIDTH = 1920;
export const STAGE_HEIGHT = 1080;

/** Extension of song files (without the dot). */
export const SONG_FILE_EXTENSION = 'markbook';

export const DEFAULT_MARKER_SIZE = 70;
export const DEFAULT_GRID_SIZE = 40;
export const DEFAULT_BACKGROUND_COLOR = '#000000';

/** 20 well-distinguishable person colours (see docs/mockups/05-editar-persona.png). */
export const PERSON_PALETTE: readonly string[] = [
  '#E040FB',
  '#F44336',
  '#FF8A65',
  '#9CCC65',
  '#26C6DA',
  '#B39DDB',
  '#FFCC80',
  '#43A047',
  '#2962FF',
  '#FFD600',
  '#42A5F5',
  '#FF9800',
  '#AB47BC',
  '#F8BBD0',
  '#90CAF9',
  '#00BFA5',
  '#FF5252',
  '#C6FF00',
  '#FF80AB',
  '#FFFFFF',
];

export function defaultSongSettings(stageFrontLabel?: string): SongSettings {
  return {
    background: { kind: 'color', color: DEFAULT_BACKGROUND_COLOR },
    markerSize: DEFAULT_MARKER_SIZE,
    markerStyle: 'circle',
    showGrid: false,
    gridSize: DEFAULT_GRID_SIZE,
    snapToGrid: false,
    ...(stageFrontLabel ? { stageFrontLabel } : {}),
  };
}
