// Generates the app icon and the installer images from one design: three tape "X" marks on a
// dark rounded square, the Markbook logo (same geometry as Logo in
// src/renderer/components/TopBar.tsx, on a 64×64 grid).
//   build/icon.png              1024 px, window icon and macOS/Linux builds
//   build/icon.ico              16–256 px, Windows executable, shortcuts and .markbook files
//   build/installerSidebar.bmp  welcome and finish pages of the installer (164×314)
//   build/uninstallerSidebar.bmp
// Run with: npm run icon
import { mkdirSync, writeFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { resolve } from 'node:path';
import process from 'node:process';
import { Resvg } from '@resvg/resvg-js';

const BACKGROUND = '#151518';
const MARKS = [
  // One colour per performer: light grey, green and amber (the big one, in front).
  { dx: -9, dy: -9, color: '#E8E8EA' },
  { dx: 10, dy: -6, color: '#5CC8A0' },
  { dx: 0, dy: 11, color: '#F2B84B', big: true },
];

function tapeMark({ dx, dy, color, big }) {
  const [x, y, w, h] = big ? [20, 28, 24, 8] : [24, 29, 16, 6];
  const [a, b] = big ? [42, -46] : [45, -45];
  const rect = (angle) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.5" transform="rotate(${angle} 32 32)"/>`;
  return `<g transform="translate(${dx} ${dy})" fill="${color}">${rect(a)}${rect(b)}</g>`;
}

/** The marks alone, on the 64×64 grid. */
const marks = MARKS.map(tapeMark).join('');
/** The full icon: the marks on a rounded square. */
const iconSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${BACKGROUND}"/>${marks}</svg>`;

function png(svg, size) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
}

/** Windows .ico with PNG-compressed images (supported since Windows Vista). */
function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, data }, i) => {
    const entry = 6 + 16 * i;
    header.writeUInt8(size >= 256 ? 0 : size, entry);
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);
    header.writeUInt8(0, entry + 2);
    header.writeUInt8(0, entry + 3);
    header.writeUInt16LE(1, entry + 4);
    header.writeUInt16LE(32, entry + 6);
    header.writeUInt32LE(data.length, entry + 8);
    header.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([header, ...images.map((image) => image.data)]);
}

/** 24-bit BMP, the only format NSIS takes for the sidebar. */
function bmp(svg, width, height) {
  const { pixels } = new Resvg(svg, {
    fitTo: { mode: 'original' },
    font: { loadSystemFonts: true },
  }).render();
  const rowSize = Math.ceil((width * 3) / 4) * 4;
  const data = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = (height - 1 - y) * rowSize + x * 3; // BMP rows go bottom-up, in BGR order.
      data[dst] = pixels[src + 2];
      data[dst + 1] = pixels[src + 1];
      data[dst + 2] = pixels[src];
    }
  }
  const header = Buffer.alloc(54);
  header.write('BM', 0);
  header.writeUInt32LE(54 + data.length, 2);
  header.writeUInt32LE(54, 10);
  header.writeUInt32LE(40, 14);
  header.writeInt32LE(width, 18);
  header.writeInt32LE(height, 22);
  header.writeUInt16LE(1, 26);
  header.writeUInt16LE(24, 28);
  header.writeUInt32LE(data.length, 34);
  return Buffer.concat([header, data]);
}

const SIDEBAR = { w: 164, h: 314 };
const sidebarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SIDEBAR.w}" height="${SIDEBAR.h}" viewBox="0 0 ${SIDEBAR.w} ${SIDEBAR.h}">
  <rect width="100%" height="100%" fill="#0B0B0D"/>
  <rect x="0" y="${SIDEBAR.h - 6}" width="100%" height="6" fill="#F2B84B"/>
  <svg x="34" y="64" width="96" height="96" viewBox="0 0 64 64">
    <rect width="64" height="64" rx="14" fill="${BACKGROUND}"/>${marks}
  </svg>
  <text x="82" y="196" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700" fill="#E8E8EA">Markbook</text>
  <text x="82" y="218" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="#8A8A93">Stage positions, page by page</text>
</svg>`;

const build = resolve(import.meta.dirname, '..', 'build');
mkdirSync(build, { recursive: true });
writeFileSync(resolve(build, 'icon.png'), png(iconSvg, 1024));
writeFileSync(
  resolve(build, 'icon.ico'),
  ico([16, 24, 32, 48, 64, 128, 256].map((size) => ({ size, data: png(iconSvg, size) }))),
);
const sidebar = bmp(sidebarSvg, SIDEBAR.w, SIDEBAR.h);
writeFileSync(resolve(build, 'installerSidebar.bmp'), sidebar);
writeFileSync(resolve(build, 'uninstallerSidebar.bmp'), sidebar);
process.stdout.write('Wrote build/icon.png, build/icon.ico and the installer sidebars\n');
