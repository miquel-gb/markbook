# Decisions

Decisions not covered by `SPEC.md`, or open questions from the spec that have been settled.

## Open questions from the spec (confirmed 2026-12-06)

1. **New page** duplicates the current page's positions. "New page with default cast in a row" is an alternative action.
2. **One file per song** (`.markbook`). No multi-song "project" container.
3. **People are per song**, with a global people library in `userData` to reuse them.
4. **PDF** defaults to 16:9 with notes beside the stage; A4 landscape and notes below are options.
5. **PowerPoint / Google Slides import** is out of the MVP.
6. **Target OS**: Windows first (.exe). macOS (.dmg) is configured but untested and unsigned.
7. **Paths ("Recorridos")** are a live visual layer computed from the previous page, not stored. A separate command can later convert them into real arrow annotations.
8. **Song selector in the top bar** shows the song title and opens a menu with recent files / open (one song per file).

## Phase 1

- **TypeScript 6.0.x instead of 7.0**: `typescript-eslint` 8.74 only supports `typescript <6.1`.
- **Config files use `.mts`** (`electron.vite.config.mts`, `vitest.config.mts`, `playwright.config.mts`) so Vite loads them as ESM without making the whole package `"type": "module"`. The main and preload bundles stay CommonJS, which a sandboxed preload requires.
- **Renderer is sandboxed** (`sandbox: true`) in addition to `contextIsolation: true` and `nodeIntegration: false`. Navigation and new windows are blocked; http(s) links open in the OS browser.
- **Typed IPC**: `src/shared/ipc.ts` defines one `IpcContract` (channel → args/result). Main registers handlers through a typed `handle()`, preload exposes `window.markbook: MarkbookApi`.
- **Two stores**: `songStore` (document, will get zundo undo/redo in phase 2) and `uiStore` (view, tool, sidebar, ghost, zoom; never undone).
- **Demo song on start-up**: until opening files exists (phase 3), the app starts with a deterministic demo song based on the mockups (`src/shared/fixtures/demoSong.ts`).
- **Initials generation** skips Spanish name particles (`de`, `del`, `la`, `y`…): "María de la O" → "MO". Accents are kept ("Álvaro" → "Á").
- **Text colour on markers** uses the WCAG contrast ratio to pick white or black.
- **Thumbnails** are live, non-interactive Konva stages with markers drawn as plain dots (initials are unreadable at that size). May switch to cached images if performance requires it.
- **Fonts**: Inter is bundled with `@fontsource-variable/inter` and loaded before the first render, because Konva measures canvas text when it draws.
- **Person palette**: the 20 colours from mockup 05, in `PERSON_PALETTE`.
- **Sidebar toggle** already works in phase 1 (button only; the Ctrl+B shortcut and remembering the state come in phase 2).

## Phase 2

- **Undo history** wraps only the document (`song` + `currentPageId`) with zundo, 300 steps. Navigating between pages is not an undo step, but undoing returns to the page where the change happened.
- **Coalesced undo steps**: typing in the notes of one page and nudging with the arrow keys are grouped into one undo step while the edits keep coming less than 1 s apart. Each drag is one step, even when several people move together.
- **Ctrl+Z always uses the app's history**, also inside the notes field (the browser's native textarea undo would get out of sync with the store).
- **New page** (Ctrl+Enter, "+ Nueva página") copies only the marker positions of the current page; title, notes and annotations start empty. **Duplicate** (Ctrl+D) copies everything. "Insert before/after" in the context menu also copy the positions of the clicked page.
- **A song always keeps at least one page**: deleting all pages is not allowed.
- **Deleting pages or removing a person from the cast asks for confirmation** in an in-app dialog (also undoable).
- **Delete key** removes the selected people from the page when the stage has focus, and deletes the selected pages when the pages panel has focus (last zone clicked).
- **Paste (Ctrl+V)** puts the copied people at the same positions; anyone already on the page is moved there (a person appears once per page).
- **Adding a person to a page without a drop position** (click in the cast list, "add to current page") uses the first free spot scanning from the front centre of the stage.
- **Similar colours** are pairs with CIE76 ΔE < 25 (flags e.g. #42A5F5 / #90CAF9, as in mockup 04). Duplicate initials are also warned about.
- **UI preferences** (sidebar open/tab, ghost) persist in `localStorage` (inside Electron's user data folder).
- **No application menu on Windows/Linux** so Electron's default accelerators (Ctrl+Z, Ctrl+R…) don't steal shortcuts; macOS gets a minimal Edit menu without undo/redo. In development, F12 / Ctrl+Shift+I open DevTools and Ctrl+R reloads.
- **`MARKBOOK_USER_DATA`** env var overrides the user data folder; e2e tests use a temp folder per run so they never touch the real profile.
- **Ghost of the previous page** (spec phase 5) was implemented now because the toggle already existed and it is a few lines: dashed outlines in each person's colour.
- **The people library panel** of the Cast view (mockup 04) and "save to library" in the person dialog are left for phase 5 together with the library itself.
- **e2e retries**: Playwright retries a failed test once. Two isolated start-up failures were seen and could not be reproduced in 200+ runs; a retry marks them as flaky instead of failing the suite.

## Phase 3

- **Who owns the document**: the renderer keeps the song in memory; the main process only shows native dialogs, reads/writes files and validates them with Zod. The `.markbook` file is the song as pretty-printed JSON (2 spaces) with `schemaVersion` and `updatedAt` stamped at save time.
- **Atomic writes**: files are written to a temp file next to the target and renamed, so a crash never leaves half a song on disk.
- **Validation and repair**: a file must pass the Zod schema to open. Inconsistencies the schema cannot express (duplicate ids, markers of unknown people, missing assets, no pages) are repaired on open; the user is told and the song is marked unsaved. Errors show a friendly message with the technical details collapsed.
- **Migrations**: `schemaVersion` is 1 and the migration table is empty; files from a newer version are refused with a message asking to update the app.
- **Unsaved changes** = the current song object differs from the last saved/opened one (reference comparison, so undoing back to the saved state counts as clean). New songs and recovered work are unsaved; the demo song shown on first run is clean, so closing it never asks.
- **Close flow**: the main window cancels `close` and asks the renderer, which shows Guardar / No guardar / Cancelar if needed and then confirms. If the renderer crashed, the window closes without asking (the recovery copy covers that).
- **Autosave** never overwrites the user's file: every 30 s, if there are unsaved changes, a recovery copy is written to `<userData>/recovery/autosave.json` (the interval can be changed with `MARKBOOK_AUTOSAVE_MS`, used by tests). The copy is removed on save, on "No guardar" and when the song is back to its saved state.
- **Start-up order**: offer the recovery copy (Recuperar / Descartar) → a `.markbook` passed on the command line (double click) → the most recent song that still exists → the demo song.
- **Recent files**: up to 10, stored in `<userData>/recent.json` and shown in the song menu (missing files are shown disabled). Also added to the OS recent documents list.
- **Single instance**: opening a `.markbook` while Markbook is running sends it to the existing window (which asks about unsaved changes first). `.markbook` files can also be dropped on the window.
- **"Guardado hace…"** counts from the file's `updatedAt` when a song is opened, and from the save time after saving.
- **New song dialog** (Ctrl+N): title, background (black or grid; uploading a plan comes with phase 4), first page (default cast in a row or empty) and the cast copied from the current song, with per-person "include" and "default" switches.
- **i18n moved to `src/shared/i18n`** so the main process can use the same Spanish strings for native dialogs (file filters, titles).
- **e2e**: native dialogs are stubbed in the main process; apps are killed (whole process tree) instead of closed, since a normal close may wait on the unsaved-changes prompt. localStorage is flushed first so UI preferences survive like on a normal quit.

## Phase 4

- **Shapes get optional `strokeWidth` and `dashed`**: the spec's rect/ellipse type has no width or dash, but the properties panel offers both for every line. They are optional fields (older files still open; absent = width 4, solid). Arrow and line `points` must hold at least two points.
- **Curved arrows** store a third point in the middle (`[x0, y0, xm, ym, x1, y1]`) that the curve passes through; turning "Curva" on bows the arrow to one side, and the middle handle can be dragged. Turning it off drops the middle point.
- **Geometry**: text and shapes are positioned by their top-left corner, which is also the rotation pivot; arrows and lines by their points. Resizing text changes its font size.
- **Stacking order** ("Traer al frente / Enviar atrás") is among annotations; all annotations stay above the background and below the people, as the spec describes.
- **Drawing tools** go back to "Seleccionar" after each annotation and select it, ready to adjust. Shift keeps lines at 45° steps and shapes proportional. Escape leaves a drawing tool, then clears the selection.
- **One shape tool (R)**: the properties panel switches the shape between rectangle and ellipse; the tool draws the last kind used. Shapes can have a translucent fill of their own colour.
- **Properties panel** sits in a strip under the stage (reserved space, so it never covers the stage or makes it jump). With a drawing tool active it sets the look of the next annotation; the last look used is remembered.
- **Selection** mixes people and annotations: rubber band (annotations fully inside), Ctrl+A, Delete, arrow keys, drag, copy and paste all act on both. Pasted annotations are new copies, offset when pasted on the page they came from.
- **Text is edited in place** (double click): Escape, Ctrl+Enter or clicking elsewhere finishes; an empty text is deleted. Ctrl+Z inside the editor is the text field's own undo.
- **Background templates** ("Escenario con marcas", "Cuadrícula") are SVG images generated by the app and embedded like uploaded images (fixed asset ids), so files stay self-contained and open the same anywhere. The plain grid option of the new song dialog is still the `showGrid` setting.
- **Background images** are read by the main process (PNG, JPG, SVG; content checked, max 15 MB) and embedded as base64. The same image is embedded once even if used by several pages, and images no longer used by any background are removed from the song.
- **Page backgrounds** are set from the page's context menu ("Fondo de la página…"). A new page made from the current one keeps its page background.
- **Settings view** (Ajustes) replaces the placeholder: song background, grid (show, size, snap), front label, marker size and style, with a live preview of the current page. Changes are undoable; consecutive slider/colour changes to the same field are one undo step.
- **Grid toggle** (button and Ctrl+') changes the song's `showGrid` setting, so it is saved with the song.
- **Snap to grid** applies to dragging people and annotations (through the dragged item), to drawing and to arrow/line handles; keyboard nudges stay at 1/10 units.

## Phase 5

- **Formation tools** appear in the selection bar: align in a row / column (at the average), distribute evenly along the axis where people spread most (keeping the ends) and mirror left↔right around the centre of the selection. Each is one undo step.
- **Smart guides**: while dragging people with "snap to grid" off, the dragged person snaps (6 screen px) to the x or y of other people and a guide line is drawn.
- **Travel paths** ("Recorridos" toggle, remembered) are drawn as grey dashed arrows from the previous page and are not part of the document. "Crear flechas de recorrido" in the page menu turns them into real, editable arrows in each person's colour (moves shorter than one marker are skipped).
- **People library** lives in `<userData>/library.json` (people plus up to 5 recent song titles each). It shows in a panel of the Reparto view, in the new song dialog ("De la biblioteca", unticked) and as a checkbox in the person dialog. People already in the library are updated when edited; saving a song records it in its library people. Matching is by id, then by name (ignoring case and accents); importing never duplicates a name already in the song.
- **CSV import** accepts `nombre,iniciales,color` with `,`, `;` or tab separators, quotes, an optional header row and a UTF-8 BOM; missing initials are derived from the name and missing or invalid colours get an unused palette colour. Max 1 MB.
- **Copy cast from another song** reads a `.markbook` without opening it (and without touching recent files).
- **PDF export** is built in the renderer with pdf-lib: each page is rendered off-screen with the same `PageScene` as the editor (1920×1080 at ×1 "Normal" or ×1.5 "Alta" = 2880 px wide) and embedded as PNG; texts use the standard Helvetica fonts (no font embedding; characters outside WinAnsi print as "?"). The layout (`src/shared/export/layout.ts`) is pure geometry shared by the PDF writer and the live preview, which measures text with the same font metrics.
- **Paper sizes**: 16:9 is 297 × 167 mm; A4 landscape 297 × 210 mm. Margins 28 pt. The header shows song title, "Página N · título" and "Markbook · date"; the legend lists all people of the song (initials in their colour + name).
- **Ink-saving mode** ("print" scene theme): white stage, light grid, people with a dark outline and light colours darkened (`printColor`) for annotations, text-style markers and the legend. The stage gets a thin frame.
- **Export options** are remembered while the app is open (not saved). After exporting, a dialog offers to open the PDF or the image folder; the main process only opens paths it exported itself.
- **PNG export** (song menu) asks for a parent folder and creates a new subfolder named after the song ("Título (2)" if it exists) with `01 Título de página.png`… It uses the quality and ink-saving options.
- **Presentation mode** (F5, "Presentar" button, song menu): full-screen window, next with →/↓/PageDown/space/Enter/click, previous with ←/↑/PageUp/Backspace/right click, Home/End, Esc or F5 to leave. The editor then shows the last page presented.
- **User manual**: `docs/manual-usuario.md` (Spanish, user-facing) is bundled into the renderer (`?raw` import) and rendered with `marked` in a dialog with a table of contents. It opens with F1 or "Manual de uso" in the song menu, so it works offline and in installed builds.
- **Installers**: electron-builder (`electron-builder.yml`), output in `release/`: Windows NSIS (per-user, choose folder), macOS universal dmg, Linux AppImage and deb, all registering the `.markbook` file type. The icon `build/icon.png` (1024 px) is generated by `npm run icon` (`scripts/make-icon.mjs`), drawn from the top-bar logo. Builds are unsigned; macOS needs signing/notarization before distribution.

## Welcome screen

- **The app starts on a welcome screen** (modelled on Cuebook's sessions screen) instead of reopening the most recent song: "Continuar donde lo dejaste" (latest existing recent song), Nueva canción / Abrir canción / Canción de ejemplo, a short tips card with a link to the manual, and the recent list (filter from 6 entries, × removes an entry without deleting the file, missing files shown dashed). Crash recovery and a `.markbook` passed on the command line still skip it.
- **Recent entries store page and people counts** (optional fields; older entries just show when they were opened).
- **"Cerrar canción"** in the song menu returns to the welcome screen after the usual unsaved-changes prompt. While on the welcome screen the editor holds an empty placeholder song, so "Nueva canción" offers only library people; only Ctrl+N, Ctrl+O and F1 work there.

## Pending items after phase 5

- **Zoom**: 100–300% of the "fit to window" size, not saved and reset when a song is opened. Steps 100/125/150/200/250/300% for the toolbar buttons and Ctrl++/Ctrl+-; Ctrl+wheel zooms smoothly around the pointer; Ctrl+0 or clicking the percentage fits again. Keyboard/toolbar zoom keeps the centre of the view in place. When zoomed the stage scrolls (scroll bars, wheel, middle-button drag) and the selection and annotation bars stay fixed over the view. The stage is enlarged rather than scaled inside a fixed canvas, so all pointer maths stays the same.
- **Editor layers**: 4 Konva layers instead of 6 (travel paths join the backdrop layer; guides, drafts, the selection band and the tooltip are a non-listening group in the controls layer). Konva recommends at most 5.
- **macOS menu**: File (new, open, recent documents, save, save as, export PDF/PNG, present, close song) and Help (manual), sending commands to the renderer, which runs the same actions as the buttons. Commands are ignored while a dialog is open, and on the welcome screen only new/open/manual work. Not tested on a Mac.

## Performance and acceptance criteria

- **Benchmark**: `npm run test:perf` (`tests/perf`, own Playwright config, not part of `test:e2e` because timings depend on the machine). It opens a song with 30 people and 20 pages (grid, annotations, notes) and records animation frames while dragging one person, all 30 at once and one person at 300% zoom, plus the time from PageDown to the next painted frame. It runs twice: as is and with Chromium's CPU throttling at 4× (a modest laptop or tablet). Results go to `test-results/perf.json`.
- **Results on the development machine (85 Hz display), 2026-12-06**: every drag ran at the full 85 fps with no frame over 12.2 ms, also with the CPU 4× slower (calibration loop 55 → 252 ms); a page change takes 24 ms (36 ms throttled). No optimisation was needed.
- **Acceptance criteria → tests**:

| Criterion (SPEC.md)                                       | Covered by                                                                    |
| --------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Song with 8 people and 20 pages in under 10 minutes       | Not automated (a usability check for a real user)                             |
| A new page keeps the previous positions (or default cast) | `editing.spec` (Ctrl+Enter), `files.spec` (new song with default cast in row) |
| Dragging is fluid (60 fps) with 30 people                 | `npm run test:perf`                                                           |
| Hiding the notes bar enlarges the stage and is remembered | `editing.spec` (hidden sidebar)                                               |
| Save, close and reopen leaves the song identical          | `acceptance.spec` (byte-equal JSON except `updatedAt`), `files.spec`          |
| A `.markbook` opened on another computer looks the same   | `acceptance.spec` (moved file, new profile, embedded image drawn)             |
| One PDF page per position, sharp, with notes              | `acceptance.spec` (page count, 2880 px images, notes text), `export.spec`     |
| A corrupt file shows an error and the app keeps working   | `files.spec`                                                                  |
| Undo reverts moves, annotations and page changes          | `editing.spec`, `annotations.spec`, `export.spec` (formation tools)           |

## Page transitions

- **Animated page changes** ("Animar" toggle in the toolbar, on by default, remembered): when the page shown changes (any way: keys, thumbnails, undo), people glide from where they stood on the page shown before to their new place (cubic ease-in-out, 0.4 s in the editor, 0.7 s in presentation mode); people who join fade in and people who leave fade out where they were. Annotations and the backdrop switch at once.
- Only Konva nodes are tweened; the document is never touched, so saving, undo and export are unaffected. Clicking or dragging on the stage jumps a running animation to its end first, so a drag always starts from the real position.
- The operating system's "reduce motion" setting turns the animation off.

## Editable travel paths and a larger PDF stage

- **Curved travel paths** (their ends stop 4 units outside the marker edge, so the arrow head is visible on filled markers): with "Recorridos" on (select tool), a click selects a live travel path (drawn in the accent colour) and shows a handle at its middle; dragging the handle curves the path through that point, a double click or Delete makes it straight again, Esc deselects. The curve is stored on the person's marker of that page as `travelBend: { along, across }`, fractions of the path length relative to the straight middle, so it keeps its shape when either end moves. Releasing the handle within 8 units of the straight middle removes the curve. Each drag is one undo step.
- New pages copy marker positions but not their curves (a curve belongs to the move into its page). Duplicated pages are exact copies and keep them.
- "Crear flechas de recorrido" follows the curves, and marks each arrow with `travelOf` (the person): people who already have such an arrow on the page get no second one, and their grey live path is no longer drawn.
- Short moves (less than about two marker sizes) are trimmed less, so their arrow never flips or disappears.
- **PDF layout gives priority to the stage image**: margins 28 → 20 pt, a more compact header, and side notes only take the width the stage leaves (at least 110 pt, about 13% of a 16:9 page instead of 25%). On a 16:9 page the stage is now about 80% of the page width (was about 66%).
- **Texts shrink instead of the image**: notes start at 8 pt and shrink down to 6 pt before the last line is cut with "…"; the legend reserves the rows that 25 people need at 7 pt (fewer rows for smaller casts), and longer casts shrink the legend font (down to 4.5 pt) to stay in that space. Dot size and spacing scale with the font.

## Shared style guide (2026-12-07)

The look follows the style guide of the author's other app (Cuebook, `docs/style-guide.md` in that repository), which replaces the colours of the original mockups:

- **Tokens** in `src/renderer/styles.css`: background `#0b0b0d`, surface `#151518`, raised `#1c1c20`, border `#26262b`, text `#e8e8ea` / muted `#8a8a93`, amber accent `#f2b84b` (with `accent-ink` and `accent-soft`), danger `#ff6b6b`, success ("playing") `#5cc8a0`, review `#ff9a4d`. The old token names (`app`, `panel`, `raised`, `line`, `fg`, `muted`, `faint`, `accent`) are kept so components did not change meaning; `warn` is now the accent, as the guide uses the accent for warnings.
- **Type**: base size 14 px (was 13); dialog titles 18 px bold, card titles 16 px, screen titles 22–24 px bold.
- **One filled accent control per view**: "Exportar PDF" in the editor, "Abrir" on the welcome screen's continue card, the confirm button of each dialog, "Nueva persona" in the cast view. Other buttons are surface-coloured with a border that turns muted on hover; destructive buttons only turn red on hover.
- **View switch** (Editor / Reparto / Ajustes) is a segmented control. Its active option uses the soft accent with accent text, not a filled accent as in the guide, so it does not compete with "Exportar PDF" in the same bar.
- **Save status** is a status line: "Cambios sin guardar" as an accent badge, "Guardado hace…" in green with ✓. Saving stays manual (Ctrl+S) with crash recovery, as SPEC.md asks; the guide's autosave is not adopted.
- **Cast warnings** (similar colours, repeated initials) use the review colour: they are things a person should check.
- **Canvas**: selection, handles, guides and the selected travel path use the amber accent. Stage content (backgrounds, grid, people's colours) is unchanged.
- Visible focus outline (2 px accent) on every control, `color-scheme: dark`, accent-coloured sliders and checkboxes, dialogs on the raised surface with the guide's shadow.

## Name: Markbook (2026-12-07)

- The app is called **Markbook** (SPEC.md still says "Coreo", its working title). Like Cuebook, its sister app for musical theatre, the name is a stage term plus "book": _marks_ are the positions taped on the stage floor.
- Song files use the **`.markbook`** extension (MIME `application/x-markbook`, appId `app.markbook.desktop`). `.coreo` files are not accepted: the app had not been published.
- The **icon** is three tape "X" marks, one colour per performer (light grey, green and amber), on the dark surface colour. `scripts/make-icon.mjs` draws it at 1024 px; the top-bar logo is the same design without the background square.
- Internal names follow: `window.markbook` / `MarkbookApi`, `MARKBOOK_USER_DATA` and `MARKBOOK_AUTOSAVE_MS`, the `markbook.ui` preferences key. The user data folder becomes `Markbook`, so preferences, recent files and the people library of development builds start empty.

## Installer and CI (2026-12-07)

- **Runtime dependencies** are only what the main process loads (`zod`, `nanoid`); everything the renderer uses is bundled by Vite and listed in `devDependencies`, so electron-builder does not copy it again into `app.asar` (69 → 9 MB; installer 130 → 123 MB, the rest is Electron itself).
- `npm run dist` passes `--publish never`: electron-builder would otherwise try to publish from CI when it sees a tag. Releases are uploaded by the workflow instead.
- **CI runs on `windows-latest`**, the first target platform, so the e2e tests drive Electron the way users will run it. Windows minutes count double on private repositories; a run takes a few minutes.
- **Releases are drafts**: a `v*` tag builds the Windows installer, runs `npm run test:packaged` (the unpacked app starts with a temporary profile and opens the example song) and attaches the installer, its blockmap and `latest.yml` to a draft release. The tag must match `package.json`. macOS and Linux builds are left out until they can be tested.
- Builds are unsigned: Windows SmartScreen warns on first run ("Más información → Ejecutar de todas formas").

## README, manual and screenshots

- The README follows the structure of Cuebook's (tagline, why, features, stack, architecture, file format, getting started, installer, layout, testing, roadmap).
- The user manual moved to `docs/manual-usuario.md`, as in Cuebook, with numbered sections, screenshots, a troubleshooting table and a pre-rehearsal checklist.
- Screenshots in `docs/images/` are generated, not hand-made: `npm run docs:images` drives the built app with the example song at 1440 × 900 (`tests/docs/screenshots.spec.ts`). Retake them after visible UI changes.
- The in-app manual bundles those screenshots (`import.meta.glob`) and rewrites the relative `images/…` paths, so the same Markdown works on GitHub and offline in the app.
- E2E tests force a 1440 × 900 viewport: CI runners have a 1024 × 768 screen, which made thin strokes too faint for the pixel checks.

## Manual window and travel paths in exports

- The manual opens in its own window (`src/main/manualWindow.ts`), not a dialog: it is not a child or modal of the main window, so it can stay visible beside the app or on another screen. There is only one; F1 brings it to the front. It loads the same renderer bundle with the `#manual` hash, which renders only the manual (no song state or start-up). It is placed to the right of the main window when it fits, and closes with the main window so it never keeps the app running on its own.
- Exports have a **Recorridos** option (off by default). It draws each person's path from the previous page as a dashed arrow in the person's colour, with its curve, the same arrows that "Crear flechas de recorrido" would add, but only in the exported image: the song is not changed. People who already have a travel arrow on the page are left out, as in the editor. The first exported page has no paths.

## Window size, window icon and the mirror tool

- The mirror tool ("Reflejar horizontalmente") was removed from the formation bar: it was rarely useful. The spec listed it; this overrides it.
- The main window opens at 90 % of the main screen's work area, centred, with the width kept to at most 1.75 × the height so ultra-wide screens do not get a very wide window. The minimum stays 1024 × 640. E2E tests still force a 1440 × 900 viewport.
- Both windows set `icon` to `build/icon.png` (imported with electron-vite's `?asset`), and on Windows the app sets its AppUserModelID to the installer's `appId`. Without them, development runs showed Electron's icon in the title bar and the taskbar.

## Shape formations and the remembered window

- The selection bar has a **Figuras** menu: circle, arc, diagonal, V ("Uve"), block and staggered rows ("Tresbolillo") (`src/shared/ops/shapes.ts`). Shapes are sized from the number of people (2.2 × the marker size between neighbours), not from the current spread, so applying shapes one after another never makes them grow, and applying the same shape twice changes nothing. They keep the selection's centre of mass, are scaled down to fit the stage when needed, and keep people's order (left to right; around the centre for the circle, rotated to move people least; front-to-back rows for the block), so nobody crosses the stage. On the stage the audience is at the bottom: the arc's middle and the block's back rows are upstage, and the V points at the audience. The diagonal follows the selection's existing slope.
- The main window remembers its size, position and maximised state in `<userData>/window-state.json`, saved when it closes (not in full screen or minimised). Saved bounds are reused only if their title bar is still on a screen, with the size kept within the minimum and that screen; otherwise the window opens at the default size.

## Tresbolillo and GitHub Actions on Node 24

- "Tresbolillo" (staggered rows) is a variant of the block: rows alternate between `cols` and `cols - 1` places, each centred, so every row is shifted half a gap from the next and nobody stands right behind someone. Rows are 0.8 × the spacing apart (closer than the block), which keeps the nearest neighbour in the next row at about the normal spacing. A shorter front row keeps its row's half-gap grid, so the staggering holds.
- The workflows use `actions/checkout`, `actions/setup-node` and `actions/upload-artifact` v7, which run on Node 24 (v4 ran on Node 20, which GitHub has deprecated).

## Authorship

- The welcome screen ends with a discreet footer, "Markbook <version> · Creado por Miquel Ginés Borràs" (version from the app). The same author is in `package.json` (`author`) and in the installer's copyright and maintainer fields. The README no longer has a roadmap.

## Installer like Cuebook's

- The NSIS installer matches Cuebook's: per-user or all-users install, folder choice, a "Shortcuts" page (desktop and Start menu checkboxes, `build/installer.nsh`, the same script as Cuebook's with Markbook's names), a branded sidebar on the welcome and finish pages, "Run Markbook" at the end, and an uninstaller that also removes the `.markbook` extension it registered. The installer's own texts are in English, as in Cuebook.
- `npm run icon` now draws the logo as SVG and renders it with `@resvg/resvg-js` (a dev dependency, as in Cuebook): `build/icon.png`, a multi-size `build/icon.ico` for Windows (executable, shortcuts and `.markbook` files) and the 164 × 314 BMP sidebars NSIS needs.

## Menus in a portal

- Floating menus (`ContextMenu`) are rendered into `<body>` with a React portal. The selection bar is centred with a CSS transform, and a transformed parent becomes the containing block of `position: fixed` children, which pushed the "Figuras" menu off screen. In the portal the menu drops down right under its button.

## Previous positions in exports

- Exports have a **Posiciones anteriores** option next to **Recorridos**: it draws where each person stood on the previous page as a dashed circle in their colour, the same ghost as the editor's "Ver página anterior" (`GhostMarkers` in `PageScene.tsx`, shared by both). Both options are now on by default, since a printed page is most useful with where everyone comes from. The first exported page has neither.
