/**
 * Song document model. Mirrors the "Modelo de datos" section of SPEC.md.
 * All coordinates are in the fixed logical stage space (STAGE_WIDTH x STAGE_HEIGHT).
 */

export type ID = string;

export interface Person {
  id: ID;
  name: string;
  /** 1–3 characters, generated from the name but editable. */
  initials: string;
  color: string;
  /** When absent, white or black is chosen automatically by contrast. */
  textColor?: string;
}

export type MarkerStyle = 'circle' | 'text';

export interface SongSettings {
  background: Background;
  /** Marker diameter in logical units. */
  markerSize: number;
  markerStyle: MarkerStyle;
  showGrid: boolean;
  gridSize: number;
  snapToGrid: boolean;
  /** Label drawn on the bottom edge of the stage, e.g. "PÚBLICO". */
  stageFrontLabel?: string;
}

export type BackgroundFit = 'contain' | 'cover' | 'stretch';

export type Background =
  { kind: 'color'; color: string } | { kind: 'image'; assetId: ID; fit: BackgroundFit; opacity: number };

export interface Asset {
  id: ID;
  mime: string;
  dataBase64: string;
  name: string;
}

export interface Song {
  schemaVersion: 1;
  id: ID;
  title: string;
  createdAt: string;
  updatedAt: string;
  /** The song's cast. */
  people: Person[];
  /** Default cast placed on new pages. */
  defaultPersonIds: ID[];
  settings: SongSettings;
  assets: Asset[];
  pages: Page[];
}

export interface Page {
  id: ID;
  title?: string;
  /** Sidebar text: lyrics, cues, notes. */
  notes: string;
  backgroundOverride?: Background;
  markers: Marker[];
  annotations: Annotation[];
}

export interface Marker {
  personId: ID;
  x: number;
  y: number;
  label?: string;
}

export type Annotation =
  | {
      id: ID;
      type: 'text';
      x: number;
      y: number;
      text: string;
      fontSize: number;
      color: string;
      rotation: number;
    }
  | {
      id: ID;
      type: 'arrow';
      points: number[];
      color: string;
      strokeWidth: number;
      dashed: boolean;
      curved: boolean;
    }
  | { id: ID; type: 'line'; points: number[]; color: string; strokeWidth: number; dashed: boolean }
  | {
      id: ID;
      type: 'rect' | 'ellipse';
      x: number;
      y: number;
      w: number;
      h: number;
      stroke: string;
      fill?: string;
      rotation: number;
    };
