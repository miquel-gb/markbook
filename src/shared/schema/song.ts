import { z } from 'zod';
import type { Song } from '../model/types';

/**
 * Zod schema of the current `.markbook` format (schemaVersion 1). Unknown keys are stripped,
 * so files written by a newer minor version still open. Must stay in sync with model/types.ts
 * (checked at compile time at the bottom of this file).
 */

const id = z.string().min(1);
const finite = z.number().finite();
const color = z.string().min(1);

export const personSchema = z.object({
  id,
  name: z.string(),
  initials: z.string(),
  color,
  textColor: color.optional(),
});

export const backgroundSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('color'), color }),
  z.object({
    kind: z.literal('image'),
    assetId: id,
    fit: z.enum(['contain', 'cover', 'stretch']),
    opacity: z.number().min(0).max(1),
  }),
]);

export const songSettingsSchema = z.object({
  background: backgroundSchema,
  markerSize: z.number().positive(),
  markerStyle: z.enum(['circle', 'text']),
  showGrid: z.boolean(),
  gridSize: z.number().positive(),
  snapToGrid: z.boolean(),
  stageFrontLabel: z.string().optional(),
});

export const assetSchema = z.object({
  id,
  mime: z.string().min(1),
  dataBase64: z.string(),
  name: z.string(),
});

export const markerSchema = z.object({
  personId: id,
  x: finite,
  y: finite,
  label: z.string().optional(),
  travelBend: z.object({ along: finite, across: finite }).optional(),
});

/** Polyline points: pairs of coordinates, at least two points. */
const points = z
  .array(finite)
  .refine((p) => p.length >= 4 && p.length % 2 === 0, 'expected at least two (x, y) points');

export const annotationSchema = z.union([
  z.object({
    id,
    type: z.literal('text'),
    x: finite,
    y: finite,
    text: z.string(),
    fontSize: z.number().positive(),
    color,
    rotation: finite,
  }),
  z.object({
    id,
    type: z.literal('arrow'),
    points,
    color,
    strokeWidth: z.number().positive(),
    dashed: z.boolean(),
    curved: z.boolean(),
    travelOf: z.string().min(1).optional(),
  }),
  z.object({
    id,
    type: z.literal('line'),
    points,
    color,
    strokeWidth: z.number().positive(),
    dashed: z.boolean(),
  }),
  z.object({
    id,
    type: z.enum(['rect', 'ellipse']),
    x: finite,
    y: finite,
    w: finite,
    h: finite,
    stroke: color,
    fill: color.optional(),
    rotation: finite,
    strokeWidth: z.number().positive().optional(),
    dashed: z.boolean().optional(),
  }),
]);

export const pageSchema = z.object({
  id,
  title: z.string().optional(),
  notes: z.string(),
  backgroundOverride: backgroundSchema.optional(),
  markers: z.array(markerSchema),
  annotations: z.array(annotationSchema),
});

export const songSchema = z.object({
  schemaVersion: z.literal(1),
  id,
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  people: z.array(personSchema),
  defaultPersonIds: z.array(id),
  settings: songSettingsSchema,
  assets: z.array(assetSchema),
  pages: z.array(pageSchema),
});

/** The global people library file (`library.json` in the user data folder). */
export const libraryFileSchema = z.object({
  version: z.literal(1),
  people: z.array(personSchema.extend({ songs: z.array(z.string()).default([]) })),
});

// Compile-time check that the schema and the hand-written model types agree (both directions).
type Parsed = z.infer<typeof songSchema>;
const _schemaMatchesModel: (s: Parsed) => Song = (s) => s;
const _modelMatchesSchema: (s: Song) => Parsed = (s) => s;
void _schemaMatchesModel;
void _modelMatchesSchema;
