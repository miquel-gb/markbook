import { type ReactNode, useMemo } from 'react';
import { ImageIcon, Upload } from 'lucide-react';
import {
  assetDataUrl,
  type BackgroundTemplate,
  createTemplateAsset,
  templateBackground,
  templateOfAsset,
} from '@shared/backgrounds';
import { DEFAULT_BACKGROUND_COLOR } from '@shared/model/constants';
import type { Asset, Background, BackgroundFit } from '@shared/model/types';
import { pickBackgroundImage } from '../backgroundActions';
import { t } from '../i18n';

const FITS: ReadonlyArray<{ id: BackgroundFit; label: string }> = [
  { id: 'contain', label: t.background.fitContain },
  { id: 'cover', label: t.background.fitCover },
  { id: 'stretch', label: t.background.fitStretch },
];

export interface BackgroundEditorProps {
  value: Background;
  assets: readonly Asset[];
  /** `asset` is the image to embed when the background uses a new one. */
  onChange: (background: Background, asset?: Asset) => void;
}

type Choice = 'black' | 'color' | BackgroundTemplate | 'image';

function choiceOf(bg: Background): Choice {
  if (bg.kind === 'color') return bg.color.toUpperCase() === DEFAULT_BACKGROUND_COLOR ? 'black' : 'color';
  return templateOfAsset(bg.assetId) ?? 'image';
}

/** Background picker: black, colour, built-in templates or an uploaded image (fit, opacity). */
export function BackgroundEditor({ value, assets, onChange }: BackgroundEditorProps) {
  const choice = choiceOf(value);
  const image = value.kind === 'image' ? assets.find((a) => a.id === value.assetId) : undefined;
  const templates = useMemo(
    () => ({
      stageMarks: assetDataUrl(createTemplateAsset('stageMarks', t.background.stageMarks)),
      grid: assetDataUrl(createTemplateAsset('grid', t.background.gridTemplate)),
    }),
    [],
  );

  const applyTemplate = (template: BackgroundTemplate, name: string): void => {
    const { background, asset } = templateBackground(template, name);
    onChange(value.kind === 'image' ? { ...background, opacity: value.opacity } : background, asset);
  };

  const upload = async (): Promise<void> => {
    const picked = await pickBackgroundImage(value);
    if (picked) onChange(picked.background, picked.asset);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.settingsView.backgroundSection}>
        <Tile
          label={t.background.black}
          active={choice === 'black'}
          onClick={() => onChange({ kind: 'color', color: DEFAULT_BACKGROUND_COLOR })}
        >
          <span className="block h-full w-full bg-black" />
        </Tile>
        <Tile
          label={t.background.stageMarks}
          active={choice === 'stageMarks'}
          onClick={() => applyTemplate('stageMarks', t.background.stageMarks)}
        >
          <img src={templates.stageMarks} alt="" className="h-full w-full bg-black object-fill" />
        </Tile>
        <Tile
          label={t.background.gridTemplate}
          active={choice === 'grid'}
          onClick={() => applyTemplate('grid', t.background.gridTemplate)}
        >
          <img src={templates.grid} alt="" className="h-full w-full bg-black object-fill" />
        </Tile>
        <Tile
          label={choice === 'image' ? t.background.changeImage : t.background.uploadImage}
          active={choice === 'image'}
          onClick={() => void upload()}
        >
          {choice === 'image' && image ? (
            <img src={assetDataUrl(image)} alt="" className="h-full w-full bg-black object-contain" />
          ) : (
            <span className="flex h-full w-full items-center justify-center bg-raised text-muted">
              <Upload size={16} />
            </span>
          )}
        </Tile>
      </div>

      {value.kind === 'color' && (
        <label className="flex items-center gap-3 text-[14px] text-muted">
          <input
            type="color"
            value={value.color}
            onChange={(e) => onChange({ kind: 'color', color: e.target.value.toUpperCase() })}
            aria-label={t.background.customColor}
            className="h-7 w-10 cursor-pointer rounded border border-line bg-transparent"
          />
          {t.background.customColor}
          <span className="font-mono text-faint">{value.color}</span>
        </label>
      )}

      {value.kind === 'image' && (
        <div className="space-y-3">
          {choice === 'image' && image && (
            <p className="flex items-center gap-2 text-[14px] text-muted">
              <ImageIcon size={14} />
              <span className="truncate">{image.name}</span>
            </p>
          )}
          {choice === 'image' && (
            <div className="flex items-center gap-3">
              <span className="w-20 text-[14px] text-muted">{t.background.fit}</span>
              <div
                className="flex rounded-md border border-line p-0.5"
                role="radiogroup"
                aria-label={t.background.fit}
              >
                {FITS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={value.fit === f.id}
                    onClick={() => onChange({ ...value, fit: f.id })}
                    className={`rounded px-3 py-1 text-[14px] ${
                      value.fit === f.id
                        ? 'bg-accent-soft font-semibold text-accent'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <label className="flex items-center gap-3">
            <span className="w-20 text-[14px] text-muted">{t.background.opacity}</span>
            <input
              type="range"
              min={10}
              max={100}
              step={5}
              value={Math.round(value.opacity * 100)}
              onChange={(e) => onChange({ ...value, opacity: Number(e.target.value) / 100 })}
              aria-label={t.background.opacity}
              className="w-48 accent-accent"
            />
            <span className="w-10 text-right text-[14px] text-faint">{Math.round(value.opacity * 100)}%</span>
          </label>
        </div>
      )}
      {choice !== 'image' && <p className="text-[12px] text-faint">{t.background.imageHint}</p>}
    </div>
  );
}

function Tile({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`flex flex-col gap-1.5 rounded-lg border p-1.5 text-left text-[12px] ${
        active ? 'border-accent bg-accent-soft text-fg' : 'border-line text-muted hover:border-faint'
      }`}
    >
      <span className="block aspect-video w-full overflow-hidden rounded border border-line">{children}</span>
      <span className="truncate px-0.5">{label}</span>
    </button>
  );
}
