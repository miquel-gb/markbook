import type { ReactNode } from 'react';
import type { MarkerStyle } from '@shared/model/types';
import { PageCanvas } from '../canvas/PageCanvas';
import { BackgroundEditor } from '../components/BackgroundEditor';
import { Switch } from '../components/ui/Switch';
import { format, t } from '../i18n';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';

const PREVIEW_WIDTH = 440;
const MARKER_SIZE = { min: 40, max: 120, step: 2 };
const GRID_SIZE = { min: 20, max: 160, step: 10 };

/** Song settings: background, grid and snapping, front label and marker look. */
export function SettingsView() {
  const song = useSongStore((s) => s.song);
  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const updateSettings = useSongStore((s) => s.updateSettings);
  const setSongBackground = useSongStore((s) => s.setSongBackground);
  const settings = song.settings;
  const v = t.settingsView;

  const styles: ReadonlyArray<{ id: MarkerStyle; label: string }> = [
    { id: 'circle', label: v.markerStyleCircle },
    { id: 'text', label: v.markerStyleText },
  ];

  return (
    <div className="flex min-h-0 flex-1 overflow-y-auto px-8 py-6">
      <div className="flex w-full max-w-[1120px] gap-10">
        <div className="min-w-0 flex-1 space-y-8">
          <div>
            <h1 className="text-[22px] font-semibold">{v.title}</h1>
            <p className="mt-0.5 text-muted">
              {format(v.subtitle, { title: song.title || t.topBar.untitledSong })}
            </p>
          </div>

          <Section title={v.backgroundSection} hint={v.backgroundHint}>
            <BackgroundEditor value={settings.background} assets={song.assets} onChange={setSongBackground} />
          </Section>

          <Section title={v.stageSection}>
            <Row label={v.showGrid}>
              <Switch
                checked={settings.showGrid}
                onChange={(showGrid) => updateSettings({ showGrid })}
                label={v.showGrid}
              />
            </Row>
            <Row label={v.gridSize}>
              <Slider
                value={settings.gridSize}
                {...GRID_SIZE}
                label={v.gridSize}
                onChange={(gridSize) => updateSettings({ gridSize })}
              />
            </Row>
            <Row label={v.snapToGrid}>
              <Switch
                checked={settings.snapToGrid}
                onChange={(snapToGrid) => updateSettings({ snapToGrid })}
                label={v.snapToGrid}
              />
            </Row>
            <Row label={v.frontLabel}>
              <input
                value={settings.stageFrontLabel ?? ''}
                onChange={(e) => updateSettings({ stageFrontLabel: e.target.value })}
                placeholder={v.frontLabelPlaceholder}
                aria-label={v.frontLabel}
                className="w-56 rounded-md border border-line bg-app px-3 py-1.5 outline-none focus:border-accent"
              />
            </Row>
          </Section>

          <Section title={v.markersSection}>
            <Row label={v.markerSize}>
              <Slider
                value={settings.markerSize}
                {...MARKER_SIZE}
                label={v.markerSize}
                onChange={(markerSize) => updateSettings({ markerSize })}
              />
            </Row>
            <Row label={v.markerStyle}>
              <div
                className="flex rounded-md border border-line p-0.5"
                role="radiogroup"
                aria-label={v.markerStyle}
              >
                {styles.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.markerStyle === s.id}
                    onClick={() => updateSettings({ markerStyle: s.id })}
                    className={`rounded px-3 py-1 text-[14px] ${
                      settings.markerStyle === s.id
                        ? 'bg-accent-soft font-semibold text-accent'
                        : 'text-muted hover:text-fg'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </Row>
          </Section>
        </div>

        {page && (
          <aside className="sticky top-0 shrink-0 self-start pt-14">
            <div className="overflow-hidden rounded-lg border border-line" data-testid="settings-preview">
              <PageCanvas
                width={PREVIEW_WIDTH}
                page={page}
                pageNumber={pageIndex + 1}
                people={song.people}
                settings={settings}
                assets={song.assets}
                detail="full"
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-1 text-[11px] font-semibold tracking-wider text-muted uppercase">{title}</h2>
      {hint && <p className="mb-3 text-[12px] text-faint">{hint}</p>}
      <div className="space-y-3 rounded-lg border border-line bg-panel p-4">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-4">
      <span className="text-[14px]">{label}</span>
      {children}
    </div>
  );
}

interface SliderProps {
  value: number;
  min: number;
  max: number;
  step: number;
  label: string;
  onChange: (value: number) => void;
}

function Slider({ value, min, max, step, label, onChange }: SliderProps) {
  return (
    <span className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="w-48 accent-accent"
      />
      <span className="w-14 text-right text-[14px] text-faint">
        {format(t.settingsView.units, { value })}
      </span>
    </span>
  );
}
