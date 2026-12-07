/** Acceptance criteria of SPEC.md not covered by the feature tests. */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { expect, test, type ElectronApplication } from '@playwright/test';
import type { PDFNumber } from 'pdf-lib';
import { PDFArray, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import { killApp, LAYER, launchEditor, pixelAt, stubSaveDialog, tempDir } from './helpers';
import { makeLargeSong } from '../perf/largeSong';

const apps: ElectronApplication[] = [];
async function open(options: Parameters<typeof launchEditor>[0]) {
  const launched = await launchEditor(options);
  apps.push(launched.app);
  return launched;
}
test.afterEach(async () => {
  for (const app of apps.splice(0)) await killApp(app);
});

/** A 4×4 solid red PNG. */
const RED_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAIAAAAmkwkpAAAAEklEQVR4nGP4z8CAB+GTG8HSALfKY52fOdUOAAAAAElFTkSuQmCC',
  'base64',
);

/** The large test song with an embedded image as background of page 2. */
function songWithImage(): Record<string, unknown> {
  const song = makeLargeSong({ people: 8, pages: 20 }) as {
    assets: unknown[];
    pages: Record<string, unknown>[];
  };
  song.assets = [{ id: 'img1', mime: 'image/png', name: 'plano', dataBase64: RED_PNG.toString('base64') }];
  const page2 = song.pages[1];
  if (page2) page2['backgroundOverride'] = { kind: 'image', assetId: 'img1', fit: 'stretch', opacity: 1 };
  return song;
}

const withoutDate = (json: string): unknown => {
  const { updatedAt: _ignored, ...rest } = JSON.parse(json) as Record<string, unknown>;
  return rest;
};

test('a song saved, closed and reopened on another computer is identical, background included', async () => {
  const original = join(tempDir(), 'Original.markbook');
  writeFileSync(original, JSON.stringify(songWithImage()));
  const first = await open({ args: [original] });
  await expect(first.page.getByText('Página 1 de 20')).toBeVisible();
  const resaved = join(tempDir(), 'Copia.markbook');
  await stubSaveDialog(first.app, resaved);
  await first.page.keyboard.press('Control+Shift+s');
  await expect(first.page.getByTestId('save-status')).toHaveText(/Guardado/u);
  await killApp(first.app);
  expect(withoutDate(readFileSync(resaved, 'utf8'))).toEqual(withoutDate(readFileSync(original, 'utf8')));

  // "Another computer": the file alone in a new folder, a new user profile.
  const otherDir = join(tempDir(), 'otro-equipo');
  mkdirSync(otherDir);
  const moved = join(otherDir, 'Copia.markbook');
  copyFileSync(resaved, moved);
  const second = await open({ args: [moved] });
  await second.page.keyboard.press('PageDown');
  await expect(second.page.getByText('Página 2 de 20')).toBeVisible();
  await expect
    .poll(async () => (await pixelAt(second.page, LAYER.backdrop, 980, 100))[0])
    .toBeGreaterThan(200);
});

test('the PDF has one sharp page per position, with the notes', async () => {
  const songPath = join(tempDir(), 'Notas.markbook');
  writeFileSync(songPath, JSON.stringify(makeLargeSong({ people: 8, pages: 3 })));
  const { app, page } = await open({ args: [songPath] });
  const pdfPath = join(tempDir(), 'Notas.pdf');
  await page.keyboard.press('Control+p');
  const dialog = page.getByRole('dialog', { name: 'Exportar a PDF' });
  await dialog.getByRole('radio', { name: 'Todas' }).click();
  await dialog.getByRole('radio', { name: 'Al lado' }).click();
  await dialog.getByRole('radio', { name: 'Alta' }).click();
  await stubSaveDialog(app, pdfPath);
  await dialog.getByRole('button', { name: 'Exportar PDF' }).click();
  await expect(page.getByRole('dialog', { name: 'Exportación terminada' })).toBeVisible();

  const pdf = await PDFDocument.load(readFileSync(pdfPath));
  expect(pdf.getPageCount()).toBe(3);
  // Stage images at "Alta" quality: 2880 px wide, sharp when zoomed in.
  const widths = pdf.context
    .enumerateIndirectObjects()
    .map(([, obj]) => obj)
    .filter((obj): obj is PDFRawStream => obj instanceof PDFRawStream)
    .filter((s) => s.dict.get(PDFName.of('Subtype')) === PDFName.of('Image'))
    .map((s) => (s.dict.get(PDFName.of('Width')) as PDFNumber).asNumber());
  expect(widths.filter((w) => w === 2880)).toHaveLength(3);
  // The notes are drawn as text (hex-encoded WinAnsi in the compressed content streams).
  const streamText = (stream: PDFRawStream): string => {
    const bytes = Buffer.from(stream.contents);
    const compressed = stream.dict.get(PDFName.of('Filter')) === PDFName.of('FlateDecode');
    return (compressed ? inflateSync(bytes) : bytes).toString('latin1');
  };
  const contents = pdf.getPages().map((p) => {
    const value = pdf.context.lookup(p.node.get(PDFName.of('Contents')));
    const streams =
      value instanceof PDFArray ? value.asArray().map((ref) => pdf.context.lookup(ref)) : [value];
    return streams
      .filter((v): v is PDFRawStream => v instanceof PDFRawStream)
      .map(streamText)
      .join(' ');
  });
  const hex = (text: string): string => Buffer.from(text, 'latin1').toString('hex').toUpperCase();
  contents.forEach((content, i) => expect(content).toContain(hex(`Notas de la página ${i + 1}.`)));
});
