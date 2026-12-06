import type { DragEvent } from 'react';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import { EditorCanvas } from '../canvas/EditorCanvas';
import { AnnotationBar } from './AnnotationBar';
import { PERSON_DRAG_MIME } from '../canvas/dnd';
import { useElementSize } from '../hooks/useElementSize';
import { format, t } from '../i18n';
import { selectCurrentPage, useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';

const PADDING = 24;
/** Strip under the stage for the annotation properties bar (always reserved, so the stage never jumps). */
const BAR_STRIP = 48;

/** Fits a 16:9 width into a box. */
export function fitStageWidth(boxWidth: number, boxHeight: number): number {
  const w = Math.max(0, boxWidth - 2 * PADDING);
  const h = Math.max(0, boxHeight - 2 * PADDING);
  return Math.floor(Math.min(w, (h * STAGE_WIDTH) / STAGE_HEIGHT));
}

/** Centre zone: the current page, scaled to fit the available space. */
export function StageArea() {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const hasPage = useSongStore((s) => selectCurrentPage(s) !== undefined);
  const width = fitStageWidth(size.width, size.height - BAR_STRIP);
  const scale = width / STAGE_WIDTH;

  const onDragOver = (e: DragEvent<HTMLDivElement>): void => {
    if (e.dataTransfer.types.includes(PERSON_DRAG_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    const personId = e.dataTransfer.getData(PERSON_DRAG_MIME);
    if (!personId || scale <= 0) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;
    useSongStore.getState().placeMarkers([{ personId, x, y }]);
    const ui = useUiStore.getState();
    ui.setSelectedPersons([personId]);
    ui.setFocusZone('stage');
  };

  return (
    <main
      ref={ref}
      className="relative flex min-w-0 flex-1 items-center justify-center overflow-hidden bg-app"
    >
      {hasPage && width > 0 && (
        <div className="flex flex-col items-center">
          <div
            className="relative overflow-hidden rounded-lg border border-line"
            data-testid="stage"
            onDragOver={onDragOver}
            onDrop={onDrop}
          >
            <EditorCanvas width={width} />
            <SelectionBar />
          </div>
          <div className="flex items-end justify-center" style={{ height: BAR_STRIP }}>
            <AnnotationBar />
          </div>
        </div>
      )}
    </main>
  );
}

/** Floating bar shown when people are selected on the stage. */
function SelectionBar() {
  const selected = useUiStore((s) => s.selectedPersonIds);
  const removeMarkers = useSongStore((s) => s.removeMarkers);
  if (selected.length === 0) return null;
  return (
    <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-lg border border-line bg-panel/95 px-3 py-1.5 shadow-lg">
      <span className="text-muted">
        {selected.length === 1 ? t.selection.countOne : format(t.selection.count, { count: selected.length })}
      </span>
      <span className="h-4 w-px bg-line" aria-hidden="true" />
      <button
        type="button"
        className="rounded px-1.5 py-0.5 hover:bg-raised"
        onClick={() => {
          removeMarkers(selected);
          useUiStore.getState().setSelectedPersons([]);
        }}
      >
        {t.selection.removeFromPage}
      </button>
    </div>
  );
}
