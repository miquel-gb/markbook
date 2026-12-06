// Draws the app icon (the three-dot logo) as a 1024×1024 PNG at build/icon.png.
// electron-builder derives the Windows .ico and macOS .icns from it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { deflateSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import process from 'node:process';

const SIZE = 1024;
const BACKGROUND = [0x0b, 0x0c, 0x0e];
const RADIUS = 220; // rounded square corners
// Same layout as the logo in the top bar (18×18 viewBox).
const DOTS = [
  { x: 4, y: 5, color: [0xe0, 0x40, 0xfb] },
  { x: 13, y: 4, color: [0xff, 0xd6, 0x00] },
  { x: 9, y: 13, color: [0x26, 0xc6, 0xda] },
];
// The logo fills the middle 72% of the icon.
const SCALE = (SIZE * 0.72) / 18;
const OFFSET = SIZE * 0.14;
const DOT_R = 3 * SCALE;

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
    for (const dot of DOTS) {
      const cx = OFFSET + dot.x * SCALE;
      const cy = OFFSET + dot.y * SCALE;
      if (Math.abs(x - cx) > DOT_R + 2 || Math.abs(y - cy) > DOT_R + 2) continue;
      const a = coverage(x, y, (sx, sy) => (sx - cx) ** 2 + (sy - cy) ** 2 <= DOT_R ** 2);
      rgb = rgb.map((c, k) => Math.round(c * (1 - a) + dot.color[k] * a));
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
