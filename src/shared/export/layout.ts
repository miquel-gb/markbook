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
  /** Draw each person's path from the previous page, as on the editor with "Recorridos". */
  travelPaths: boolean;
  /** Draw where people stood on the previous page, as on the editor with "Ver página anterior". */
  previousPositions: boolean;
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
  travelPaths: true,
  previousPositions: true,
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
  /** Font size of legend items (smaller with many people). */
  legendSize: number;
  /** Radius of the legend colour dots. */
  legendDot: number;
}

/**
 * Sizes in points. The stage image has priority: margins, header and legend are compact,
 * notes take only the width the stage leaves, and texts shrink before the image does.
 */
export const LAYOUT = {
  margin: 20,
  gap: 10,
  titleSize: 12,
  subtitleSize: 8,
  notesHeadingSize: 6,
  notesSize: 8,
  /** Long notes shrink down to this size before being cut. */
  notesMinSize: 6,
  notesLineHeight: 1.3,
  legendSize: 7,
  /** Long casts shrink the legend down to this size. */
  legendMinSize: 4.5,
  /** Row height as a multiple of the legend font size. */
  legendRowFactor: 1.45,
  /** Gap between items as a multiple of the legend font size. */
  legendGapFactor: 1.4,
  /** Dot radius as a multiple of the legend font size. */
  legendDotFactor: 0.4,
  /** Space reserved for the legend: enough for this many people at the base size. */
  legendReservedPeople: 25,
  /** Notes on the side are never narrower than this. */
  sideNotesMinWidth: 110,
  /** Minimum height kept for notes below the stage. */
  belowNotesMin: 50,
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

interface LegendRowItem {
  initials: string;
  name: string;
  color: string;
  w: number;
}

/** Packs legend items into rows no wider than `width`. */
function legendRows(song: Song, size: number, width: number, measure: MeasureText): LegendRowItem[][] {
  const L = LAYOUT;
  const dot = size * L.legendDotFactor;
  const gap = size * L.legendGapFactor;
  const rows: LegendRowItem[][] = [[]];
  let rowW = 0;
  for (const p of song.people) {
    const w =
      dot * 2 + size * 0.55 + measure(p.initials, size, true) + size * 0.4 + measure(p.name, size, false);
    const item = { initials: p.initials, name: p.name, color: p.color, w };
    const row = rows[rows.length - 1] ?? [];
    if (row.length && rowW + gap + w > width) {
      rows.push([item]);
      rowW = w;
    } else {
      row.push(item);
      rowW += (row.length > 1 ? gap : 0) + w;
    }
  }
  return rows;
}

/**
 * Rows the legend may take at the base size: those that up to `legendReservedPeople` people
 * with names of average length would need. Longer casts shrink the font to fit there.
 */
function reservedLegendRows(song: Song, width: number, measure: MeasureText): number {
  const L = LAYOUT;
  const people = song.people;
  if (people.length === 0) return 0;
  const sample = people.slice(0, L.legendReservedPeople);
  const needed = legendRows({ ...song, people: sample }, L.legendSize, width, measure).length;
  if (people.length <= L.legendReservedPeople) return needed;
  // Average item width of the whole cast, applied to the reserved number of people.
  const all = legendRows(song, L.legendSize, Number.POSITIVE_INFINITY, measure)[0] ?? [];
  const avg = all.reduce((sum, item) => sum + item.w, 0) / all.length;
  const perRow = Math.max(
    1,
    Math.floor((width + L.legendSize * L.legendGapFactor) / (avg + L.legendSize * L.legendGapFactor)),
  );
  return Math.max(needed, Math.ceil(L.legendReservedPeople / perRow));
}

/** Geometry and texts of one PDF page. */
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
    const subtitleX = left + titleW + 8;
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
    rules.push({ x1: left, x2: right, y: baseline + 6 });
    top = baseline + 6 + L.gap;
  }

  // Legend at the bottom: rows of "● AB Name" items.
  const legend: LegendItem[] = [];
  let legendSize = L.legendSize;
  let bottom = height - L.margin;
  const showLegend = options.legend === 'every' || (options.legend === 'first' && input.exportIndex === 0);
  if (showLegend && song.people.length > 0) {
    const maxRows = reservedLegendRows(song, contentW, measure);
    const maxH = maxRows * L.legendSize * L.legendRowFactor;
    let rows = legendRows(song, legendSize, contentW, measure);
    while (rows.length * legendSize * L.legendRowFactor > maxH + 0.01 && legendSize > L.legendMinSize) {
      legendSize = Math.max(L.legendMinSize, legendSize - 0.25);
      rows = legendRows(song, legendSize, contentW, measure);
    }
    const rowH = legendSize * L.legendRowFactor;
    const gap = legendSize * L.legendGapFactor;
    const legendH = rows.length * rowH;
    rows.forEach((row, r) => {
      let x = left;
      const y = bottom - legendH + (r + 1) * rowH - legendSize * 0.4;
      for (const item of row) {
        legend.push({ initials: item.initials, name: item.name, color: item.color, x, y });
        x += item.w + gap;
      }
    });
    bottom -= legendH + 5;
    rules.push({ x1: left, x2: right, y: bottom });
    bottom -= L.gap;
  }

  const availH = bottom - top;
  const notesText = page?.notes.trim() ?? '';
  const notes = options.notes;
  let stage: PdfPageLayout['stage'];
  let notesBox: { x: number; y: number; w: number; h: number } | null = null;

  if (notes === 'side') {
    // The stage grows as far as the height allows; notes take what is left (with a minimum).
    const sideGap = L.gap * 1.4;
    const maxW = contentW - L.sideNotesMinWidth - sideGap;
    const w = Math.min(maxW, (availH * 16) / 9);
    stage = { x: left, y: top, w, h: (w * 9) / 16 };
    const x = left + w + sideGap;
    notesBox = { x, y: top, w: right - x, h: availH };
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
    const box = notesBox;
    texts.push({
      text: labels.notesHeading.toLocaleUpperCase('es'),
      x: box.x,
      y: box.y + L.notesHeadingSize + 1,
      size: L.notesHeadingSize,
      bold: true,
      color: L.colors.muted,
    });
    // Long notes use a smaller font before anything is cut.
    const fit = (size: number) => {
      const lineH = size * L.notesLineHeight;
      const firstY = box.y + L.notesHeadingSize + 6 + size;
      const maxLines = Math.max(0, Math.floor((box.y + box.h - firstY) / lineH) + 1);
      return { size, lineH, firstY, maxLines, lines: wrapText(notesText, box.w, size, measure) };
    };
    let f = fit(L.notesSize);
    while (f.lines.length > f.maxLines && f.size > L.notesMinSize) {
      f = fit(Math.max(L.notesMinSize, f.size - 0.5));
    }
    const shown = f.lines.slice(0, f.maxLines);
    if (f.lines.length > f.maxLines && shown.length) {
      shown[shown.length - 1] = ellipsize(`${shown[shown.length - 1] ?? ''}…`, box.w, f.size, false, measure);
    }
    shown.forEach((line, i) => {
      if (line) {
        texts.push({
          text: line,
          x: box.x,
          y: f.firstY + i * f.lineH,
          size: f.size,
          bold: false,
          color: L.colors.text,
        });
      }
    });
  }

  return {
    width,
    height,
    stage,
    texts,
    rules,
    legend,
    legendSize,
    legendDot: legendSize * L.legendDotFactor,
  };
}
