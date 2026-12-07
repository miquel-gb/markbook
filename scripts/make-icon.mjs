// Draws the app icon (three tape "X" marks on a dark rounded square, the Markbook logo) as a
// 1024×1024 PNG at build/icon.png. electron-builder derives the Windows .ico and macOS .icns.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import process from 'node:process';

const SIZE = 1024;
// Designed on a 64×64 grid, like the logo in src/renderer/components/TopBar.tsx.
const UNIT = SIZE / 64;
const BACKGROUND = [0x15, 0x15, 0x18];
const RADIUS = 14 * UNIT; // rounded square corners

/** One strip of tape: a rectangle rotated `angle` degrees around (32, 32), then moved. */
const strip = (x, y, w, h, angle, dx, dy) => ({ x, y, w, h, angle: (angle * Math.PI) / 180, dx, dy });
const MARKS = [
  // Light grey, green and amber marks: one colour per performer.
  {
    color: [0xe8, 0xe8, 0xea],
    strips: [strip(24, 29, 16, 6, 45, -9, -9), strip(24, 29, 16, 6, -45, -9, -9)],
  },
  {
    color: [0x5c, 0xc8, 0xa0],
    strips: [strip(24, 29, 16, 6, 45, 10, -6), strip(24, 29, 16, 6, -45, 10, -6)],
  },
  { color: [0xf2, 0xb8, 0x4b], strips: [strip(20, 28, 24, 8, 42, 0, 11), strip(20, 28, 24, 8, -46, 0, 11)] },
];

function inStrip(s, px, py) {
  // Undo the move and the rotation, then test the plain rectangle.
  const x = px / UNIT - s.dx - 32;
  const y = py / UNIT - s.dy - 32;
  const cos = Math.cos(-s.angle);
  const sin = Math.sin(-s.angle);
  const rx = x * cos - y * sin + 32;
  const ry = x * sin + y * cos + 32;
  return rx >= s.x && rx <= s.x + s.w && ry >= s.y && ry <= s.y + s.h;
}

/** Coverage of a pixel by a shape (4×4 supersampling). */
function coverage(px, py, inside) {
  let n = 0;
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) if (inside(px + (i + 0.5) / 4, py + (j + 0.5) / 4)) n++;
  return n / 16;
}

function inRoundedSquare(x, y) {
  const cx = Math.min(Math.max(x, RADIUS), SIZE - RADIUS);
  const cy = Math.min(Math.max(y, RADIUS), SIZE - RADIUS);
  return (x - cx) ** 2 + (y - cy) ** 2 <= RADIUS ** 2;
}

const pixels = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  const row = y * (SIZE * 4 + 1);
  pixels[row] = 0; // filter: none
  for (let x = 0; x < SIZE; x++) {
    let rgb = [...BACKGROUND];
    for (const mark of MARKS) {
      const a = coverage(x, y, (sx, sy) => mark.strips.some((s) => inStrip(s, sx, sy)));
      if (a > 0) rgb = rgb.map((c, k) => Math.round(c * (1 - a) + mark.color[k] * a));
    }
    const edge = x < RADIUS || x > SIZE - RADIUS || y < RADIUS || y > SIZE - RADIUS;
    const alpha = edge ? coverage(x, y, inRoundedSquare) : 1;
    pixels.set([...rgb, Math.round(alpha * 255)], row + 1 + x * 4);
  }
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', deflateSync(pixels, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const out = resolve(import.meta.dirname, '..', 'build', 'icon.png');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, png);
process.stdout.write(`Wrote ${out} (${png.length} bytes)
`);
