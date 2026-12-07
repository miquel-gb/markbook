# Markbook

App de escritorio (Electron + TypeScript + React + Konva) para organizar posiciones de coreografías.

- Lee `SPEC.md` antes de trabajar: es la especificación completa y sigue su sección "Instrucciones para Claude Code".
- Las capturas de cada pantalla están en `docs/mockups/` (tema oscuro, 1440 × 900). Úsalas como referencia visual.
- Trabaja fase a fase (ver "Fases de desarrollo" en `SPEC.md`) y anota en `DECISIONS.md` cualquier decisión que no esté en el spec.

## Language rules

- Code, identifiers, comments, docs (README, DECISIONS.md), commit messages, branch names and PR descriptions: English.
- User-facing UI text: Spanish, loaded from a single i18n file (e.g. src/renderer/i18n/es.ts) with English keys, so it can be translated later.
- Chat with the user: always in Spanish (Spain).
- SPEC.md is written in Spanish; treat it as the source of truth and translate terms to English in code (canción → song, página → page, reparto → cast, persona → person).
