/**
 * PDF and PNG export: renders the chosen pages and lays them out with `layoutPdfPage`.
 * Text uses the standard Helvetica fonts, so nothing has to be embedded.
 */
import { PDFDocument, type PDFFont, rgb, StandardFonts } from 'pdf-lib';
import {
  type ExportOptions,
  layoutPdfPage,
  type MeasureText,
  type PdfPageLayout,
  pagesToExport,
  STAGE_EXPORT_SCALE,
} from '@shared/export/layout';
import type { ExportFile } from '@shared/ipc';
import type { Song } from '@shared/model/types';
import { parseHex, printColor } from '@shared/utils/color';
import { format, t } from '../i18n';
import { canvasToPng, nextFrame, preloadSongAssets, renderPageCanvas } from './renderPage';

export interface PdfFonts {
  regular: PDFFont;
  bold: PDFFont;
  measure: MeasureText;
  /** Replaces characters the fonts cannot draw with "?". */
  sanitize: (text: string) => string;
}

export async function loadPdfFonts(doc: PDFDocument): Promise<PdfFonts> {
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const supported = new Set(regular.getCharacterSet());
  const sanitize = (text: string): string =>
    Array.from(text, (ch) => (supported.has(ch.codePointAt(0) ?? 0) ? ch : '?')).join('');
  const measure: MeasureText = (text, size, isBold) =>
    (isBold ? bold : regular).widthOfTextAtSize(sanitize(text), size);
  return { regular, bold, measure, sanitize };
}

let previewFonts: Promise<PdfFonts> | null = null;

/** Fonts for measuring text in the preview, with the same metrics as the PDF. */
export function previewPdfFonts(): Promise<PdfFonts> {
  previewFonts ??= PDFDocument.create().then(loadPdfFonts);
  return previewFonts;
}

export function exportDate(date = new Date()): string {
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

/** "Página 4 · Diálogo guardia" */
export function pageLabel(song: Song, pageIndex: number): string {
  const label = format(t.export.pageLabel, { number: pageIndex + 1 });
  const title = song.pages[pageIndex]?.title?.trim();
  return title ? `${label} · ${title}` : label;
}

export function layoutFor(
  song: Song,
  pageIndex: number,
  exportIndex: number,
  options: ExportOptions,
  measure: MeasureText,
  date: string,
): PdfPageLayout {
  return layoutPdfPage({
    song,
    pageIndex,
    exportIndex,
    options,
    measure,
    date,
    labels: { page: pageLabel(song, pageIndex), notesHeading: t.export.notesHeading, app: t.app.name },
  });
}

/** Colour of legend dots and texts on paper (light colours are darkened in ink-saving mode). */
export function legendColor(color: string, inkSaving: boolean): string {
  return inkSaving ? printColor(color) : color;
}

function pdfColor(hex: string) {
  const c = parseHex(hex) ?? { r: 0, g: 0, b: 0 };
  return rgb(c.r / 255, c.g / 255, c.b / 255);
}

export type Progress = (done: number, total: number) => void;

export async function buildPdf(
  song: Song,
  currentIndex: number,
  options: ExportOptions,
  onProgress: Progress = () => undefined,
): Promise<Uint8Array> {
  const pages = pagesToExport(song.pages.length, currentIndex, options);
  const doc = await PDFDocument.create();
  doc.setTitle(song.title);
  doc.setCreator(t.app.name);
  doc.setProducer(t.app.name);
  const fonts = await loadPdfFonts(doc);
  const date = exportDate();
  await preloadSongAssets(song);
  const theme = options.inkSaving ? 'print' : 'screen';

  for (const [exportIndex, pageIndex] of pages.entries()) {
    onProgress(exportIndex, pages.length);
    await nextFrame();
    const layout = layoutFor(song, pageIndex, exportIndex, options, fonts.measure, date);
    const canvas = renderPageCanvas(
      song,
      pageIndex,
      STAGE_EXPORT_SCALE[options.quality],
      theme,
      options.travelPaths,
    );
    const png = await doc.embedPng(await canvasToPng(canvas));
    const pdfPage = doc.addPage([layout.width, layout.height]);
    const y = (top: number): number => layout.height - top;

    const { stage } = layout;
    pdfPage.drawImage(png, { x: stage.x, y: y(stage.y + stage.h), width: stage.w, height: stage.h });
    if (options.inkSaving) {
      pdfPage.drawRectangle({
        x: stage.x,
        y: y(stage.y + stage.h),
        width: stage.w,
        height: stage.h,
        borderColor: pdfColor('#C9CDD3'),
        borderWidth: 0.5,
      });
    }
    for (const rule of layout.rules) {
      pdfPage.drawLine({
        start: { x: rule.x1, y: y(rule.y) },
        end: { x: rule.x2, y: y(rule.y) },
        thickness: 0.5,
        color: pdfColor('#E3E5E8'),
      });
    }
    for (const run of layout.texts) {
      pdfPage.drawText(fonts.sanitize(run.text), {
        x: run.x,
        y: y(run.y),
        size: run.size,
        font: run.bold ? fonts.bold : fonts.regular,
        color: pdfColor(run.color),
      });
    }
    const size = layout.legendSize;
    for (const item of layout.legend) {
      const dot = layout.legendDot;
      const color = pdfColor(legendColor(item.color, options.inkSaving));
      pdfPage.drawCircle({ x: item.x + dot, y: y(item.y) + size * 0.35, size: dot, color });
      const initialsX = item.x + dot * 2 + size * 0.55;
      const initials = fonts.sanitize(item.initials);
      pdfPage.drawText(initials, { x: initialsX, y: y(item.y), size, font: fonts.bold, color });
      pdfPage.drawText(fonts.sanitize(item.name), {
        x: initialsX + fonts.bold.widthOfTextAtSize(initials, size) + size * 0.4,
        y: y(item.y),
        size,
        font: fonts.regular,
        color: pdfColor('#374151'),
      });
    }
  }
  onProgress(pages.length, pages.length);
  return doc.save();
}

/** One PNG per page, named "01 Entrada.png". */
export async function buildImages(
  song: Song,
  currentIndex: number,
  options: ExportOptions,
  onProgress: Progress = () => undefined,
): Promise<ExportFile[]> {
  const pages = pagesToExport(song.pages.length, currentIndex, options);
  await preloadSongAssets(song);
  const digits = Math.max(2, String(song.pages.length).length);
  const files: ExportFile[] = [];
  for (const [i, pageIndex] of pages.entries()) {
    onProgress(i, pages.length);
    await nextFrame();
    const canvas = renderPageCanvas(
      song,
      pageIndex,
      STAGE_EXPORT_SCALE[options.quality],
      options.inkSaving ? 'print' : 'screen',
      options.travelPaths,
    );
    const number = String(pageIndex + 1).padStart(digits, '0');
    const title = song.pages[pageIndex]?.title?.trim();
    // The main process removes characters that are not valid in file names.
    files.push({ name: `${title ? `${number} ${title}` : number}.png`, data: await canvasToPng(canvas) });
  }
  onProgress(pages.length, pages.length);
  return files;
}
