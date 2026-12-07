import { create } from 'zustand';
import type { Person, Song } from '@shared/model/types';
import {
  type LibraryPerson,
  recordSongInLibrary,
  removeFromLibrary,
  saveToLibrary,
} from '@shared/ops/library';

interface LibraryState {
  people: LibraryPerson[];
  load: () => Promise<void>;
  /** Adds or updates people (remembering the song they come from). */
  save: (people: readonly Person[], songTitle?: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** After saving a song: remember it for the library people in its cast. */
  recordSong: (song: Song) => Promise<void>;
}

/** The global people library, kept in sync with `library.json` through the main process. */
export const useLibraryStore = create<LibraryState>()((set, get) => {
  const persist = async (people: LibraryPerson[]): Promise<void> => {
    if (people === get().people) return;
    set({ people });
    await window.markbook.writeLibrary(people);
  };
  return {
    people: [],
    load: async () => set({ people: await window.markbook.readLibrary() }),
    save: (people, songTitle) => persist(saveToLibrary(get().people, people, songTitle)),
    remove: (id) => persist(removeFromLibrary(get().people, id)),
    recordSong: (song) => persist(recordSongInLibrary(get().people, song)),
  };
});
