import { join } from 'node:path';
import type { LibraryPerson } from '@shared/ops/library';
import { libraryFileSchema } from '@shared/schema/song';
import { readJsonOr, writeFileAtomic } from './fsUtils';

/** The global people library, stored as `library.json` in the user data folder. */
export class LibraryStore {
  private readonly file: string;

  constructor(userDataDir: string) {
    this.file = join(userDataDir, 'library.json');
  }

  /** The saved people; an unreadable or invalid file counts as an empty library. */
  async read(): Promise<LibraryPerson[]> {
    const parsed = libraryFileSchema.safeParse(await readJsonOr(this.file, null));
    return parsed.success ? parsed.data.people : [];
  }

  async write(people: readonly LibraryPerson[]): Promise<void> {
    await writeFileAtomic(this.file, JSON.stringify({ version: 1, people }, null, 2));
  }
}
