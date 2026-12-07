# Markbook

Desktop app (Electron + TypeScript + React + Konva) to plan dancer positions for choreographies, page by page. See `SPEC.md` (Spanish) for the full specification and `DECISIONS.md` for decisions taken along the way.

## Requirements

- Node.js 22.12+ (developed with Node 24)

## Scripts

| Command                 | What it does                                                                     |
| ----------------------- | -------------------------------------------------------------------------------- |
| `npm install`           | Install dependencies (the Electron binary downloads on first use)                |
| `npm run dev`           | Start the app with hot reload                                                    |
| `npm run build`         | Build main, preload and renderer into `out/`                                     |
| `npm run lint`          | ESLint (type-aware)                                                              |
| `npm run typecheck`     | TypeScript, node and web projects                                                |
| `npm test`              | Unit tests (Vitest)                                                              |
| `npm run test:e2e`      | Build, then run Playwright end-to-end tests against Electron                     |
| `npm run format`        | Prettier                                                                         |
| `npm run test:perf`     | Performance benchmark (30 people, 20 pages); results in `test-results/perf.json` |
| `npm run dist`          | Build the installer for the current platform into `release/`                     |
| `npm run dist:dir`      | Build an unpacked app into `release/` (quick packaging check)                    |
| `npm run icon`          | Regenerate `build/icon.png`                                                      |
| `npm run test:packaged` | Start the packaged app from `release/` (after `npm run dist`)                    |

## CI and releases

- **CI** (`.github/workflows/ci.yml`): every push to `main` and every pull request runs formatting, lint, types, unit and e2e tests on Windows.
- **Release** (`.github/workflows/release.yml`): bump `version` in `package.json`, commit, then push a matching tag (`git tag v0.2.0 && git push origin v0.2.0`). It builds the Windows installer, checks that the packaged app starts and attaches the installer to a **draft** GitHub release, to publish by hand.

The user manual (Spanish) is [docs/MANUAL.md](docs/MANUAL.md); the app shows it with F1.

## Layout

```
src/shared/    model types, constants, pure operations, utils (tested with Vitest)
src/main/      Electron main process: window, IPC handlers, files
src/preload/   typed `window.markbook` API exposed to the renderer
src/renderer/  React UI: components, Konva canvas, stores, i18n (es.ts)
tests/unit/    Vitest
tests/e2e/     Playwright + Electron
```

All stage coordinates use a fixed logical 1920 × 1080 space; scaling only happens in the view.
