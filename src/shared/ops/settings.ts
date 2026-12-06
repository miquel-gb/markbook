import type { Asset, Background, ID, Song, SongSettings } from '../model/types';
import { updatePage } from './pages';

export type SettingsPatch = Partial<Omit<SongSettings, 'background'>>;

/** Changes song settings (not the background). An empty front label removes it. */
export function updateSettings(song: Song, patch: SettingsPatch): Song {
  const settings: SongSettings = { ...song.settings, ...patch };
  if (patch.stageFrontLabel !== undefined && !patch.stageFrontLabel.trim()) delete settings.stageFrontLabel;
  const same = (Object.keys(settings) as (keyof SongSettings)[]).every(
    (k) => settings[k] === song.settings[k],
  );
  return same && Object.keys(settings).length === Object.keys(song.settings).length
    ? song
    : { ...song, settings };
}

/** Asset ids referenced by the song or any page background. */
export function usedAssetIds(song: Song): Set<ID> {
  const ids = new Set<ID>();
  const visit = (bg: Background | undefined): void => {
    if (bg?.kind === 'image') ids.add(bg.assetId);
  };
  visit(song.settings.background);
  for (const page of song.pages) visit(page.backgroundOverride);
  return ids;
}

/** Drops embedded images no longer used by any background (keeps files small). */
export function pruneAssets(song: Song): Song {
  const used = usedAssetIds(song);
  const assets = song.assets.filter((a) => used.has(a.id));
  return assets.length === song.assets.length ? song : { ...song, assets };
}

/**
 * Adds an asset unless the song already has it (same id, or same image data).
 * Returns the song and the id to reference.
 */
export function addAsset(song: Song, asset: Asset): { song: Song; assetId: ID } {
  const existing = song.assets.find(
    (a) => a.id === asset.id || (a.mime === asset.mime && a.dataBase64 === asset.dataBase64),
  );
  if (existing) return { song, assetId: existing.id };
  return { song: { ...song, assets: [...song.assets, asset] }, assetId: asset.id };
}

function withAsset(
  song: Song,
  background: Background,
  asset: Asset | undefined,
): { song: Song; bg: Background } {
  if (!asset || background.kind !== 'image') return { song, bg: background };
  const added = addAsset(song, asset);
  return { song: added.song, bg: { ...background, assetId: added.assetId } };
}

function sameBackground(a: Background | undefined, b: Background | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Sets the song background, embedding `asset` if given (referenced by the image background). */
export function setSongBackground(song: Song, background: Background, asset?: Asset): Song {
  const { song: withImage, bg } = withAsset(song, background, asset);
  if (sameBackground(song.settings.background, bg) && withImage === song) return song;
  return pruneAssets({ ...withImage, settings: { ...withImage.settings, background: bg } });
}

/** Sets a page's own background; null makes the page use the song background again. */
export function setPageBackground(
  song: Song,
  pageId: ID,
  background: Background | null,
  asset?: Asset,
): Song {
  let next = song;
  let bg: Background | null = background;
  if (background) ({ song: next, bg } = withAsset(song, background, asset));
  const updated = updatePage(next, pageId, (page) => {
    if (sameBackground(page.backgroundOverride, bg ?? undefined)) return page;
    const { backgroundOverride: _old, ...rest } = page;
    return bg ? { ...rest, backgroundOverride: bg } : rest;
  });
  return updated === song ? song : pruneAssets(updated);
}
