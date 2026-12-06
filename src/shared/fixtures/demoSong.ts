import { STAGE_HEIGHT, STAGE_WIDTH, defaultSongSettings } from '../model/constants';
import type { ID, Marker, Page, Person, Song } from '../model/types';
import { initialsFromName } from '../utils/initials';
import { layoutRow } from '../ops/song';

/**
 * Deterministic demo song (based on the mockups) used during development until
 * file opening exists (phase 3). Content is Spanish because it is user data, not UI text.
 */

const PEOPLE_SPEC: ReadonlyArray<readonly [name: string, color: string, initials?: string]> = [
  ['Nerea', '#E040FB'],
  ['Daniel', '#F44336'],
  ['Ana María', '#FF8A65'],
  ['Marta C.', '#9CCC65'],
  ['Yolanda', '#26C6DA'],
  ['María P.', '#B39DDB'],
  ['Elena', '#FFCC80'],
  ['Alberto P.', '#43A047'],
  ['Manuel M.', '#2962FF'],
  ['Miriam Y.', '#FFD600'],
  ['Andrea', '#42A5F5'],
  ['Tomás', '#FF9800'],
  ['Lucía', '#AB47BC'],
  ['Aurora', '#F8BBD0', 'AU'],
  ['Mario S.', '#90CAF9'],
];

const people: Person[] = PEOPLE_SPEC.map(([name, color, initials], i) => ({
  id: `p${i + 1}`,
  name,
  initials: initials ?? initialsFromName(name),
  color,
}));

const ids: ID[] = people.map((p) => p.id);
const MARKER = 70;
const CX = STAGE_WIDTH / 2;
const CY = STAGE_HEIGHT / 2;

function twoRows(front: ID[], back: ID[]): Marker[] {
  const top = layoutRow(back, MARKER * 1.6).map((m) => ({ ...m, y: CY - 90 }));
  const bottom = layoutRow(front, MARKER * 1.6).map((m) => ({ ...m, y: CY + 110 }));
  return [...top, ...bottom];
}

function arch(personIds: ID[]): Marker[] {
  const n = personIds.length;
  return personIds.map((personId, i) => {
    const t = n > 1 ? i / (n - 1) : 0.5;
    const x = 240 + t * (STAGE_WIDTH - 480);
    const y = CY + 260 - Math.sin(t * Math.PI) * 420;
    return { personId, x: Math.round(x), y: Math.round(y) };
  });
}

function circle(personIds: ID[], rx: number, ry: number): Marker[] {
  const n = personIds.length;
  return personIds.map((personId, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return { personId, x: Math.round(CX + Math.cos(a) * rx), y: Math.round(CY + Math.sin(a) * ry) };
  });
}

function triangle(personIds: ID[]): Marker[] {
  const markers: Marker[] = [];
  let row = 0;
  let index = 0;
  while (index < personIds.length) {
    const inRow = personIds.slice(index, index + row + 1);
    const y = 280 + row * 130;
    const width = (inRow.length - 1) * 130;
    inRow.forEach((personId, j) => markers.push({ personId, x: CX - width / 2 + j * 130, y }));
    index += inRow.length;
    row += 1;
  }
  return markers;
}

function page(id: string, title: string, notes: string, markers: Marker[]): Page {
  return { id, title, notes, markers, annotations: [] };
}

export function createDemoSong(): Song {
  return {
    schemaVersion: 1,
    id: 'demo-song',
    title: 'Acto 1 · Escena del baile',
    createdAt: '2026-12-06T00:00:00.000Z',
    updatedAt: '2026-12-06T00:00:00.000Z',
    people: people.map((p) => ({ ...p })),
    defaultPersonIds: ids.filter((id) => id !== 'p5' && id !== 'p8' && id !== 'p14'),
    settings: { ...defaultSongSettings('PÚBLICO'), showGrid: true },
    assets: [],
    pages: [
      page('pg1', 'Entrada', 'TODOS: entrada en fila desde el fondo.', layoutRow(ids, MARKER)),
      page('pg2', 'Estribillo 1', '', twoRows(ids.slice(8), ids.slice(0, 8))),
      page('pg3', 'Estrofa 2', '', arch(ids)),
      page(
        'pg4',
        'Diálogo guardia',
        'GUARDIA entra por la derecha en el compás 8.\n\nTODOS: congelados hasta la palmada.\n\nCONEJO cruza por delante de la fila 2.\n\nFila de atrás: paso lateral ×4 hacia el centro.',
        twoRows(ids.slice(8), ids.slice(0, 8)),
      ),
      page(
        'pg5',
        'Puente',
        'Círculo. Giro completo en 16 tiempos, sentido horario.\n\nA, T y L: salen al centro en el tiempo 9 y vuelven al círculo en el 16.\n\nTODOS: palmada en el 1 y el 5.',
        circle(ids, 520, 330),
      ),
      page('pg6', 'Final', '', triangle(ids)),
    ],
  };
}
