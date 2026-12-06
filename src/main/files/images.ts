import { readFile, stat } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { IMAGE_MIME_TYPES, MAX_IMAGE_BYTES } from '@shared/backgrounds';
import type { ImageErrorCode } from '@shared/ipc';
import type { Asset } from '@shared/model/types';
import { errorMessage } from './fsUtils';

export type ReadImageResult =
  { ok: true; image: Omit<Asset, 'id'> } | { ok: false; error: { code: ImageErrorCode; details?: string } };

/** Checks that the bytes really are the image type the extension says. */
function looksLike(mime: string, data: Buffer): boolean {
  if (mime === 'image/png') return data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/jpeg') return data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff;
  if (mime === 'image/svg+xml') return /<svg[\s>]/iu.test(data.subarray(0, 4096).toString('utf8'));
  return false;
}

/** Reads a PNG/JPG/SVG file to embed it in a song. */
export async function readImageFile(path: string): Promise<ReadImageResult> {
  const ext = extname(path).slice(1).toLowerCase();
  const mime = IMAGE_MIME_TYPES[ext];
  if (!mime) return { ok: false, error: { code: 'unsupportedImage' } };
  try {
    const info = await stat(path);
    if (info.size > MAX_IMAGE_BYTES) return { ok: false, error: { code: 'imageTooLarge' } };
    const data = await readFile(path);
    if (!looksLike(mime, data)) return { ok: false, error: { code: 'unsupportedImage' } };
    return {
      ok: true,
      image: { mime, name: basename(path, extname(path)), dataBase64: data.toString('base64') },
    };
  } catch (err) {
    return { ok: false, error: { code: 'readFailed', details: errorMessage(err) } };
  }
}
