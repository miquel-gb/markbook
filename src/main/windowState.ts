import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { writeFileAtomicSync } from './files/fsUtils';

/**
 * Size and position of the main window, remembered between runs in
 * <userData>/window-state.json. Bounds are the "normal" (not maximised) ones.
 */
export interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  maximized: boolean;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const stateSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  maximized: z.boolean(),
});

/** How much of the window (its top strip, with the title bar) must be on a screen to reuse it. */
const VISIBLE = { width: 160, height: 40 };

const fileIn = (userDataDir: string): string => join(userDataDir, 'window-state.json');

export function loadWindowState(userDataDir: string): WindowState | null {
  try {
    const parsed = stateSchema.safeParse(JSON.parse(readFileSync(fileIn(userDataDir), 'utf8')));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Saves synchronously: it runs while the window closes, right before the app may quit. */
export function saveWindowState(userDataDir: string, state: WindowState): void {
  try {
    writeFileAtomicSync(fileIn(userDataDir), JSON.stringify(state));
  } catch {
    // Not worth bothering the user: the next run opens at the default size.
  }
}

/**
 * The saved bounds, if the window would still be reachable: its title bar must overlap one of
 * the screens' work areas (a screen may have been unplugged or the layout changed). The size is
 * kept within `min` and that screen's work area.
 */
export function restorableBounds(
  state: WindowState | null,
  workAreas: readonly Rect[],
  min: { width: number; height: number },
): Rect | null {
  if (!state) return null;
  const titleBar = { x: state.x, y: state.y, width: state.width, height: VISIBLE.height };
  const area = workAreas.find((a) => {
    const w = Math.min(titleBar.x + titleBar.width, a.x + a.width) - Math.max(titleBar.x, a.x);
    const h = Math.min(titleBar.y + titleBar.height, a.y + a.height) - Math.max(titleBar.y, a.y);
    return w >= Math.min(VISIBLE.width, titleBar.width) && h >= VISIBLE.height;
  });
  if (!area) return null;
  const width = Math.max(min.width, Math.min(state.width, area.width));
  const height = Math.max(min.height, Math.min(state.height, area.height));
  // The title bar must not start above the screen, where it could not be dragged.
  const y = Math.max(area.y, state.y);
  return { x: state.x, y, width, height };
}
