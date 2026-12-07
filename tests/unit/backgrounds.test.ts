import { writeFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  createTemplateAsset,
  fitImageRect,
  templateAssetId,
  templateBackground,
  templateOfAsset,
} from '@shared/backgrounds';
import type { Asset } from '@shared/model/types';
import { pruneAssets, setPageBackground, setSongBackground, updateSettings } from '@shared/ops/settings';
import { readImageFile } from '../../src/main/files/images';
import { makeSong } from './fixtures';

const png: Asset = { id: 'img1', mime: 'image/png', name: 'plano', dataBase64: 'AAAA' };

describe('song and page backgrounds', () => {
  it('embeds an uploaded image once and drops it when no longer used', () => {
    let song = setSongBackground(
      makeSong(),
      { kind: 'image', assetId: 'img1', fit: 'contain', opacity: 1 },
      png,
    );
    expect(song.assets).toEqual([png]);

    // The same image again (new id, same data) reuses the embedded copy.
    song = setPageBackground(
      song,
      'pg2',
      { kind: 'image', assetId: 'img2', fit: 'cover', opacity: 0.5 },
      {
        ...png,
        id: 'img2',
      },
    );
    expect(song.assets).toHaveLength(1);
    expect(song.pages[1]?.backgroundOverride).toMatchObject({ assetId: 'img1', fit: 'cover' });

    song = setSongBackground(song, { kind: 'color', color: '#000000' });
    expect(song.assets).toHaveLength(1); // still used by page 2
    song = setPageBackground(song, 'pg2', null);
    expect(song.pages[1]).not.toHaveProperty('backgroundOverride');
    expect(song.assets).toEqual([]);
  });

  it('returns the same song when the background does not change', () => {
    const song = makeSong();
    expect(setSongBackground(song, { ...song.settings.background })).toBe(song);
    expect(setPageBackground(song, 'pg1', null)).toBe(song);
    expect(pruneAssets(song)).toBe(song);
  });

  it('uses built-in templates as fixed-id SVG assets', () => {
    const { background, asset } = templateBackground('stageMarks', 'Escenario');
    expect(asset.id).toBe(templateAssetId('stageMarks'));
    expect(templateOfAsset(asset.id)).toBe('stageMarks');
    expect(atob(asset.dataBase64)).toMatch(/^<svg /u);
    const song = setSongBackground(makeSong(), background, asset);
    expect(setSongBackground(song, background, createTemplateAsset('stageMarks', 'Otra'))).toBe(song);
  });
});

describe('settings', () => {
  it('updates fields and removes an empty front label', () => {
    const song = updateSettings(makeSong(), { showGrid: true, gridSize: 60 });
    expect(song.settings).toMatchObject({ showGrid: true, gridSize: 60 });
    const withLabel = updateSettings(song, { stageFrontLabel: 'PÚBLICO' });
    expect(updateSettings(withLabel, { stageFrontLabel: '  ' }).settings).not.toHaveProperty(
      'stageFrontLabel',
    );
    expect(updateSettings(song, { showGrid: true })).toBe(song);
  });
});

describe('fitImageRect', () => {
  it('contains, covers or stretches an image on the 1920×1080 stage', () => {
    expect(fitImageRect(1000, 1000, 'contain')).toEqual({ x: 420, y: 0, width: 1080, height: 1080 });
    expect(fitImageRect(1000, 1000, 'cover')).toEqual({ x: 0, y: -420, width: 1920, height: 1920 });
    expect(fitImageRect(1000, 1000, 'stretch')).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(fitImageRect(0, 0, 'contain')).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });
});

describe('reading background images', () => {
  const dir = mkdtempSync(join(tmpdir(), 'markbook-img-'));

  it('accepts real PNG and SVG files', async () => {
    const pngPath = join(dir, 'plano.png');
    writeFileSync(pngPath, Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]));
    expect(await readImageFile(pngPath)).toMatchObject({
      ok: true,
      image: { mime: 'image/png', name: 'plano' },
    });
    const svgPath = join(dir, 'escenario.svg');
    writeFileSync(svgPath, '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(await readImageFile(svgPath)).toMatchObject({ ok: true, image: { mime: 'image/svg+xml' } });
  });

  it('rejects other files', async () => {
    const fake = join(dir, 'fake.png');
    writeFileSync(fake, 'not a png');
    expect(await readImageFile(fake)).toMatchObject({ ok: false, error: { code: 'unsupportedImage' } });
    expect(await readImageFile(join(dir, 'doc.pdf'))).toMatchObject({
      ok: false,
      error: { code: 'unsupportedImage' },
    });
    expect(await readImageFile(join(dir, 'missing.png'))).toMatchObject({
      ok: false,
      error: { code: 'readFailed' },
    });
  });
});
