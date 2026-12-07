/**
 * Off-screen rendering of a page to a bitmap, for PDF and PNG export and the export preview.
 * The page is drawn with the same PageScene as the editor, into a detached Konva stage.
 */
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import type Konva from 'konva';
import { Stage } from 'react-konva';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Song } from '@shared/model/types';
import { pageWithTravelArrows } from '@shared/ops/formation';
import { PageScene, type SceneTheme } from '../canvas/PageScene';
import { preloadAsset } from '../canvas/useAssetImage';

/** Decodes every embedded image, so the scene draws them on its first render. */
export async function preloadSongAssets(song: Song): Promise<void> {
  await Promise.all(song.assets.map((a) => preloadAsset(a).catch(() => undefined)));
}

/** What to draw from the previous page, besides the page itself. */
export interface PreviousPageLayers {
  /** Each person's path from the previous page. */
  travelPaths: boolean;
  /** Where people stood on the previous page, as dashed circles. */
  previousPositions: boolean;
}

/**
 * Draws page `pageIndex` of `song` at `pixelRatio` × 1920×1080 and returns the canvas, with the
 * travel paths and positions from the previous page as asked. Call `preloadSongAssets` first.
 */
export function renderPageCanvas(
  song: Song,
  pageIndex: number,
  pixelRatio: number,
  theme: SceneTheme,
  previous: PreviousPageLayers = { travelPaths: false, previousPositions: false },
): HTMLCanvasElement {
  const page = previous.travelPaths ? pageWithTravelArrows(song, pageIndex) : song.pages[pageIndex];
  const ghost = previous.previousPositions ? song.pages[pageIndex - 1]?.markers : undefined;
  if (!page) throw new Error(`No page ${pageIndex}`);
  const host = document.createElement('div');
  const root = createRoot(host);
  let stage: Konva.Stage | null = null;
  try {
    flushSync(() => {
      root.render(
        <Stage
          width={STAGE_WIDTH}
          height={STAGE_HEIGHT}
          ref={(s) => {
            stage = s;
          }}
        >
          <PageScene
            page={page}
            pageNumber={pageIndex + 1}
            people={song.people}
            settings={song.settings}
            assets={song.assets}
            detail="full"
            theme={theme}
            ghost={ghost}
          />
        </Stage>,
      );
    });
    const rendered = stage as Konva.Stage | null;
    if (!rendered) throw new Error('Stage did not render');
    return rendered.toCanvas({ pixelRatio });
  } finally {
    root.unmount();
  }
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Cannot encode PNG'));
        return;
      }
      blob
        .arrayBuffer()
        .then((buffer) => resolve(new Uint8Array(buffer)))
        .catch(reject);
    }, 'image/png');
  });
}

/** Lets the UI repaint (progress) between pages of a long export. */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}
