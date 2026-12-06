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

export interface Lab {
  l: number;
  a: number;
  b: number;
}

/** sRGB → CIELAB (D65). */
export function rgbToLab({ r, g, b }: Rgb): Lab {
  const lin = (c: number): number => {
    const s = c / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const [rl, gl, bl] = [lin(r), lin(g), lin(b)];
  const x = (rl * 0.4124 + gl * 0.3576 + bl * 0.1805) / 0.95047;
  const y = rl * 0.2126 + gl * 0.7152 + bl * 0.0722;
  const z = (rl * 0.0193 + gl * 0.1192 + bl * 0.9505) / 1.08883;
  const f = (t: number): number => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [fx, fy, fz] = [f(x), f(y), f(z)];
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

/**
 * Perceptual distance between two colours (CIE76 ΔE). Around 2 is barely noticeable;
 * below ~25 two markers are hard to tell apart on stage. Invalid colours count as far apart.
 */
export function colorDistance(c1: string, c2: string): number {
  const a = parseHex(c1);
  const b = parseHex(c2);
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const la = rgbToLab(a);
  const lb = rgbToLab(b);
  return Math.hypot(la.l - lb.l, la.a - lb.a, la.b - lb.b);
}

function toHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b]
    .map((c) => Math.round(c).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

/**
 * Colour to use on white paper (ink-saving export): light colours such as white or yellow
 * are darkened so they stay visible; others are kept.
 */
export function printColor(color: string): string {
  const rgb = parseHex(color.slice(0, 7));
  if (!rgb || relativeLuminance(rgb) <= 0.5) return color;
  const factor = relativeLuminance(rgb) > 0.9 ? 0.15 : 0.62;
  return toHex({ r: rgb.r * factor, g: rgb.g * factor, b: rgb.b * factor }) + color.slice(7);
}
