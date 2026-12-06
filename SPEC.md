# Spec: App de posiciones para coreografías

6 dic 2026

## Visión y alcance

App de escritorio para planificar las posiciones de los bailarines en una coreografía, página a página, sustituyendo el flujo actual en PowerPoint.

**Flujo actual (Google Slides / PowerPoint):** cada diapositiva es una posición sobre fondo negro, con el número de página arriba a la izquierda. Cada persona son sus iniciales en texto de color (unas 15 personas por escena). A la derecha de la diapositiva hay un recuadro con el diálogo o la letra ("GUARDIA:", "TODOS:", etc.). Problemas: iniciales que se solapan y se leen mal cuando hay gente junta (p. ej. tres "MM" seguidas), duplicar y recolocar a mano, sin lista central de personas y notas que restan espacio al escenario.

**Objetivo del MVP:**

- Crear canciones, cada una con una secuencia de páginas (posiciones) en formato 16:9.
- Mover personas con drag & drop sobre un escenario con fondo configurable (negro por defecto o un plano del escenario).
- Asociar a cada página un bloque de texto (letra, notas) en una barra lateral ocultable.
- Añadir anotaciones: texto libre, flechas, líneas y formas simples.
- Guardar, exportar e importar canciones, y exportarlas a PDF.

**Fuera de alcance del MVP:** reproducción de audio, animación entre posiciones, colaboración en tiempo real, versión web o móvil.

## Stack técnico

Electron + TypeScript + React, con el lienzo dibujado en Konva. Es un stack maduro, multiplataforma (Windows y macOS) y que Claude Code maneja bien.

| Capa | Elección | Motivo |
| --- | --- | --- |
| Shell de escritorio | Electron (última estable) | Acceso a ficheros, diálogos nativos, impresión a PDF |
| Build | electron-vite | Arranque rápido, HMR en el renderer |
| UI | React 18+ con TypeScript estricto | Componentes y ecosistema |
| Lienzo | Konva + react-konva | Drag & drop, selección, transformaciones y exportar a imagen |
| Estado | Zustand + zundo (undo/redo) | Simple, con historial de deshacer |
| Estilos | Tailwind CSS | Interfaz oscura rápida de maquetar |
| Validación de ficheros | Zod | Validar JSON al importar y migrar versiones |
| PDF | pdf-lib (componer páginas desde PNG del lienzo) | Control total del layout de cada página |
| Empaquetado | electron-builder | Instaladores .exe / .dmg |
| Tests | Vitest (lógica) + Playwright (e2e básico) | |

**Seguridad Electron:** `contextIsolation: true`, `nodeIntegration: false`, todo el acceso a disco vía IPC tipado expuesto en un `preload`.

**Alternativa ligera:** Tauri (Rust) produce binarios mucho más pequeños, pero añade Rust a la ecuación. Para un proyecto personal, Electron es el camino más directo.

## Modelo de datos

Cada canción es un documento autocontenido (un fichero), con sus propias personas embebidas, para que se pueda exportar y abrir en otro ordenador sin dependencias.

**Glosario:**

- **Persona:** bailarín/a con nombre, iniciales y color.
- **Biblioteca de personas:** lista global de la app (guardada en la carpeta de usuario) para reutilizar personas entre canciones.
- **Canción:** documento con ajustes, reparto (personas usadas) y una lista ordenada de páginas.
- **Reparto por defecto:** subconjunto de personas de la canción que aparecen en cada página nueva.
- **Página:** una posición. Contiene marcadores de personas, anotaciones y un texto de notas.
- **Marcador:** instancia de una persona colocada en una página.

**Sistema de coordenadas:** lienzo lógico fijo de 1920 × 1080 (16:9). Todas las posiciones se guardan en esas unidades y se escalan al tamaño de la ventana.

```ts
type ID = string; // nanoid

interface Person {
  id: ID;
  name: string;        // "José Gómez"
  initials: string;    // "JG" (auto desde el nombre, editable, 1–3 caracteres)
  color: string;       // "#E53935"
  textColor?: string;  // auto (blanco/negro según contraste) si no se define
}

interface SongSettings {
  background: Background;      // fondo por defecto de las páginas
  markerSize: number;          // diámetro en unidades lógicas, p. ej. 70
  markerStyle: "circle" | "text"; // círculo con iniciales (defecto) o solo iniciales en color
  showGrid: boolean;
  gridSize: number;            // p. ej. 40
  snapToGrid: boolean;
  stageFrontLabel?: string;    // p. ej. "PÚBLICO" en el borde inferior
}

type Background =
  | { kind: "color"; color: string }                // por defecto "#000000"
  | { kind: "image"; assetId: ID; fit: "contain" | "cover" | "stretch"; opacity: number };

interface Asset { id: ID; mime: string; dataBase64: string; name: string }

interface Song {
  schemaVersion: 1;
  id: ID;
  title: string;
  createdAt: string; updatedAt: string;
  people: Person[];            // reparto de la canción
  defaultPersonIds: ID[];      // reparto por defecto para páginas nuevas
  settings: SongSettings;
  assets: Asset[];             // imágenes de fondo embebidas
  pages: Page[];
}

interface Page {
  id: ID;
  title?: string;              // p. ej. "Estribillo 1"
  notes: string;               // texto de la barra lateral (letra, indicaciones)
  backgroundOverride?: Background;
  markers: Marker[];
  annotations: Annotation[];
}

interface Marker { personId: ID; x: number; y: number; label?: string }

type Annotation =
  | { id: ID; type: "text"; x: number; y: number; text: string; fontSize: number; color: string; rotation: number }
  | { id: ID; type: "arrow"; points: number[]; color: string; strokeWidth: number; dashed: boolean; curved: boolean }
  | { id: ID; type: "line"; points: number[]; color: string; strokeWidth: number; dashed: boolean }
  | { id: ID; type: "rect" | "ellipse"; x: number; y: number; w: number; h: number; stroke: string; fill?: string; rotation: number };
```

Una persona aparece como máximo una vez por página. Borrar una persona del reparto la quita de todas las páginas (con confirmación).

## Interfaz y layout

Ventana con cuatro zonas: barra de herramientas arriba, miniaturas de páginas a la izquierda, lienzo 16:9 en el centro y barra de notas a la derecha (visible por defecto, ocultable). Ver `docs/mockups/01-editor.png`.

**Panel de páginas (izquierda):**

- Miniaturas renderizadas del lienzo, con número y título opcional.
- Reordenar con drag, menú contextual: duplicar, insertar antes/después, borrar, renombrar.
- Selección múltiple (Shift/Ctrl) para borrar o duplicar varias.

**Lienzo (centro):**

- Siempre 16:9, escalado para encajar en el espacio disponible (con zoom opcional).
- Fondo: negro por defecto; imagen de fondo de la canción o de la página.
- Número de página grande arriba a la izquierda y título de la página al lado.
- Rejilla opcional y "snap" a rejilla.
- Indicador opcional de "frente / público" en el borde inferior.

**Barra lateral derecha:**

- Pestaña **Notas:** área de texto multilínea de la página actual, autoguardado al escribir. Se oculta con un botón o atajo y recuerda su estado.
- Pestaña **Reparto:** personas de la canción con su color; casilla "por defecto" para el reparto de páginas nuevas; arrastrar una persona al lienzo la añade a la página; las personas ausentes de la página aparecen atenuadas.

**Estética:** tema oscuro por defecto, moderno y sencillo: fondo #0E0F12, paneles #121318, bordes #23262D, texto #E6E8EC, acento azul #8AB4FF para selección. Tipografía Inter. Escenario en negro puro para que destaquen los colores de las personas.

**Estilo de marcador:** por defecto, círculo de color con las iniciales en blanco o negro según contraste (se leen mejor que las letras de color sueltas y no se confunden cuando están juntas). Opción en ajustes para el estilo actual "solo iniciales en color".

## Pantallas de referencia

Siete pantallas del mockup, todas en tema oscuro a 1440 × 900 (la página de PDF a 1280 × 720). Las capturas están en `docs/mockups/`.

| Pantalla | Captura | Qué debe mostrar |
| --- | --- | --- |
| Editor | `01-editor.png` | Layout de 4 zonas: miniaturas, lienzo 16:9, barra lateral Notas/Reparto ocultable, barra de estado. Personas arrastrables, fantasma de la página anterior. |
| Nueva canción | `02-nueva-cancion.png` | Diálogo modal: título, fondo (negro, escenario con rejilla, subir plano), primera página (reparto por defecto en fila o vacía) y selección de reparto desde la biblioteca con interruptor "Por defecto". |
| Página en uso | `03-pagina-en-uso.png` | Selección múltiple con recuadro y barra flotante (alinear fila/columna, distribuir, reflejar, quitar). Recorridos discontinuos desde la página anterior. Anotación de texto y flecha. Indicador "Cambios sin guardar". |
| Reparto | `04-reparto.png` | Vista de toda la canción, accesible desde las pestañas Editor / Reparto / Ajustes. Tabla: persona, iniciales, por defecto, en la página actual, nº de páginas en que aparece, editar/quitar. Aviso de colores parecidos. Panel lateral con la biblioteca, importar CSV y copiar reparto de otra canción. |
| Añadir / editar persona | `05-editar-persona.png` | Nombre, iniciales automáticas editables con aviso de duplicado, paleta de 20 colores con marca de "ya usado", vista previa sobre negro y blanco, casillas: por defecto, añadir a la página actual, guardar en biblioteca. |
| Exportar a PDF | `06-exportar-pdf.png` | Controles segmentados: páginas, tamaño, notas (al lado / debajo / sin notas), leyenda, calidad; ahorro de tinta; vista previa en vivo. |
| Página exportada | `07-pdf-pagina.png` | Resultado: cabecera, escenario, notas a la derecha y leyenda de iniciales al pie. |

La navegación principal tiene tres vistas por canción: **Editor**, **Reparto** y **Ajustes** (fondo, tamaño de marcador, rejilla, estilo de marcador).

## Funcionalidades

### Personas

- Crear, editar y borrar personas: nombre, iniciales (se generan solas, editables) y color (paleta de 16–20 colores bien distinguibles + selector libre).
- Aviso si dos personas tienen las mismas iniciales o un color casi idéntico.
- Importar personas desde la biblioteca global a una canción, y guardar personas de la canción en la biblioteca.
- Marcador en el lienzo: círculo relleno del color de la persona con las iniciales centradas; texto blanco o negro según contraste. Tooltip con el nombre completo al pasar el ratón.

### Edición en el lienzo

- Mover personas con drag; selección múltiple con rectángulo o Shift+clic y mover en grupo.
- Mover con flechas del teclado (1 unidad, 10 con Shift).
- Herramientas de alineación para la selección: alinear en fila/columna, distribuir uniformemente, reflejar horizontalmente.
- Guías inteligentes al arrastrar (alineación con otros marcadores) y snap a rejilla opcional.
- Quitar una persona de la página (Supr) sin borrarla del reparto.
- Copiar/pegar elementos entre páginas.

### Páginas

- **Nueva página:** por defecto duplica las posiciones de la página actual (lo habitual en coreografía es partir de la posición anterior). Opción alternativa "página con reparto por defecto": coloca a las personas por defecto en una fila centrada.
- Duplicar, borrar, reordenar, renombrar páginas.
- **Fantasma de la página anterior (onion skin):** opción para ver semitransparentes las posiciones de la página anterior, útil para planear desplazamientos.
- **Flechas de recorrido automáticas (opcional):** generar flechas desde la posición anterior de cada persona hasta la actual.

### Anotaciones

- Texto libre (tamaño, color), flechas (rectas o curvas, continuas o discontinuas), líneas, rectángulos y elipses.
- Seleccionar, mover, redimensionar, rotar y borrar; color y grosor desde un panel de propiedades.
- Las anotaciones se dibujan encima del fondo y debajo de los marcadores (orden configurable con "traer al frente / enviar atrás").

### Fondos

- Fondo de la canción: color (negro por defecto) o imagen (PNG/JPG/SVG) como plano del escenario, con ajuste (contener, cubrir, estirar) y opacidad.
- Fondo propio de una página que sustituye al de la canción.
- Plantillas de fondo incluidas: escenario vacío con marcas de centro y cuadrícula, para no depender de una imagen.

### Deshacer

- Deshacer/rehacer ilimitado dentro de la sesión (mínimo 100 pasos), incluido mover, añadir y borrar páginas.

## Guardar, importar y exportar

Cada canción se guarda como un único fichero `.coreo` (JSON con las imágenes embebidas en base64), que sirve a la vez para guardar, exportar e importar.

**Guardar y abrir:**

- Guardar / Guardar como / Abrir con diálogos nativos; lista de archivos recientes.
- Autoguardado cada 30 s en una copia de recuperación; al reabrir tras un cierre inesperado, ofrecer recuperarla.
- Indicador de cambios sin guardar en el título de la ventana y aviso al cerrar.
- Asociar la extensión `.coreo` a la app (doble clic abre la canción).

**Importar:**

- Abrir un `.coreo` validado con Zod; si `schemaVersion` es antigua, migrarlo; si está corrupto, mostrar un error claro sin romper la app.
- Importar personas desde otra canción o desde un CSV simple (`nombre,iniciales,color`).
- Importar páginas de otra canción a la actual (opcional, fase 2).

**Exportar:**

- **PDF:** una página por posición, formato apaisado 16:9 (p. ej. 297 × 167 mm) o A4 apaisado. Opciones:
    - Con o sin notas: las notas van a la derecha del escenario o debajo.
    - Cabecera con título de la canción y número/título de página.
    - Leyenda del reparto (iniciales → nombre) en la primera página o en cada página.
    - Rango de páginas.
    - Opción "ahorro de tinta": fondo blanco y marcadores con borde para imprimir.
    - Renderizar el lienzo a PNG a 2× o 3× de resolución para que salga nítido.
- **PNG por página** (zip o carpeta), útil para compartir por móvil.
- **Exportar `.coreo`** para compartir la canción editable.

**Biblioteca global:** personas y preferencias se guardan en la carpeta de datos de usuario de Electron (`app.getPath('userData')`).

## Atajos de teclado

Ctrl en Windows/Linux equivale a Cmd en macOS.

| Acción | Atajo |
| --- | --- |
| Nueva página (duplicando la actual) | Ctrl+Enter |
| Duplicar página | Ctrl+D |
| Página anterior / siguiente | Re Pág / Av Pág |
| Guardar / Guardar como | Ctrl+S / Ctrl+Shift+S |
| Abrir | Ctrl+O |
| Exportar PDF | Ctrl+P |
| Deshacer / Rehacer | Ctrl+Z / Ctrl+Shift+Z |
| Copiar / Pegar elementos | Ctrl+C / Ctrl+V |
| Seleccionar todo | Ctrl+A |
| Herramienta seleccionar / texto / flecha / línea / rectángulo | V / T / A / L / R |
| Mover selección | Flechas (Shift = ×10) |
| Quitar de la página | Supr / Retroceso |
| Mostrar/ocultar barra de notas | Ctrl+B |
| Mostrar/ocultar rejilla | Ctrl+' |
| Mostrar/ocultar página anterior (fantasma) | O |
| Modo presentación a pantalla completa | F5 |

**Modo presentación:** muestra las páginas a pantalla completa con flechas para avanzar, para usarlo en el ensayo con un proyector o una tablet.

## Fases de desarrollo

Cinco fases, cada una entregable y probable por separado.

1. **Esqueleto:** proyecto Electron + Vite + React + TS, layout de 4 zonas, lienzo Konva 16:9 escalable con fondo negro, store Zustand con el modelo de datos.
2. **Núcleo de edición:** gestión de reparto, marcadores con drag, páginas (crear, duplicar, reordenar, borrar), miniaturas, barra de notas ocultable, deshacer/rehacer.
3. **Persistencia:** guardar/abrir `.coreo`, validación Zod, recientes, autoguardado y recuperación, aviso de cambios sin guardar.
4. **Anotaciones y fondos:** texto, flechas, líneas, formas, panel de propiedades, imagen de fondo por canción y por página, rejilla y snap.
5. **Exportación y pulido:** PDF con opciones, PNG, biblioteca global de personas, fantasma de página anterior, alineación, modo presentación, instaladores.

### Criterios de aceptación

- [ ] Crear una canción con 8 personas y 20 páginas en menos de 10 minutos.
- [ ] Una página nueva aparece con las posiciones de la anterior (o el reparto por defecto, según la opción elegida).
- [ ] Arrastrar un marcador es fluido (60 fps) con 30 personas en escena.
- [ ] Ocultar la barra de notas amplía el lienzo y el estado se recuerda al reabrir.
- [ ] Guardar, cerrar y reabrir una canción la deja idéntica, fondo incluido.
- [ ] Un `.coreo` abierto en otro ordenador se ve igual (imágenes embebidas).
- [ ] El PDF tiene una página por posición, nítido al ampliar, con notas si se eligen.
- [ ] Abrir un fichero corrupto muestra un error y la app sigue funcionando.
- [ ] Deshacer revierte movimientos, anotaciones y cambios de páginas.

## Decisiones abiertas y extras futuros

Decisiones tomadas por defecto en este spec; conviene confirmarlas antes de empezar:

- [ ] ¿Nueva página duplica la anterior (propuesto) o parte del reparto por defecto en fila?
- [ ] ¿Un fichero por canción (propuesto) o un "proyecto" que agrupe varias canciones de un mismo espectáculo?
- [ ] ¿Personas por canción con biblioteca global (propuesto) o un único elenco compartido?
- [ ] ¿Formato del PDF: 16:9 o A4 apaisado? ¿Notas al lado o debajo?
- [ ] ¿Hace falta importar las presentaciones actuales de PowerPoint / Google Slides? (Posible, leyendo el .pptx y convirtiendo las iniciales de color en marcadores, pero es trabajo extra.)
- [ ] Sistema operativo principal: Windows, macOS o ambos.

**Extras para más adelante:**

- Animación de transiciones entre páginas (interpolar posiciones).
- Asociar cada página a un tiempo o compás del audio y reproducir la canción.
- Vista por persona: PDF con el recorrido de una sola persona resaltado.
- Grupos de personas (p. ej. "chicas", "fila de atrás") para seleccionar y mover juntos.
- Formas de marcador distintas (círculo, cuadrado, triángulo) para roles.

## Instrucciones para Claude Code

```markdown
Construye la app descrita en este spec, fase a fase.

- Antes de escribir código, propón la estructura de carpetas y confírmala conmigo.
- Implementa una fase cada vez; al terminar cada una, ejecuta lint, typecheck y tests y
  dime cómo probarla a mano (npm run dev).
- TypeScript en modo strict. Sin any salvo justificado.
- Separa: src/main (proceso principal, IPC, ficheros), src/preload (API tipada),
  src/renderer (React), src/shared (tipos del modelo, esquemas Zod, migraciones).
- La lógica del modelo (crear página, duplicar, quitar persona, migrar fichero) va en
  funciones puras con tests en Vitest.
- Coordenadas siempre en el sistema lógico 1920x1080; el escalado solo en la vista.
- Interfaz en español, con los textos centralizados en un fichero para traducir más tarde.
- Si algo del spec es ambiguo, pregunta antes de decidir; si decides, anótalo en
  DECISIONS.md.
- Haz commits pequeños y descriptivos al final de cada paso.
- Usa las capturas de docs/mockups/ como referencia visual de cada pantalla.
```
