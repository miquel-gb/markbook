import { DEFAULT_IMAGE_FIT, DEFAULT_IMAGE_OPACITY, MAX_IMAGE_BYTES } from '@shared/backgrounds';
import type { Asset, Background } from '@shared/model/types';
import { newId } from '@shared/utils/id';
import { preloadAsset } from './canvas/useAssetImage';
import { format, t } from './i18n';
import { showMessage } from './store/dialogStore';

function fileName(path: string): string {
  return path.split(/[\\/]/u).pop() ?? path;
}

export interface PickedBackground {
  background: Background;
  asset: Asset;
}

/**
 * Asks for an image (native dialog, or the given path) and returns it as an image background.
 * Shows an error and resolves to null if the file cannot be used.
 */
export async function pickBackgroundImage(
  previous?: Background,
  path?: string,
): Promise<PickedBackground | null> {
  const result = await window.markbook.pickImage(path);
  if (result.status === 'cancelled') return null;
  if (result.status === 'error') {
    const m = t.background.imageError;
    await showMessage({
      title: m.title,
      message: format(m[result.error.code], {
        file: fileName(result.path),
        max: Math.round(MAX_IMAGE_BYTES / 1024 / 1024),
      }),
      ...(result.error.details ? { details: result.error.details } : {}),
      okLabel: t.files.ok,
    });
    return null;
  }
  const asset: Asset = { id: newId(), ...result.image };
  await preloadAsset(asset).catch(() => undefined);
  // Keep the fit and opacity the user had chosen for the previous image.
  const keep = previous?.kind === 'image' && previous.fit !== 'stretch' ? previous : undefined;
  return {
    asset,
    background: {
      kind: 'image',
      assetId: asset.id,
      fit: keep?.fit ?? DEFAULT_IMAGE_FIT,
      opacity: keep?.opacity ?? DEFAULT_IMAGE_OPACITY,
    },
  };
}
