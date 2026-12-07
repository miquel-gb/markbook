/**
 * A large song for performance tests, written as plain .markbook JSON (the e2e tests cannot import
 * the app's modules): 30 people, 20 pages in varied formations, with annotations and notes.
 */
const COLORS = [
  '#E53935',
  '#D81B60',
  '#8E24AA',
  '#5E35B1',
  '#3949AB',
  '#1E88E5',
  '#039BE5',
  '#00ACC1',
  '#00897B',
  '#43A047',
  '#7CB342',
  '#C0CA33',
  '#FDD835',
  '#FFB300',
  '#FB8C00',
  '#F4511E',
  '#6D4C41',
  '#757575',
  '#546E7A',
  '#EC407A',
  '#AB47BC',
  '#7E57C2',
  '#5C6BC0',
  '#42A5F5',
  '#26C6DA',
  '#26A69A',
  '#66BB6A',
  '#D4E157',
  '#FFCA28',
  '#FF7043',
];

const FIRST = ['Ana', 'Bea', 'Carla', 'Diego', 'Elena', 'Fran', 'Gema', 'Hugo', 'Irene', 'Javi'];
const LAST = ['Ruiz', 'Soler', 'Torres'];

export interface LargeSongOptions {
  people?: number;
  pages?: number;
}

export function makeLargeSong({ people = 30, pages = 20 }: LargeSongOptions = {}): object {
  const cast = Array.from({ length: people }, (_, i) => {
    const name = `${FIRST[i % FIRST.length] ?? 'P'} ${LAST[Math.floor(i / FIRST.length) % LAST.length] ?? ''} ${i + 1}`;
    const initials = `${name[0] ?? 'P'}${String(i + 1)}`.slice(0, 3);
    return { id: `p${i + 1}`, name, initials, color: COLORS[i % COLORS.length] ?? '#FFFFFF' };
  });
  const formation = (page: number, i: number): { x: number; y: number } => {
    const n = cast.length;
    switch (page % 4) {
      case 0: {
        // Three rows.
        const perRow = Math.ceil(n / 3);
        return { x: 260 + (i % perRow) * (1400 / perRow), y: 300 + Math.floor(i / perRow) * 220 };
      }
      case 1: {
        // Circle.
        const a = (i / n) * Math.PI * 2 + page * 0.1;
        return { x: 960 + Math.cos(a) * 420, y: 540 + Math.sin(a) * 330 };
      }
      case 2: {
        // V shape.
        const side = i % 2 === 0 ? -1 : 1;
        const k = Math.floor(i / 2);
        return { x: 960 + side * k * 55, y: 220 + k * 48 };
      }
      default: {
        // Grid of 6 columns.
        return { x: 360 + (i % 6) * 240, y: 200 + Math.floor(i / 6) * 160 };
      }
    }
  };
  const round = (v: number): number => Math.round(v * 100) / 100;
  const now = '2026-12-06T12:00:00.000Z';
  return {
    schemaVersion: 1,
    id: 'perf-song',
    title: 'Rendimiento · 30 personas',
    createdAt: now,
    updatedAt: now,
    people: cast,
    defaultPersonIds: cast.map((p) => p.id),
    settings: {
      background: { kind: 'color', color: '#000000' },
      markerSize: 70,
      markerStyle: 'circle',
      showGrid: true,
      gridSize: 40,
      snapToGrid: false,
      stageFrontLabel: 'PÚBLICO',
    },
    assets: [],
    pages: Array.from({ length: pages }, (_, p) => ({
      id: `pg${p + 1}`,
      title: `Página ${p + 1}`,
      notes: `Notas de la página ${p + 1}.\nTODOS: cambio de formación en 8 tiempos.`,
      markers: cast.map((person, i) => {
        const pos = formation(p, i);
        return { personId: person.id, x: round(pos.x), y: round(pos.y) };
      }),
      annotations: [
        {
          id: `a${p}-1`,
          type: 'arrow',
          points: [200, 900, 600, 820],
          color: '#FFFFFF',
          strokeWidth: 4,
          dashed: false,
          curved: false,
        },
        {
          id: `a${p}-2`,
          type: 'arrow',
          points: [1700, 900, 1400, 700, 1300, 900],
          color: '#FFD600',
          strokeWidth: 4,
          dashed: true,
          curved: true,
        },
        {
          id: `a${p}-3`,
          type: 'text',
          x: 120,
          y: 960,
          text: 'Entrada por la izquierda',
          color: '#FFFFFF',
          fontSize: 28,
          rotation: 0,
        },
        {
          id: `a${p}-4`,
          type: 'ellipse',
          x: 1500,
          y: 80,
          w: 300,
          h: 160,
          stroke: '#26C6DA',
          rotation: 0,
        },
      ],
    })),
  };
}
