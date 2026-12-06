/**
 * Built-in background templates, so a song does not depend on an image file. They are stored
 * like uploaded images (embedded SVG assets with a fixed id), so files stay self-contained.
 */
import { STAGE_HEIGHT, STAGE_WIDTH } from './model/constants';
import type { Asset, Background, BackgroundFit } from './model/types';

export type BackgroundTemplate = 'stageMarks' | 'grid';

export const BACKGROUND_TEMPLATES: readonly BackgroundTemplate[] = ['stageMarks', 'grid'];

const TEMPLATE_ASSET_PREFIX = 'template-';

export const IMAGE_MIME_TYPES: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  svg: 'image/svg+xml',
};

/** Largest image accepted as a background (it is embedded in the song file). */
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

export const DEFAULT_IMAGE_FIT: BackgroundFit = 'contain';
export const DEFAULT_IMAGE_OPACITY = 1;

const W = STAGE_WIDTH;
const H = STAGE_HEIGHT;

/** Empty stage: outline, centre line and numbered marks along the front edge (0 at centre). */
function stageMarksSvg(): string {
  const parts: string[] = [];
  const margin = 60;
  parts.push(
    `<rect x="${margin}" y="${margin}" width="${W - 2 * margin}" height="${H - 2 * margin}" fill="none" stroke="#3A3F4A" stroke-width="3"/>`,
  );
  parts.push(
    `<line x1="${W / 2}" y1="${margin}" x2="${W / 2}" y2="${H - margin}" stroke="#4A505C" stroke-width="2" stroke-dasharray="14 12"/>`,
  );
  parts.push(
    `<line x1="${margin}" y1="${H / 2}" x2="${W - margin}" y2="${H / 2}" stroke="#2C3038" stroke-width="2" stroke-dasharray="14 12"/>`,
  );
  parts.push(`<circle cx="${W / 2}" cy="${H / 2}" r="10" fill="none" stroke="#5C6370" stroke-width="3"/>`);
  // Marks every 1/16 of the width from the centre, labelled 2, 4, 6, 8 like dance-floor spike marks.
  const step = (W - 2 * margin) / 16;
  for (let i = -8; i <= 8; i++) {
    const x = W / 2 + i * step;
    const major = i % 2 === 0;
    const len = major ? 34 : 18;
    for (const [y0, dir] of [
      [H - margin, -1],
      [margin, 1],
    ] as const) {
      parts.push(
        `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + dir * len}" stroke="#5C6370" stroke-width="${major ? 3 : 2}"/>`,
      );
    }
    // No "0" label: the centre of the front edge is where the audience label goes.
    if (major && i !== 0) {
      parts.push(
        `<text x="${x}" y="${H - margin + 34}" fill="#6B7280" font-family="Inter, Arial, sans-serif" font-size="22" text-anchor="middle">${Math.abs(i)}</text>`,
      );
    }
  }
  return svg(parts);
}

/** Square grid with stronger centre axes. */
function gridSvg(): string {
  const parts: string[] = [];
  const size = 60;
  for (let x = (W / 2) % size; x < W; x += size) {
    parts.push(`<line x1="${x}" y1="0" x2="${x}" y2="${H}" stroke="#1E2128" stroke-width="2"/>`);
  }
  for (let y = (H / 2) % size; y < H; y += size) {
    parts.push(`<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#1E2128" stroke-width="2"/>`);
  }
  parts.push(`<line x1="${W / 2}" y1="0" x2="${W / 2}" y2="${H}" stroke="#3A3F4A" stroke-width="3"/>`);
  parts.push(`<line x1="0" y1="${H / 2}" x2="${W}" y2="${H / 2}" stroke="#3A3F4A" stroke-width="3"/>`);
  return svg(parts);
}

function svg(parts: string[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('')}</svg>`;
}

const TEMPLATE_SVGS: Record<BackgroundTemplate, () => string> = { stageMarks: stageMarksSvg, grid: gridSvg };

export function templateAssetId(template: BackgroundTemplate): string {
  return `${TEMPLATE_ASSET_PREFIX}${template}`;
}

/** Which template an asset id belongs to, if any. */
export function templateOfAsset(assetId: string): BackgroundTemplate | undefined {
  return BACKGROUND_TEMPLATES.find((t) => templateAssetId(t) === assetId);
}

/** The embedded SVG asset of a template (ASCII only, so plain btoa works everywhere). */
export function createTemplateAsset(template: BackgroundTemplate, name: string): Asset {
  return {
    id: templateAssetId(template),
    mime: 'image/svg+xml',
    dataBase64: btoa(TEMPLATE_SVGS[template]()),
    name,
  };
}

/** Background + asset for a template. Templates fill the stage exactly. */
export type ImageBackground = Extract<Background, { kind: 'image' }>;

export function templateBackground(
  template: BackgroundTemplate,
  name: string,
): { background: ImageBackground; asset: Asset } {
  const asset = createTemplateAsset(template, name);
  return { asset, background: { kind: 'image', assetId: asset.id, fit: 'stretch', opacity: 1 } };
}

export function assetDataUrl(asset: Asset): string {
  return `data:${asset.mime};base64,${asset.dataBase64}`;
}

/** Where an image of `imgW`×`imgH` is drawn on the stage for a fit mode. */
export function fitImageRect(
  imgW: number,
  imgH: number,
  fit: BackgroundFit,
): { x: number; y: number; width: number; height: number } {
  if (fit === 'stretch' || imgW <= 0 || imgH <= 0) return { x: 0, y: 0, width: W, height: H };
  const scale = fit === 'contain' ? Math.min(W / imgW, H / imgH) : Math.max(W / imgW, H / imgH);
  const width = imgW * scale;
  const height = imgH * scale;
  return { x: (W - width) / 2, y: (H - height) / 2, width, height };
}
