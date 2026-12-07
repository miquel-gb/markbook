# Markbook

<img src="build/icon.png" alt="Markbook icon" width="96" align="right" />

**Stage positions for choreographies, page by page.**

Markbook plans where every performer stands at each moment of a number. A _song_ is a sequence
of _pages_: each page is one formation on the stage, with its lyrics or notes next to it.
Coloured markers with initials stand for the cast, and moving from one page to the next shows
who travels where. It is a desktop app that works fully offline, with a dark interface, and it
exports the whole song to a PDF ready to print or share with the company.

![The editor: page thumbnails, the stage with the cast on page 2, and the lyrics and notes](docs/images/editor.png)

## Why

Choreographers and directors often draw formations by hand, on paper or in a slide deck. Every
change means redrawing, and nobody can tell where a dancer comes from or goes to next. Markbook
keeps the formations, the cast and the notes in one file:

- **One page per moment.** Pages follow the song: a new page starts from the previous one, so
  only the people who move need to be dragged.
- **The transitions are visible.** The previous page shows as ghost markers, travel paths link
  each person's old and new spot, and changing page animates everyone to their new place.
- **Ready for rehearsal.** A presentation mode for a projector or a tablet, and a PDF with the
  stage, the notes and a cast legend on every page.

## Features

**Songs**

- A song is a single `.markbook` file: cast, pages, notes, settings and background images.
- The start screen offers a _continue_ card for the last song, a recent list with page and
  cast counts, a filter for long lists, and an example song to try things out.
- `.markbook` files open in Markbook on double-click, or by dropping them on the window.

**Editor**

- Page thumbnails to reorder by dragging, with a menu to insert, duplicate, rename, set a page
  background or delete.
- Add people by dragging them from the cast tab. Move them with the mouse or the arrow keys;
  alignment guides appear while dragging, and they can snap to a grid.
- **Formation tools** for a multiple selection: align in a row or a column, distribute evenly,
  or place them in a shape (circle, arc, diagonal, V, block, staggered rows) keeping their order.
- **Annotations:** text, arrows, lines, rectangles and ellipses, with colour, width, dashes,
  curves, fill and order.
- **Previous page and travel paths:** ghost markers show where everyone stood before, and
  dashed paths join both spots. A path can be curved by dragging its middle handle, for
  example to go around someone, and turned into editable arrows for the PDF.
- Zoom up to ×3 towards the pointer, undo and redo, and copy and paste between pages.

**Cast**

- Name, initials (1–3 letters), colour and whether the person is on new pages by default.
- Warnings for colours that are hard to tell apart and for repeated initials.
- A **people library** shared between songs: save the whole cast, add people from it, import a
  CSV (`name,initials,color`) or copy the cast of another song.

**Stage**

- Background colour, built-in templates (stage with marks, stage with a grid) or an image
  (PNG, JPG, SVG) stored inside the song. Each page can have its own background.
- Grid, audience label, and marker size and style.

**Output**

- **PDF** in 16:9 or A4 landscape: all pages, the current one or a range; notes beside, below
  or hidden; a cast legend on every page, only the first or none; an ink-saving mode with a
  white background; a header with the title and page number; and, optionally, the travel
  paths from the previous page. The stage gets as much room
  as possible: long notes and large casts make the text smaller, never the picture.
- **PNG images**, one per page, in a folder.
- **Presentation mode** (<kbd>F5</kbd>): full screen, with the same animated transitions as
  the editor.

**Manual**

- A user guide (in Spanish) opens with <kbd>F1</kbd> in its own window, to keep beside the
  app while working.

| Travel paths                                                                                               | PDF export                                                                                 |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![Page 3 with the previous page as ghosts and the travel paths, one of them curved](docs/images/paths.png) | ![The PDF export dialog with its options and the page preview](docs/images/export-pdf.png) |

## Tech stack

| Layer   | Choice                                                                                  |
| ------- | --------------------------------------------------------------------------------------- |
| Shell   | Electron 45, built with electron-vite 6 and packaged with electron-builder (NSIS)       |
| UI      | React 19 + TypeScript 6, Tailwind CSS 4 with design tokens, Inter variable font, Lucide |
| Canvas  | Konva 10 through react-konva, on a fixed 1920 × 1080 logical stage                      |
| State   | Zustand 5, with zundo for undo and redo                                                 |
| Data    | Zod 4 schemas for every file on disk, with versioned migrations                         |
| PDF     | pdf-lib, with the stage rendered as an image and the text drawn as vectors              |
| Manual  | Markdown rendered with marked, bundled with the app                                     |
| Quality | Vitest, Playwright for Electron, ESLint (type-aware), Prettier                          |

## Architecture

```
┌──────────────────────── main process (Node) ─────────────────────────┐
│ ipc.ts      one handler per API call, Zod-validated inputs           │
│ files/      song files · recent list · people library · recovery     │
│ menu.ts     native menu, sent to the renderer as commands            │
└───────────────▲──────────────────────────────────────────────────────┘
                │ contextBridge: window.markbook (typed MarkbookApi)
┌───────────────┴──────── renderer (sandboxed, no Node) ───────────────┐
│ store/       song (with undo), file, UI, dialogs, library            │
│ canvas/      Konva stage: backdrop, annotations, markers, controls   │
│ views/       Welcome, Editor, Cast and Settings                      │
│ export/      PDF and PNG rendering                                   │
└──────────────────────────────────────────────────────────────────────┘
       src/shared: model, schemas and pure operations used by both
```

- **Process split.** The renderer runs sandboxed with context isolation and has no Node
  access. All file I/O happens in the main process behind a small, typed IPC surface
  (`src/shared/ipc.ts`), and every value that crosses it is validated.
- **Pure core.** Every change to a song is a pure function in `src/shared/ops` (pages, people,
  markers, annotations, formations, travel paths, settings). The PDF page layout is pure
  geometry in `src/shared/export/layout.ts`. They have unit tests and no DOM or Electron
  dependencies.
- **One logical stage.** Positions are stored in a fixed 1920 × 1080 space. The editor, the
  thumbnails, the presentation and the exports only scale it, so a song looks the same
  everywhere.
- **State and undo.** The song store wraps every operation in one undo step. Consecutive edits
  of the same kind (dragging, typing a note) are merged, so undo goes back one gesture at a
  time.
- **Canvas layers.** The stage has four Konva layers: background, annotations (and live travel
  paths), markers, and controls (selection, handles, guides). Changing page animates markers
  between their old and new positions.

## Song format

A `.markbook` file is UTF-8 JSON that stays readable without the app:

```
{
  "schemaVersion": 1,
  "title", "people", "defaultPersonIds",   the cast and who is on new pages
  "settings": { … },                       stage background, grid, marker style
  "assets": [ … ],                         background images, embedded as data URLs
  "pages": [ { "markers", "annotations", "notes", "background" }, … ]
}
```

The user data folder also holds `recent.json` (recent songs), `library.json` (the people
library) and `recovery/autosave.json` (unsaved work).

How the data stays safe:

- **Atomic writes.** Each save writes a temporary file and renames it over the old one, so a
  crash mid-save never leaves a half-written song.
- **Recovery.** Every 30 s the unsaved changes are copied to the recovery file. If the app
  closes without saving, it offers to restore them on the next start.
- **Validation and migrations.** Files are checked against the schema when opened. Older
  versions are upgraded step by step, and files from a newer version are refused with a clear
  message instead of being damaged.
- **Unsaved changes.** Closing the window, the song or opening another one asks first when
  there are unsaved changes.

## Getting started

Requirements: Windows 10 or 11, and Node.js 22.12 or later (developed with Node 24) with npm.

```bash
npm install
npm run dev          # app with hot reload
```

| Script                  | What it does                                                            |
| ----------------------- | ----------------------------------------------------------------------- |
| `npm run dev`           | Run in development mode                                                 |
| `npm test`              | Run the unit tests (Vitest)                                             |
| `npm run test:e2e`      | Build, then run the end-to-end tests against Electron (Playwright)      |
| `npm run test:perf`     | Performance benchmark (30 people, 20 pages), results in `test-results/` |
| `npm run test:packaged` | Start the packaged app from `release/` (after `npm run dist`)           |
| `npm run typecheck`     | Type-check the main, renderer and test projects                         |
| `npm run lint`          | ESLint                                                                  |
| `npm run format`        | Prettier                                                                |
| `npm run build`         | Build main, preload and renderer into `out/`                            |
| `npm run dist`          | Build the installer for the current platform into `release/`            |
| `npm run dist:dir`      | Build an unpacked app into `release/` (quick packaging check)           |
| `npm run icon`          | Regenerate the icons and installer images in `build/`                   |
| `npm run docs:images`   | Retake the screenshots in `docs/images/` from the built app             |

Setting `MARKBOOK_USER_DATA=<folder>` runs the app with a separate profile (recent songs,
library, recovery). The tests use it, and it is useful next to a copy you are using.

## Installer and releases

`npm run dist` builds an assisted NSIS installer, `release/Markbook-Setup-<version>.exe`:

- install for the current user or for all users, in a folder of your choice;
- a **Shortcuts** page to choose the desktop and Start menu shortcuts (`build/installer.nsh`);
- a branded sidebar on the welcome and finish pages (generated by `npm run icon`), and an
  option to start Markbook at the end;
- `.markbook` files open in Markbook on double-click. A second launch hands the file to the
  running window;
- uninstalling removes the program, the shortcuts and the file association, but keeps songs
  and settings.

Silent install for scripted setups: `Markbook-Setup-<version>.exe /S /D=C:\Path\To\Markbook`.

Every push to `main` and every pull request runs the CI workflow (`.github/workflows/ci.yml`):
formatting, lint, types, unit and end-to-end tests on Windows.

Releases are built by GitHub Actions (`.github/workflows/release.yml`):

1. Bump `version` in `package.json` and commit.
2. Tag and push: `git tag v0.2.0 && git push origin main v0.2.0`.
3. The workflow checks the tag matches the version, runs the tests, builds the installer on
   `windows-latest`, checks that the packaged app starts, and uploads it to a **draft** release.
4. Review the draft on the Releases page and publish it.

The installer is not code-signed yet, so Windows SmartScreen warns on first run.

## Project layout

```
src/
├── main/                Electron main process
│   ├── index.ts         app lifecycle, single instance, files opened from the OS
│   ├── ipc.ts           API handlers and dialogs
│   ├── menu.ts          native menu
│   ├── window.ts        main window
│   └── files/           song files, recent list, library, recovery, images
├── preload/             contextBridge → window.markbook
├── shared/              model, schemas, pure operations, PDF layout, i18n (es.ts)
└── renderer/
    ├── canvas/          Konva stage, markers, annotations, page transitions
    ├── components/      top bar, toolbar, panels, dialogs
    ├── views/           Welcome, Editor, Cast, Settings
    ├── store/           Zustand stores
    ├── export/          PDF and PNG
    └── hooks/           shortcuts, autosave and close handling
tests/
├── unit/                Vitest
├── e2e/                 Playwright + Electron
├── packaged/            smoke test of the installed build
└── docs/                screenshots for the docs
docs/                    user manual (Spanish) and screenshots
scripts/                 icon and installer-image generator
build/                   installer resources: icons, sidebar, NSIS additions
.github/workflows/       CI and release workflows
```

See `SPEC.md` (Spanish) for the full specification and `DECISIONS.md` for the decisions taken
along the way.

## Testing

Unit tests (Vitest) cover the pure logic and the file layer:

- pages: new, duplicate, reorder, delete, backgrounds;
- people and the default cast, initials, colour warnings, CSV import, the library;
- markers, formations (align, distribute) and travel paths with their curves;
- annotations, copy and paste;
- song files: schema validation, migrations, atomic saves, recent list and recovery;
- the PDF page layout.

End-to-end tests (Playwright for Electron) drive the built app in a temporary profile at a
fixed 1440 × 900 size: files and recovery, the editor, annotations and backgrounds, the cast,
exports and the presentation. A smoke test starts the packaged app after each release build.

## Licence

© 2026 Miquel Ginés Borràs. Private project. All rights reserved.
