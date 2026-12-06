import { access } from 'node:fs/promises';
import { join } from 'node:path';
import type { RecentFile } from '@shared/ipc';
import { readJsonOr, writeFileAtomic } from './fsUtils';

export const MAX_RECENT = 10;

export type RecentEntry = Omit<RecentFile, 'exists'>;

function samePath(a: string, b: string): boolean {
  // Windows and macOS file systems are case-insensitive by default.
  return process.platform === 'linux' ? a === b : a.toLowerCase() === b.toLowerCase();
}

/** Puts `entry` first, removing older entries for the same path, keeping at most `max`. */
export function addRecentEntry(
  list: readonly RecentEntry[],
  entry: RecentEntry,
  max = MAX_RECENT,
): RecentEntry[] {
  return [entry, ...list.filter((e) => !samePath(e.path, entry.path))].slice(0, max);
}

export function removeRecentEntry(list: readonly RecentEntry[], path: string): RecentEntry[] {
  return list.filter((e) => !samePath(e.path, path));
}

const isCount = (v: unknown): boolean => v === undefined || (typeof v === 'number' && v >= 0);

function isEntry(value: unknown): value is RecentEntry {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v['path'] === 'string' &&
    typeof v['title'] === 'string' &&
    typeof v['openedAt'] === 'string' &&
    isCount(v['pageCount']) &&
    isCount(v['peopleCount'])
  );
}

/** Recent files list stored as JSON in the user data folder. */
export class RecentFiles {
  private readonly file: string;

  constructor(userDataDir: string) {
    this.file = join(userDataDir, 'recent.json');
  }

  private async load(): Promise<RecentEntry[]> {
    const data = await readJsonOr(this.file, []);
    return Array.isArray(data) ? data.filter(isEntry) : [];
  }

  private async store(list: RecentEntry[]): Promise<void> {
    await writeFileAtomic(this.file, JSON.stringify(list, null, 2));
  }

  async list(): Promise<RecentFile[]> {
    const entries = await this.load();
    return Promise.all(
      entries.map(async (e) => ({
        ...e,
        exists: await access(e.path).then(
          () => true,
          () => false,
        ),
      })),
    );
  }

  async add(path: string, song: { title: string; pageCount: number; peopleCount: number }): Promise<void> {
    await this.store(
      addRecentEntry(await this.load(), {
        path,
        title: song.title,
        openedAt: new Date().toISOString(),
        pageCount: song.pageCount,
        peopleCount: song.peopleCount,
      }),
    );
  }

  async remove(path: string): Promise<void> {
    await this.store(removeRecentEntry(await this.load(), path));
  }
}
