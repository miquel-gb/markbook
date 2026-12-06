import { readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { RecoverySnapshot } from '@shared/ipc';
import { parseSongData } from '@shared/schema/songFile';
import { writeFileAtomic } from './fsUtils';

/**
 * Crash-recovery copy of unsaved work. A single slot: the app edits one song at a time.
 * Stored as { savedAt, path, song } JSON in <userData>/recovery/autosave.json.
 */
export class RecoveryStore {
  private readonly file: string;

  constructor(userDataDir: string) {
    this.file = join(userDataDir, 'recovery', 'autosave.json');
  }

  async write(snapshot: RecoverySnapshot): Promise<void> {
    await writeFileAtomic(this.file, JSON.stringify(snapshot));
  }

  /** Returns the snapshot if one exists and is valid; invalid snapshots are deleted. */
  async read(): Promise<RecoverySnapshot | null> {
    let raw: unknown;
    try {
      raw = JSON.parse(await readFile(this.file, 'utf8'));
    } catch {
      await this.clear();
      return null;
    }
    const data = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const parsed = parseSongData(data['song']);
    const path = data['path'];
    const savedAt = data['savedAt'];
    if (!parsed.ok || (path !== null && typeof path !== 'string') || typeof savedAt !== 'string') {
      await this.clear();
      return null;
    }
    return { song: parsed.song, path, savedAt };
  }

  async clear(): Promise<void> {
    await rm(this.file, { force: true });
  }
}
