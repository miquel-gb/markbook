import { useEffect, useId, useRef, useState } from 'react';
import {
  DEFAULT_EXPORT_OPTIONS,
  type ExportOptions,
  type PdfPageLayout,
  pagesToExport,
  STAGE_EXPORT_SCALE,
} from '@shared/export/layout';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Song } from '@shared/model/types';
import { buildImages, buildPdf, exportDate, layoutFor, legendColor, previewPdfFonts } from '../export/pdf';
import { preloadSongAssets, renderPageCanvas } from '../export/renderPage';
import { format, t } from '../i18n';
import { askChoice, type ExportFormat, showMessage, useDialogStore } from '../store/dialogStore';
import { useSongStore } from '../store/songStore';
import { Button, Modal } from './ui/Modal';

export function ExportDialogHost() {
  const exportFormat = useDialogStore((s) => s.exportDialog);
  const close = (): void => useDialogStore.getState().setExportDialog(null);
  return exportFormat ? <ExportDialog key={exportFormat} format={exportFormat} onClose={close} /> : null;
}

/** Options are remembered while the app is open. */
let lastOptions: ExportOptions = DEFAULT_EXPORT_OPTIONS;

const PREVIEW_PIXEL_RATIO = 0.4;

/** Export to PDF (mockup 06) or to one PNG per page. */
function ExportDialog({ format: kind, onClose }: { format: ExportFormat; onClose: () => void }) {
  const song = useSongStore((s) => s.song);
  const currentPageId = useSongStore((s) => s.currentPageId);
  const currentIndex = Math.max(
    0,
    song.pages.findIndex((p) => p.id === currentPageId),
  );
  const total = song.pages.length;
  const [options, setOptions] = useState<ExportOptions>(() => ({
    ...lastOptions,
    from: Math.min(lastOptions.from, total),
    to: Math.min(Math.max(lastOptions.to, lastOptions.from), total),
  }));
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const e = t.export;
  const pdf = kind === 'pdf';

  const update = (patch: Partial<ExportOptions>): void => {
    setOptions((o) => {
      const next = { ...o, ...patch };
      lastOptions = next;
      return next;
    });
  };

  const pages = pagesToExport(total, currentIndex, options);
  // Preview the current page when it is exported, else the first exported page.
  const previewIndex = pages.includes(currentIndex) ? currentIndex : (pages[0] ?? 0);
  const previewExportIndex = Math.max(0, pages.indexOf(previewIndex));

  const summary = [
    pages.length === 1 ? e.summaryOne : format(e.summaryMany, { count: pages.length }),
    ...(pdf
      ? [
          options.paper === 'a4' ? e.paperA4 : e.paper169,
          options.quality === 'high' ? e.qualityHighSummary : e.qualityNormalSummary,
        ]
      : [
          format(e.imageSize, {
            width: STAGE_WIDTH * STAGE_EXPORT_SCALE[options.quality],
            height: STAGE_HEIGHT * STAGE_EXPORT_SCALE[options.quality],
          }),
        ]),
  ].join(' · ');

  const run = async (): Promise<void> => {
    const onProgress = (done: number, count: number): void => setProgress({ done, total: count });
    setProgress({ done: 0, total: pages.length });
    try {
      const title = song.title.trim() || t.topBar.untitledSong;
      const result = pdf
        ? await window.markbook.savePdf(await buildPdf(song, currentIndex, options, onProgress), title)
        : await window.markbook.saveImages(await buildImages(song, currentIndex, options, onProgress), title);
      setProgress(null);
      if (result.status === 'cancelled') return;
      if (result.status === 'error') {
        await showMessage({
          title: e.errorTitle,
          message: e.errorMessage,
          ...(result.details ? { details: result.details } : {}),
          okLabel: t.files.ok,
        });
        return;
      }
      onClose();
      const choice = await askChoice({
        title: e.doneTitle,
        message: pdf
          ? format(e.donePdf, { path: result.path })
          : format(e.doneImages, { count: pages.length, path: result.path }),
        choices: [
          { id: 'close', label: e.close },
          { id: 'open', label: pdf ? e.openPdf : e.openFolder, variant: 'primary' },
        ],
      });
      if (choice === 'open') await window.markbook.openPath(result.path);
    } catch (err) {
      setProgress(null);
      await showMessage({
        title: e.errorTitle,
        message: e.errorMessage,
        details: err instanceof Error ? err.message : String(err),
        okLabel: t.files.ok,
      });
    }
  };

  const rangeLabel =
    options.range === 'custom' ? format(e.rangeLabel, { from: options.from, to: options.to }) : e.range;

  return (
    <Modal
      title={pdf ? e.pdfTitle : e.imagesTitle}
      onClose={progress ? () => undefined : onClose}
      widthClass="w-[1000px]"
      footer={
        <>
          <span className="mr-auto text-muted" data-testid="export-summary">
            {summary}
          </span>
          <Button onClick={onClose} disabled={!!progress}>
            {e.cancel}
          </Button>
          <Button
            variant="primary"
            onClick={() => void run()}
            disabled={!!progress || pages.length === 0}
            data-autofocus
          >
            {progress
              ? format(e.progress, {
                  done: Math.min(progress.done + 1, progress.total),
                  total: progress.total,
                })
              : pdf
                ? e.submitPdf
                : e.submitImages}
          </Button>
        </>
      }
    >
      <div className="flex gap-7">
        <div className="w-[380px] shrink-0 space-y-4">
          <Field label={e.pages}>
            <Segmented
              label={e.pages}
              value={options.range}
              onChange={(range) => update({ range })}
              items={[
                { id: 'all', label: e.all },
                { id: 'current', label: e.current },
                { id: 'custom', label: rangeLabel },
              ]}
            />
            {options.range === 'custom' && (
              <div className="mt-2 flex gap-3">
                <NumberField
                  label={e.from}
                  value={options.from}
                  max={total}
                  onChange={(from) => update({ from, to: Math.max(from, options.to) })}
                />
                <NumberField
                  label={e.to}
                  value={options.to}
                  max={total}
                  onChange={(to) => update({ to, from: Math.min(to, options.from) })}
                />
              </div>
            )}
          </Field>
          {pdf && (
            <>
              <Field label={e.paper}>
                <Segmented
                  label={e.paper}
                  value={options.paper}
                  onChange={(paper) => update({ paper })}
                  items={[
                    { id: '16:9', label: e.paper169 },
                    { id: 'a4', label: e.paperA4 },
                  ]}
                />
              </Field>
              <Field label={e.notes}>
                <Segmented
                  label={e.notes}
                  value={options.notes}
                  onChange={(notes) => update({ notes })}
                  items={[
                    { id: 'side', label: e.notesSide },
                    { id: 'below', label: e.notesBelow },
                    { id: 'none', label: e.notesNone },
                  ]}
                />
              </Field>
              <Field label={e.legend}>
                <Segmented
                  label={e.legend}
                  value={options.legend}
                  onChange={(legend) => update({ legend })}
                  items={[
                    { id: 'every', label: e.legendEvery },
                    { id: 'first', label: e.legendFirst },
                    { id: 'none', label: e.legendNone },
                  ]}
                />
              </Field>
            </>
          )}
          <Field label={e.quality}>
            <Segmented
              label={e.quality}
              value={options.quality}
              onChange={(quality) => update({ quality })}
              items={[
                { id: 'normal', label: e.qualityNormal },
                { id: 'high', label: e.qualityHigh },
              ]}
            />
          </Field>
          <div className="space-y-3 pt-1">
            <Check checked={options.travelPaths} onChange={(travelPaths) => update({ travelPaths })}>
              {e.travelPaths} <span className="text-muted">{e.travelPathsHint}</span>
            </Check>
            <Check
              checked={options.previousPositions}
              onChange={(previousPositions) => update({ previousPositions })}
            >
              {e.previousPositions} <span className="text-muted">{e.previousPositionsHint}</span>
            </Check>
            <Check checked={options.inkSaving} onChange={(inkSaving) => update({ inkSaving })}>
              {e.inkSaving} <span className="text-muted">{e.inkSavingHint}</span>
            </Check>
            {pdf && (
              <Check checked={options.header} onChange={(header) => update({ header })}>
                {e.header}
              </Check>
            )}
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 text-muted">{format(e.preview, { current: previewIndex + 1, total })}</div>
          <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-line bg-app p-5">
            <Preview
              song={song}
              pageIndex={previewIndex}
              exportIndex={previewExportIndex}
              options={options}
              pdf={pdf}
            />
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 text-muted">{label}</div>
      {children}
    </div>
  );
}

function Segmented<T extends string>({
  label,
  value,
  items,
  onChange,
}: {
  label: string;
  value: T;
  items: { id: T; label: string }[];
  onChange: (id: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-lg border border-line bg-app p-0.5">
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="radio"
          aria-checked={item.id === value}
          onClick={() => onChange(item.id)}
          className={`flex-1 rounded-md px-2 py-1.5 ${
            item.id === value ? 'bg-accent-soft font-semibold text-accent' : 'text-muted hover:text-fg'
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function NumberField({
  label,
  value,
  max,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="flex-1">
      <label htmlFor={id} className="mb-1 block text-[12px] text-muted">
        {label}
      </label>
      <input
        id={id}
        type="number"
        min={1}
        max={max}
        value={value}
        onChange={(ev) => {
          const n = Math.round(Number(ev.target.value));
          if (Number.isFinite(n)) onChange(Math.min(Math.max(n, 1), max));
        }}
        className="w-full rounded-md border border-line bg-app px-2.5 py-1.5"
      />
    </div>
  );
}

function Check({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="flex items-center gap-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(ev) => onChange(ev.target.checked)}
        className="h-4 w-4 accent-accent"
      />
      <span>{children}</span>
    </label>
  );
}

const PREVIEW_FONT = 'Helvetica, Arial, sans-serif';

/** Live preview: the PDF page (or the PNG) drawn on a canvas from the same layout. */
function Preview({
  song,
  pageIndex,
  exportIndex,
  options,
  pdf,
}: {
  song: Song;
  pageIndex: number;
  exportIndex: number;
  options: ExportOptions;
  pdf: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [fonts] = await Promise.all([previewPdfFonts(), preloadSongAssets(song)]);
      const canvas = canvasRef.current;
      if (!alive || !canvas || !song.pages[pageIndex]) return;
      const stage = renderPageCanvas(
        song,
        pageIndex,
        PREVIEW_PIXEL_RATIO,
        options.inkSaving ? 'print' : 'screen',
        options,
      );
      if (!pdf) {
        drawImageOnly(canvas, stage);
        return;
      }
      const layout = layoutFor(song, pageIndex, exportIndex, options, fonts.measure, exportDate());
      drawLayout(canvas, layout, stage, options.inkSaving);
    })();
    return () => {
      alive = false;
    };
  }, [song, pageIndex, exportIndex, options, pdf]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="export-preview"
      className="max-h-full max-w-full rounded-sm shadow-[0_8px_30px_rgba(0,0,0,0.5)]"
    />
  );
}

const PREVIEW_WIDTH = 520;

function prepare(canvas: HTMLCanvasElement, width: number, height: number): CanvasRenderingContext2D | null {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

function drawImageOnly(canvas: HTMLCanvasElement, stage: HTMLCanvasElement): void {
  const height = (PREVIEW_WIDTH * 9) / 16;
  const ctx = prepare(canvas, PREVIEW_WIDTH, height);
  ctx?.drawImage(stage, 0, 0, PREVIEW_WIDTH, height);
}

function drawLayout(
  canvas: HTMLCanvasElement,
  layout: PdfPageLayout,
  stage: HTMLCanvasElement,
  inkSaving: boolean,
): void {
  const scale = PREVIEW_WIDTH / layout.width;
  const ctx = prepare(canvas, PREVIEW_WIDTH, layout.height * scale);
  if (!ctx) return;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, layout.width, layout.height);
  const s = layout.stage;
  ctx.drawImage(stage, s.x, s.y, s.w, s.h);
  if (inkSaving) {
    ctx.strokeStyle = '#C9CDD3';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(s.x, s.y, s.w, s.h);
  }
  ctx.strokeStyle = '#E3E5E8';
  ctx.lineWidth = 0.5;
  for (const r of layout.rules) {
    ctx.beginPath();
    ctx.moveTo(r.x1, r.y);
    ctx.lineTo(r.x2, r.y);
    ctx.stroke();
  }
  for (const run of layout.texts) {
    ctx.font = `${run.bold ? 'bold ' : ''}${run.size}px ${PREVIEW_FONT}`;
    ctx.fillStyle = run.color;
    ctx.fillText(run.text, run.x, run.y);
  }
  const size = layout.legendSize;
  for (const item of layout.legend) {
    const color = legendColor(item.color, inkSaving);
    ctx.fillStyle = color;
    ctx.beginPath();
    const dot = layout.legendDot;
    ctx.arc(item.x + dot, item.y - size * 0.35, dot, 0, Math.PI * 2);
    ctx.fill();
    const x = item.x + dot * 2 + size * 0.55;
    ctx.font = `bold ${size}px ${PREVIEW_FONT}`;
    ctx.fillText(item.initials, x, item.y);
    const w = ctx.measureText(item.initials).width;
    ctx.font = `${size}px ${PREVIEW_FONT}`;
    ctx.fillStyle = '#374151';
    ctx.fillText(item.name, x + w + size * 0.4, item.y);
  }
}
