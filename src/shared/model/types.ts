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
  /** Curve of the travel path from the previous page to this position (straight if absent). */
  travelBend?: TravelBend;
}

/**
 * Middle point of a curved travel path, relative to the straight path: `along` moves it
 * towards the end, `across` to the left of the direction of travel; both are fractions of
 * the path length, so the curve keeps its shape when either end moves.
 */
export interface TravelBend {
  along: number;
  across: number;
}

export interface TextAnnotation {
  id: ID;
  type: 'text';
  /** Top-left corner of the text box (rotation pivot). */
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color: string;
  rotation: number;
}

export interface ArrowAnnotation {
  id: ID;
  type: 'arrow';
  /** [x0, y0, x1, y1] when straight; [x0, y0, xm, ym, x1, y1] when curved (the curve passes through m). */
  points: number[];
  color: string;
  strokeWidth: number;
  dashed: boolean;
  curved: boolean;
  /** Person whose travel from the previous page this arrow shows (replaces their live path). */
  travelOf?: ID;
}

export interface LineAnnotation {
  id: ID;
  type: 'line';
  /** [x0, y0, x1, y1]. */
  points: number[];
  color: string;
  strokeWidth: number;
  dashed: boolean;
}

export type ShapeKind = 'rect' | 'ellipse';

export interface ShapeAnnotation {
  id: ID;
  type: ShapeKind;
  /** Top-left corner of the bounding box (rotation pivot). */
  x: number;
  y: number;
  w: number;
  h: number;
  stroke: string;
  fill?: string;
  rotation: number;
  /** Not in the original spec; absent = default width, solid. */
  strokeWidth?: number;
  dashed?: boolean;
}

export type AnnotationType = Annotation['type'];

export type Annotation = TextAnnotation | ArrowAnnotation | LineAnnotation | ShapeAnnotation;
