export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parses "#RGB" or "#RRGGBB". Returns null for anything else. */
export function parseHex(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(hex.trim());
  if (!m?.[1]) return null;
  let h = m[1];
  if (h.length === 3) h = Array.from(h, (c) => c + c).join('');
  const n = Number.parseInt(h, 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

/** WCAG relative luminance in [0, 1]. */
export function relativeLuminance({ r, g, b }: Rgb): number {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(l1: number, l2: number): number {
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Picks white or black text, whichever contrasts more with the background colour. */
export function contrastTextColor(background: string): '#FFFFFF' | '#000000' {
  const rgb = parseHex(background);
  if (!rgb) return '#FFFFFF';
  const l = relativeLuminance(rgb);
  return contrastRatio(l, 1) >= contrastRatio(l, 0) ? '#FFFFFF' : '#000000';
}
