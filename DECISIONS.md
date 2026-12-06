# Decisions

Decisions not covered by `SPEC.md`, or open questions from the spec that have been settled.

## Open questions from the spec (confirmed 2026-12-06)

1. **New page** duplicates the current page's positions. "New page with default cast in a row" is an alternative action.
2. **One file per song** (`.coreo`). No multi-song "project" container.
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
- **Typed IPC**: `src/shared/ipc.ts` defines one `IpcContract` (channel → args/result). Main registers handlers through a typed `handle()`, preload exposes `window.coreo: CoreoApi`.
- **Two stores**: `songStore` (document, will get zundo undo/redo in phase 2) and `uiStore` (view, tool, sidebar, ghost, zoom; never undone).
- **Demo song on start-up**: until opening files exists (phase 3), the app starts with a deterministic demo song based on the mockups (`src/shared/fixtures/demoSong.ts`).
- **Initials generation** skips Spanish name particles (`de`, `del`, `la`, `y`…): "María de la O" → "MO". Accents are kept ("Álvaro" → "Á").
- **Text colour on markers** uses the WCAG contrast ratio to pick white or black.
- **Thumbnails** are live, non-interactive Konva stages with markers drawn as plain dots (initials are unreadable at that size). May switch to cached images if performance requires it.
- **Fonts**: Inter is bundled with `@fontsource-variable/inter` and loaded before the first render, because Konva measures canvas text when it draws.
- **Person palette**: the 20 colours from mockup 05, in `PERSON_PALETTE`.
- **Sidebar toggle** already works in phase 1 (button only; the Ctrl+B shortcut and remembering the state come in phase 2).
