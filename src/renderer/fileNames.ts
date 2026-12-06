import { SONG_FILE_EXTENSION } from '@shared/model/constants';

export function hasSongFileName(name: string): boolean {
  return name.toLowerCase().endsWith(`.${SONG_FILE_EXTENSION}`);
}
