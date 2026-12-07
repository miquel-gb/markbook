import {
  type DragEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AlignHorizontalSpaceAround, ChevronDown, Ellipsis, EllipsisVertical, Shapes } from 'lucide-react';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { FormationTool } from '@shared/ops/formation';
import { FORMATION_SHAPES } from '@shared/ops/shapes';
import { EditorCanvas } from '../canvas/EditorCanvas';
import { AnnotationBar } from './AnnotationBar';
import { ContextMenu } from './ui/ContextMenu';
import { PERSON_DRAG_MIME } from '../canvas/dnd';
import { useElementSize } from '../hooks/useElementSize';
import { format, t } from '../i18n';
import { selectCurrentPage, useSongStore } from '../store/songStore';
import { clampZoom, useUiStore } from '../store/uiStore';

const PADDING = 24;
/** Strip under the stage for the annotation properties bar (always reserved, so the stage never jumps). */
const BAR_STRIP = 48;

/** Fits a 16:9 width into a box. */
export function fitStageWidth(boxWidth: number, boxHeight: number): number {
  const w = Math.max(0, boxWidth - 2 * PADDING);
  const h = Math.max(0, boxHeight - 2 * PADDING);
  return Math.floor(Math.min(w, (h * STAGE_WIDTH) / STAGE_HEIGHT));
}

/** Ctrl+wheel zoom speed (per wheel delta unit). */
const WHEEL_ZOOM_SPEED = 0.0015;

/** Point of the stage that must stay under the same screen position after a zoom. */
interface ZoomAnchor {
  clientX: number;
  clientY: number;
  /** Position inside the stage as a fraction of its size. */
  fx: number;
  fy: number;
}

/**
 * Centre zone: the current page, scaled to fit the available space and then zoomed.
 * When zoomed in, the stage scrolls (scroll bars, wheel, middle-button drag).
 */
export function StageArea() {
  const [ref, size] = useElementSize<HTMLDivElement>();
  const hasPage = useSongStore((s) => selectCurrentPage(s) !== undefined);
  const zoom = useUiStore((s) => s.zoom);
  const fitWidth = fitStageWidth(size.width, size.height - BAR_STRIP);
  const width = Math.round(fitWidth * zoom);
  const scale = width / STAGE_WIDTH;
  const zoomed = zoom > 1;
  const showStage = hasPage && fitWidth > 0;

  const scrollRef = useRef<HTMLDivElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const anchor = useRef<ZoomAnchor | null>(null);
  const previousWidth = useRef(width);

  const anchorAt = useCallback((clientX: number, clientY: number): ZoomAnchor | null => {
    const rect = stageBoxRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return {
      clientX,
      clientY,
      fx: (clientX - rect.left) / rect.width,
      fy: (clientY - rect.top) / rect.height,
    };
  }, []);

  // Zooming from the toolbar or the keyboard keeps the centre of the view in place. The store
  // notifies synchronously, before React re-renders, so the DOM still has the old size here.
  useEffect(
    () =>
      useUiStore.subscribe((state, prev) => {
        if (state.zoom === prev.zoom || anchor.current) return;
        const view = scrollRef.current?.getBoundingClientRect();
        if (view) anchor.current = anchorAt(view.left + view.width / 2, view.top + view.height / 2);
      }),
    [anchorAt],
  );

  // After the stage is resized, scroll so the anchor point is where it was.
  useLayoutEffect(() => {
    const before = previousWidth.current;
    previousWidth.current = width;
    const a = anchor.current;
    anchor.current = null;
    const scroller = scrollRef.current;
    const box = stageBoxRef.current;
    if (!a || before === width || !scroller || !box) return;
    const rect = box.getBoundingClientRect();
    scroller.scrollLeft += rect.left + a.fx * rect.width - a.clientX;
    scroller.scrollTop += rect.top + a.fy * rect.height - a.clientY;
  }, [width]);

  // Ctrl+wheel (or a trackpad pinch) zooms around the pointer. Needs a non-passive listener.
  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const onWheel = (e: WheelEvent): void => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const ui = useUiStore.getState();
      const next = clampZoom(ui.zoom * Math.exp(-e.deltaY * WHEEL_ZOOM_SPEED));
      if (next === ui.zoom) return;
      anchor.current = anchorAt(e.clientX, e.clientY);
      ui.setZoom(next);
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
    // The scroller only exists once there is a page and the area has been measured.
  }, [anchorAt, showStage]);

  // Middle-button drag pans the view.
  const onMouseDownCapture = (e: ReactMouseEvent<HTMLDivElement>): void => {
    const scroller = scrollRef.current;
    if (e.button !== 1 || !scroller) return;
    e.preventDefault();
    let last = { x: e.clientX, y: e.clientY };
    const previousCursor = scroller.style.cursor;
    scroller.style.cursor = 'grabbing';
    const onMove = (ev: MouseEvent): void => {
      scroller.scrollLeft -= ev.clientX - last.x;
      scroller.scrollTop -= ev.clientY - last.y;
      last = { x: ev.clientX, y: ev.clientY };
    };
    const onUp = (): void => {
      scroller.style.cursor = previousCursor;
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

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

  const barStrip = (
    <div className="flex shrink-0 items-end justify-center" style={{ height: BAR_STRIP }}>
      <AnnotationBar />
    </div>
  );

  return (
    <main ref={ref} className="relative flex min-w-0 flex-1 flex-col overflow-hidden bg-app">
      {showStage && (
        <>
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-auto [scrollbar-color:#34343b_transparent]"
            data-testid="stage-scroll"
            onMouseDownCapture={onMouseDownCapture}
          >
            <div
              className="flex min-h-full w-max min-w-full flex-col items-center justify-center"
              style={{ padding: zoomed ? PADDING : 0 }}
            >
              <div
                ref={stageBoxRef}
                className="relative shrink-0 overflow-hidden rounded-lg border border-line"
                data-testid="stage"
                onDragOver={onDragOver}
                onDrop={onDrop}
              >
                <EditorCanvas width={width} />
                {!zoomed && <SelectionBar />}
              </div>
              {!zoomed && barStrip}
            </div>
          </div>
          {zoomed && barStrip}
          {zoomed && <SelectionBar />}
        </>
      )}
    </main>
  );
}

const FORMATION_TOOLS: ReadonlyArray<{ id: FormationTool; label: string; icon: ReactNode }> = [
  { id: 'alignRow', label: t.selection.alignRow, icon: <Ellipsis size={16} /> },
  { id: 'alignColumn', label: t.selection.alignColumn, icon: <EllipsisVertical size={16} /> },
  { id: 'distribute', label: t.selection.distribute, icon: <AlignHorizontalSpaceAround size={16} /> },
];

/** Floating bar shown when people are selected on the stage (mockup 03). */
function SelectionBar() {
  const selected = useUiStore((s) => s.selectedPersonIds);
  const removeMarkers = useSongStore((s) => s.removeMarkers);
  const applyFormation = useSongStore((s) => s.applyFormation);
  if (selected.length === 0) return null;
  return (
    <div
      role="toolbar"
      aria-label={t.selection.bar}
      className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-line bg-raised px-3 py-1 whitespace-nowrap shadow-[0_8px_30px_rgb(0_0_0/50%)]"
    >
      <span className="mr-2 text-muted">
        {selected.length === 1 ? t.selection.countOne : format(t.selection.count, { count: selected.length })}
      </span>
      {FORMATION_TOOLS.map((tool) => (
        <button
          key={tool.id}
          type="button"
          title={tool.label}
          aria-label={tool.label}
          disabled={selected.length < 2}
          onClick={() => applyFormation(selected, tool.id)}
          className="flex h-7 w-7 items-center justify-center rounded text-muted hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-40"
        >
          {tool.icon}
        </button>
      ))}
      <ShapesButton disabled={selected.length < 2} onPick={(shape) => applyFormation(selected, shape)} />
      <span className="mx-1 h-4 w-px bg-line" aria-hidden="true" />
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

/** "Figuras" menu of the selection bar: circle, arc, diagonal, V, block. */
function ShapesButton({
  disabled,
  onPick,
}: {
  disabled: boolean;
  onPick: (shape: (typeof FORMATION_SHAPES)[number]) => void;
}) {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <button
        type="button"
        title={t.selection.shapesHint}
        aria-haspopup="menu"
        disabled={disabled}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setMenu({ x: rect.left, y: rect.bottom + 4 });
        }}
        className="flex h-7 items-center gap-1 rounded px-1.5 text-muted hover:bg-raised hover:text-fg disabled:pointer-events-none disabled:opacity-40"
      >
        <Shapes size={16} />
        {t.selection.shapes}
        <ChevronDown size={12} />
      </button>
      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          items={FORMATION_SHAPES.map((shape) => ({
            label: t.selection.shape[shape],
            onSelect: () => onPick(shape),
          }))}
          onClose={() => setMenu(null)}
        />
      )}
    </>
  );
}
