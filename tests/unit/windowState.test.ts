import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadWindowState, restorableBounds, saveWindowState } from '../../src/main/windowState';

const MIN = { width: 1024, height: 640 };
const main = { x: 0, y: 0, width: 1920, height: 1040 };
const right = { x: 1920, y: 0, width: 2560, height: 1400 };
const state = { x: 100, y: 50, width: 1400, height: 900, maximized: false };

describe('window state', () => {
  it('is saved and loaded from the user data folder', () => {
    const dir = mkdtempSync(join(tmpdir(), 'markbook-window-'));
    expect(loadWindowState(dir)).toBeNull();
    saveWindowState(dir, { ...state, maximized: true });
    expect(loadWindowState(dir)).toEqual({ ...state, maximized: true });
    writeFileSync(join(dir, 'window-state.json'), '{"x":"oops"}');
    expect(loadWindowState(dir)).toBeNull();
  });

  it('reuses bounds that are still on a screen', () => {
    expect(restorableBounds(null, [main], MIN)).toBeNull();
    expect(restorableBounds(state, [main], MIN)).toEqual({ x: 100, y: 50, width: 1400, height: 900 });
    // On the second screen.
    const second = { ...state, x: 2200, y: 100 };
    expect(restorableBounds(second, [main, right], MIN)).toMatchObject({ x: 2200, y: 100 });
  });

  it('forgets bounds on a screen that is gone, or with the title bar out of reach', () => {
    expect(restorableBounds({ ...state, x: 2200 }, [main], MIN)).toBeNull();
    expect(restorableBounds({ ...state, y: -800 }, [main], MIN)).toBeNull();
    expect(restorableBounds({ ...state, x: 1850 }, [main], MIN)).toBeNull();
  });

  it('keeps the size between the minimum and the screen', () => {
    expect(restorableBounds({ ...state, width: 4000, height: 3000 }, [main], MIN)).toMatchObject({
      width: 1920,
      height: 1040,
    });
    expect(restorableBounds({ ...state, width: 500, height: 300 }, [main], MIN)).toMatchObject({
      width: 1024,
      height: 640,
    });
  });
});
