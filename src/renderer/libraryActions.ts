import type { Person } from '@shared/model/types';
import { type ImportResult, parsePeopleCsv } from '@shared/ops/library';
import { format, t } from './i18n';
import { showMessage } from './store/dialogStore';
import { useLibraryStore } from './store/libraryStore';
import { useSongStore } from './store/songStore';

function fileName(path: string): string {
  return path.split(/[\\/]/u).pop() ?? path;
}

async function reportImport(result: Pick<ImportResult, 'added' | 'skipped'>): Promise<void> {
  const m = t.library.imported;
  const added = result.added.length;
  const parts = [
    added === 0 ? m.none : added === 1 ? m.one : format(m.some, { added }),
    ...(added > 0 && result.skipped > 0 ? [format(m.skipped, { count: result.skipped })] : []),
  ];
  await showMessage({ title: m.title, message: parts.join(' '), okLabel: t.files.ok });
}

/** Adds a library person to the song's cast (keeping their id and colour). */
export function addFromLibrary(person: Person): void {
  useSongStore.getState().importPeople([person]);
}

/** Saves the whole cast of the open song to the library. */
export async function saveCastToLibrary(): Promise<void> {
  const { song } = useSongStore.getState();
  await useLibraryStore.getState().save(song.people, song.title);
}

/** "Importar personas desde CSV…": `nombre,iniciales,color` per line. */
export async function importPeopleFromCsv(): Promise<void> {
  const picked = await window.markbook.pickCsv();
  if (picked.status === 'cancelled') return;
  const e = t.library.csvError;
  if (picked.status === 'error') {
    await showMessage({
      title: e.title,
      message: format(e.unreadable, { file: fileName(picked.path) }),
      ...(picked.details ? { details: picked.details } : {}),
      okLabel: t.files.ok,
    });
    return;
  }
  const rows = parsePeopleCsv(picked.text);
  if (rows.length === 0) {
    await showMessage({
      title: e.title,
      message: format(e.empty, { file: fileName(picked.path) }),
      okLabel: t.files.ok,
    });
    return;
  }
  await reportImport(useSongStore.getState().importPeople(rows));
}

/** "Copiar reparto de otra canción…": adds the people of another .markbook file. */
export async function copyCastFromSong(): Promise<void> {
  const picked = await window.markbook.pickSongForCast();
  if (picked.status === 'cancelled') return;
  if (picked.status === 'error') {
    const messages = t.files.openError;
    await showMessage({
      title: messages.title,
      message: format(messages[picked.error.code], { file: fileName(picked.path) }),
      ...(picked.error.details ? { details: picked.error.details } : {}),
      okLabel: t.files.ok,
    });
    return;
  }
  await reportImport(useSongStore.getState().importPeople(picked.song.people));
}
