/**
 * Layout of exported PDF pages (mockups 06 and 07), as plain geometry in points with the
 * origin at the top-left corner. The PDF writer and the on-screen preview both draw it, so
 * what you see in the export dialog is what you get.
 */
import type { Song } from '../model/types';

export type PageRange = 'all' | 'current' | 'custom';
export type PaperSize = '16:9' | 'a4';
export type NotesPlacement = 'side' | 'below' | 'none';
export type LegendMode = 'every' | 'first' | 'none';
export type ExportQuality = 'normal' | 'high';

export interface ExportOptions {
  range: PageRange;
  /** 1-based, inclusive (used when range is "custom"). */
  from: number;
  to: number;
  paper: PaperSize;
  notes: NotesPlacement;
  legend: LegendMode;
  quality: ExportQuality;
  /** White stage, outlined markers: for printing. */
  inkSaving: boolean;
  header: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = {
  range: 'all',
  from: 1,
  to: 1,
  paper: '16:9',
  notes: 'side',
  legend: 'every',
  quality: 'high',
  inkSaving: false,
  header: true,
};

/** Paper sizes in millimetres (landscape). */
export const PAPER_MM: Record<PaperSize, { w: number; h: number }> = {
  '16:9': { w: 297, h: 167 },
  a4: { w: 297, h: 210 },
};

/**
 * Stage image width in pixels: "2×" and "3×" of a 960 px wide stage. The 1920×1080 logical
 * stage is rendered at this pixel ratio.
 */
export const STAGE_EXPORT_SCALE: Record<ExportQuality, number> = { normal: 1, high: 1.5 };

const MM_TO_PT = 72 / 25.4;

/** 0-based indexes of the pages to export. */
export function pagesToExport(total: number, currentIndex: number, options: ExportOptions): number[] {
  if (total <= 0) return [];
  if (options.range === 'current') return [Math.min(Math.max(currentIndex, 0), total - 1)];
  if (options.range === 'all') return Array.from({ length: total }, (_, i) => i);
  const from = Math.min(Math.max(Math.round(options.from), 1), total);
  const to = Math.min(Math.max(Math.round(options.to), from), total);
  return Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i);
}

/** Text width in points for a font size; `bold` selects the bold face. */
export type MeasureText = (text: string, size: number, bold: boolean) => number;

export interface TextRun {
  text: string;
  x: number;
  /** Baseline. */
  y: number;
  size: number;
  bold: boolean;
  color: string;
}

export interface LegendItem {
  initials: string;
  name: string;
  color: string;
  /** Left of the colour dot. */
  x: number;
  /** Baseline. */
  y: number;
}

export interface PdfPageLayout {
  width: number;
  height: number;
  stage: { x: number; y: number; w: number; h: number };
  texts: TextRun[];
  /** Horizontal rules (header and legend separators). */
  rules: { x1: number; x2: number; y: number }[];
  legend: LegendItem[];
  /** Font size of legend items. */
  legendSize: number;
}

export const LAYOUT = {
  margin: 28,
  gap: 14,
  titleSize: 14,
  subtitleSize: 9,
  notesHeadingSize: 6.5,
  notesSize: 9,
  notesLineHeight: 1.35,
  legendSize: 7.5,
  legendRowHeight: 12,
  legendItemGap: 12,
  legendDot: 3,
  /** Share of the content width used by notes on the side. */
  sideNotesShare: 0.27,
  /** Minimum height kept for notes below the stage. */
  belowNotesMin: 70,
  colors: { text: '#111317', muted: '#6B7280', rule: '#E3E5E8' },
};

/** Breaks text into lines that fit `width` (keeps blank lines; breaks very long words). */
export function wrapText(text: string, width: number, size: number, measure: MeasureText): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/gu, '\n').split('\n')) {
    const words = paragraph.split(/\s+/u).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (measure(candidate, size, false) <= width) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // A word longer than the line is cut into pieces.
      let rest = word;
      while (measure(rest, size, false) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && measure(rest.slice(0, cut), size, false) > width) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  while (lines.length && lines[lines.length - 1] === '') lines.pop();
  return lines;
}

/** Cuts a line to fit `width`, ending it with "…". */
export function ellipsize(
  text: string,
  width: number,
  size: number,
  bold: boolean,
  measure: MeasureText,
): string {
  if (measure(text, size, bold) <= width) return text;
  let end = text.length;
  while (end > 0 && measure(`${text.slice(0, end)}…`, size, bold) > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

export interface LayoutInput {
  song: Song;
  pageIndex: number;
  /** Position of this page in the export (0 = first page of the PDF). */
  exportIndex: number;
  options: ExportOptions;
  measure: MeasureText;
  /** Already formatted, e.g. "6 dic 2026". */
  date: string;
  labels: { page: string; notesHeading: string; app: string };
}

/** Geometry and texts of one PDF page. */
export function layoutPdfPage(input: LayoutInput): PdfPageLayout {
  const { song, pageIndex, options, measure, labels } = input;
  const L = LAYOUT;
  const paper = PAPER_MM[options.paper];
  const width = paper.w * MM_TO_PT;
  const height = paper.h * MM_TO_PT;
  const left = L.margin;
  const right = width - L.margin;
  const contentW = right - left;
  const page = song.pages[pageIndex];
  const texts: TextRun[] = [];
  const rules: PdfPageLayout['rules'] = [];
  let top = L.margin;

  if (options.header) {
    const baseline = top + L.titleSize;
    const rightText = `${labels.app} · ${input.date}`;
    const rightW = measure(rightText, L.subtitleSize, false);
    const title = ellipsize(song.title, contentW * 0.5, L.titleSize, true, measure);
    const titleW = measure(title, L.titleSize, true);
    const subtitleX = left + titleW + 10;
    const subtitle = ellipsize(labels.page, right - rightW - 16 - subtitleX, L.subtitleSize, false, measure);
    texts.push(
      { text: title, x: left, y: baseline, size: L.titleSize, bold: true, color: L.colors.text },
      { text: subtitle, x: subtitleX, y: baseline, size: L.subtitleSize, bold: false, color: L.colors.muted },
      {
        text: rightText,
        x: right - rightW,
        y: baseline,
        size: L.subtitleSize,
        bold: false,
        color: L.colors.muted,
      },
    );
    rules.push({ x1: left, x2: right, y: baseline + 9 });
    top = baseline + 9 + L.gap;
  }

  // Legend at the bottom: rows of "● AB Name" items.
  const legend: LegendItem[] = [];
  let bottom = height - L.margin;
  const showLegend = options.legend === 'every' || (options.legend === 'first' && input.exportIndex === 0);
  if (showLegend && song.people.length > 0) {
    const items = song.people.map((p) => {
      const w =
        L.legendDot * 2 +
        4 +
        measure(p.initials, L.legendSize, true) +
        3 +
        measure(p.name, L.legendSize, false);
      return { person: p, w };
    });
    const rows: (typeof items)[] = [[]];
    let rowW = 0;
    for (const item of items) {
      const row = rows[rows.length - 1] ?? [];
      if (row.length && rowW + L.legendItemGap + item.w > contentW) {
        rows.push([item]);
        rowW = item.w;
      } else {
        row.push(item);
        rowW += (row.length > 1 ? L.legendItemGap : 0) + item.w;
      }
    }
    const legendH = rows.length * L.legendRowHeight;
    rows.forEach((row, r) => {
      let x = left;
      const y = bottom - legendH + (r + 1) * L.legendRowHeight - 3;
      for (const { person, w } of row) {
        legend.push({ initials: person.initials, name: person.name, color: person.color, x, y });
        x += w + L.legendItemGap;
      }
    });
    bottom -= legendH + 8;
    rules.push({ x1: left, x2: right, y: bottom });
    bottom -= L.gap;
  }

  const availH = bottom - top;
  const notesText = page?.notes.trim() ?? '';
  const notes = options.notes;
  let stage: PdfPageLayout['stage'];
  let notesBox: { x: number; y: number; w: number; h: number } | null = null;

  if (notes === 'side') {
    const notesW = contentW * L.sideNotesShare;
    const maxW = contentW - notesW - L.gap * 1.5;
    const w = Math.min(maxW, (availH * 16) / 9);
    stage = { x: left, y: top, w, h: (w * 9) / 16 };
    notesBox = { x: left + w + L.gap * 1.5, y: top, w: right - (left + w + L.gap * 1.5), h: availH };
  } else if (notes === 'below') {
    const w = Math.min(contentW, ((availH - L.belowNotesMin - L.gap) * 16) / 9);
    stage = { x: left + (contentW - w) / 2, y: top, w, h: (w * 9) / 16 };
    const y = top + stage.h + L.gap;
    notesBox = { x: left, y, w: contentW, h: bottom - y };
  } else {
    const w = Math.min(contentW, (availH * 16) / 9);
    stage = { x: left + (contentW - w) / 2, y: top, w, h: (w * 9) / 16 };
  }

  if (notesBox) {
    texts.push({
      text: labels.notesHeading.toLocaleUpperCase('es'),
      x: notesBox.x,
      y: notesBox.y + L.notesHeadingSize + 1,
      size: L.notesHeadingSize,
      bold: true,
      color: L.colors.muted,
    });
    const lineH = L.notesSize * L.notesLineHeight;
    const firstY = notesBox.y + L.notesHeadingSize + 8 + L.notesSize;
    const maxLines = Math.max(0, Math.floor((notesBox.y + notesBox.h - firstY) / lineH) + 1);
    const lines = wrapText(notesText, notesBox.w, L.notesSize, measure);
    const shown = lines.slice(0, maxLines);
    if (lines.length > maxLines && shown.length) {
      shown[shown.length - 1] = ellipsize(
        `${shown[shown.length - 1] ?? ''}…`,
        notesBox.w,
        L.notesSize,
        false,
        measure,
      );
    }
    shown.forEach((line, i) => {
      if (line) {
        texts.push({
          text: line,
          x: notesBox.x,
          y: firstY + i * lineH,
          size: L.notesSize,
          bold: false,
          color: L.colors.text,
        });
      }
    });
  }

  return { width, height, stage, texts, rules, legend, legendSize: L.legendSize };
}
