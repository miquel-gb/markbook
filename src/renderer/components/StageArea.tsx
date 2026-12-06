import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import { PageCanvas } from '../canvas/PageCanvas';
import { useElementSize } from '../hooks/useElementSize';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';

const PADDING = 24;

/** Fits a 16:9 width into a box. */
export function fitStageWidth(boxWidth: number, boxHeight: number): number {
  const w = Math.max(0, boxWidth - 2 * PADDING);
  const h = Math.max(0, boxHeight - 2 * PADDING);
  return Math.floor(Math.min(w, (h * STAGE_WIDTH) / STAGE_HEIGHT));
}

/** Centre zone: the current page, scaled to fit the available space. */
export function StageArea() {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const people = useSongStore((s) => s.song.people);
  const settings = useSongStore((s) => s.song.settings);

  const width = fitStageWidth(size.width, size.height);

  return (
    <main
      ref={ref}
      className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-app"
    >
      {page && width > 0 && (
        <div className="overflow-hidden rounded-lg border border-line" data-testid="stage">
          <PageCanvas
            width={width}
            page={page}
            pageNumber={pageIndex + 1}
            people={people}
            settings={settings}
            detail="full"
          />
        </div>
      )}
    </main>
  );
}
