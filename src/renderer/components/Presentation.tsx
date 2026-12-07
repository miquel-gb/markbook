import { useEffect, useState } from 'react';
import { Stage } from 'react-konva';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import { PageScene } from '../canvas/PageScene';
import { useElementSize } from '../hooks/useElementSize';
import { format, t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';
import { PRESENTATION_TRANSITION_S } from '../canvas/usePageTransition';

export function PresentationHost() {
  const presenting = useDialogStore((s) => s.presenting);
  return presenting ? <Presentation /> : null;
}

export function startPresentation(): void {
  useDialogStore.getState().setPresenting(true);
}

const NEXT_KEYS = new Set(['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter']);
const PREVIOUS_KEYS = new Set(['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace']);

/**
 * Full-screen presentation of the song's pages, for rehearsals with a projector or a tablet.
 * Starts on the current page; leaving it makes the last page shown the current one.
 */
function Presentation() {
  const song = useSongStore((s) => s.song);
  const animatePages = useUiStore((s) => s.animatePages);
  const [index, setIndex] = useState(() =>
    Math.max(
      0,
      song.pages.findIndex((p) => p.id === useSongStore.getState().currentPageId),
    ),
  );
  const [ref, size] = useElementSize<HTMLDivElement>();
  const total = song.pages.length;
  const pageIndex = Math.min(index, total - 1);
  const page = song.pages[pageIndex];

  useEffect(() => {
    void window.markbook.setFullScreen(true);
    return () => void window.markbook.setFullScreen(false);
  }, []);

  useEffect(() => {
    const exit = (): void => {
      const shown = useSongStore.getState().song.pages[pageIndex];
      if (shown) useSongStore.getState().setCurrentPage(shown.id);
      useDialogStore.getState().setPresenting(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      let handled = true;
      if (e.key === 'Escape' || e.key === 'F5') exit();
      else if (NEXT_KEYS.has(e.key)) setIndex(Math.min(pageIndex + 1, total - 1));
      else if (PREVIOUS_KEYS.has(e.key)) setIndex(Math.max(pageIndex - 1, 0));
      else if (e.key === 'Home') setIndex(0);
      else if (e.key === 'End') setIndex(total - 1);
      else handled = false;
      if (handled) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [pageIndex, total]);

  const scale = Math.min(size.width / STAGE_WIDTH, size.height / STAGE_HEIGHT) || 0;

  return (
    <div
      role="dialog"
      aria-label={t.presentation.label}
      className="fixed inset-0 z-[60] flex flex-col bg-black"
      onClick={() => setIndex(Math.min(pageIndex + 1, total - 1))}
      onContextMenu={(e) => {
        e.preventDefault();
        setIndex(Math.max(pageIndex - 1, 0));
      }}
    >
      <div ref={ref} className="flex min-h-0 flex-1 items-center justify-center">
        {page && scale > 0 && (
          <Stage
            width={STAGE_WIDTH * scale}
            height={STAGE_HEIGHT * scale}
            scaleX={scale}
            scaleY={scale}
            listening={false}
          >
            <PageScene
              page={page}
              pageNumber={pageIndex + 1}
              people={song.people}
              settings={song.settings}
              assets={song.assets}
              detail="full"
              {...(animatePages ? { transitionDuration: PRESENTATION_TRANSITION_S } : {})}
            />
          </Stage>
        )}
      </div>
      <div className="flex h-8 shrink-0 items-center justify-between px-4 text-[12px] text-faint">
        <span data-testid="presentation-page">
          {format(t.status.pageOf, { current: pageIndex + 1, total })}
        </span>
        <span>{t.presentation.hint}</span>
      </div>
    </div>
  );
}
