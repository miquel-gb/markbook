import { useEffect, useState } from 'react';
import { assetDataUrl } from '@shared/backgrounds';
import type { Asset } from '@shared/model/types';

/** Decoded images by asset (assets are immutable, so the object is a safe key). */
const cache = new WeakMap<Asset, Promise<HTMLImageElement>>();
const loaded = new WeakMap<Asset, HTMLImageElement>();

function load(asset: Asset): Promise<HTMLImageElement> {
  let promise = cache.get(asset);
  if (!promise) {
    promise = new Promise((resolve, reject) => {
      const img = new window.Image();
      img.onload = () => {
        loaded.set(asset, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error(`Cannot decode image ${asset.name}`));
      img.src = assetDataUrl(asset);
    });
    cache.set(asset, promise);
  }
  return promise;
}

/** Natural size of an image; SVGs without width/height report 0 and then fill the stage. */
export function imageSize(img: HTMLImageElement): { width: number; height: number } {
  return { width: img.naturalWidth, height: img.naturalHeight };
}

/** The decoded image of an asset, or null while it loads (or if it cannot be decoded). */
export function useAssetImage(asset: Asset | undefined): HTMLImageElement | null {
  const [state, setState] = useState<{ asset: Asset; img: HTMLImageElement } | null>(null);
  useEffect(() => {
    if (!asset || loaded.has(asset)) return;
    let alive = true;
    load(asset)
      .then((img) => alive && setState({ asset, img }))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [asset]);
  if (!asset) return null;
  return loaded.get(asset) ?? (state?.asset === asset ? state.img : null);
}

/** Starts decoding an image ahead of time (e.g. right after picking it). */
export function preloadAsset(asset: Asset): Promise<HTMLImageElement> {
  return load(asset);
}
