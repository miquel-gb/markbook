/**
 * Spanish UI strings. Keys are English; to add a language, create another file with the
 * same `Messages` shape and switch it in ./index.ts.
 * Placeholders use {name} and are filled with `format()`.
 */
export const es = {
  app: {
    name: 'Coreo',
  },
  nav: {
    editor: 'Editor',
    cast: 'Reparto',
    settings: 'Ajustes',
  },
  topBar: {
    songMenu: 'Canción',
    present: 'Presentar',
    exportPdf: 'Exportar PDF',
    savedAgo: 'Guardado hace {time}',
    unsaved: 'Cambios sin guardar',
  },
  tools: {
    select: 'Seleccionar (V)',
    text: 'Texto (T)',
    arrow: 'Flecha (A)',
    line: 'Línea (L)',
    rect: 'Forma (R)',
    undo: 'Deshacer (Ctrl+Z)',
    redo: 'Rehacer (Ctrl+Shift+Z)',
    ghost: 'Ver página anterior',
    paths: 'Recorridos',
    zoom: 'Zoom {percent}%',
    toggleSidebar: 'Mostrar/ocultar barra lateral (Ctrl+B)',
  },
  pages: {
    heading: 'Páginas',
    untitled: 'Sin título',
  },
  stage: {
    defaultFrontLabel: 'PÚBLICO',
  },
  sidebar: {
    notesTab: 'Notas',
    castTab: 'Reparto · {count}',
    notesHeading: 'Página {number} · Letra y notas',
    notesPlaceholder: 'Escribe aquí la letra, el diálogo o las indicaciones de esta página…',
    castHeading: 'Personas de la canción',
    onStage: 'En escena',
    offStage: 'Fuera',
  },
  status: {
    pageOf: 'Página {current} de {total}',
    peopleOnStage: '{count} personas en escena',
    selected: 'Seleccionado: {names}',
  },
  placeholder: {
    comingSoon: 'Esta vista llega en una fase posterior.',
  },
};

export type Messages = typeof es;
