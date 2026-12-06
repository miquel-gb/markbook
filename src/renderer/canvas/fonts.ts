/** Font family used for text drawn on the Konva canvas (bundled via @fontsource-variable/inter). */
export const CANVAS_FONT = "'Inter Variable', Inter, system-ui, sans-serif";

/**
 * Canvas text is measured when drawn, so the web font must be loaded first or Konva
 * falls back to a system font. Resolves even if loading fails.
 */
export async function loadCanvasFonts(): Promise<void> {
  try {
    await Promise.all([
      document.fonts.load("400 16px 'Inter Variable'"),
      document.fonts.load("700 16px 'Inter Variable'"),
    ]);
  } catch {
    // Fall back to system fonts.
  }
}
