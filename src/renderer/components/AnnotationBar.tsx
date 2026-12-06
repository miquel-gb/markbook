import type { ReactNode } from 'react';
import { BringToFront, Circle, SendToBack, Spline, Square, Trash2 } from 'lucide-react';
import type { Annotation, AnnotationType } from '@shared/model/types';
import {
  ANNOTATION_PALETTE,
  annotationColor,
  type AnnotationStylePatch,
  FONT_SIZES,
  STROKE_WIDTHS,
} from '@shared/ops/annotations';
import { removeSelection } from '../actions';
import { format, t } from '../i18n';
import { selectCurrentPage, useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';
import { DEFAULT_SHAPE_STROKE } from '../canvas/AnnotationNode';

const STROKE_LABELS = [t.annotations.strokeThin, t.annotations.strokeMedium, t.annotations.strokeThick];
/** Shape fills are the stroke colour, mostly transparent. */
const FILL_ALPHA = '40';

interface Current {
  color: string;
  strokeWidth: number;
  dashed: boolean;
  curved: boolean;
  fontSize: number;
  filled: boolean;
}

function currentOf(a: Annotation | undefined, fallback: Current): Current {
  if (!a) return fallback;
  switch (a.type) {
    case 'text':
      return { ...fallback, color: a.color, fontSize: a.fontSize };
    case 'arrow':
      return { ...fallback, color: a.color, strokeWidth: a.strokeWidth, dashed: a.dashed, curved: a.curved };
    case 'line':
      return { ...fallback, color: a.color, strokeWidth: a.strokeWidth, dashed: a.dashed };
    default:
      return {
        ...fallback,
        color: annotationColor(a),
        strokeWidth: a.strokeWidth ?? DEFAULT_SHAPE_STROKE,
        dashed: a.dashed ?? false,
        filled: a.fill !== undefined,
      };
  }
}

/**
 * Floating properties panel: colour, width, dashes… of the selected annotations, or of the
 * next one to be drawn while a drawing tool is active.
 */
export function AnnotationBar() {
  const tool = useUiStore((s) => s.tool);
  const style = useUiStore((s) => s.annotationStyle);
  const shapeKind = useUiStore((s) => s.shapeKind);
  const selectedIds = useUiStore((s) => s.selectedAnnotationIds);
  const page = useSongStore(selectCurrentPage);

  const selected = (page?.annotations ?? []).filter((a) => selectedIds.includes(a.id));
  const drawing = tool !== 'select';
  if (!drawing && selected.length === 0) return null;

  let types: Set<AnnotationType>;
  if (drawing) types = new Set([tool === 'rect' ? shapeKind : tool]);
  else types = new Set(selected.map((a) => a.type));
  const hasShapes = types.has('rect') || types.has('ellipse');
  const hasStroke = hasShapes || types.has('arrow') || types.has('line');
  const onlyShapes = hasShapes && [...types].every((x) => x === 'rect' || x === 'ellipse');

  const fallback: Current = { ...style, curved: false, filled: false };
  const current = currentOf(drawing ? undefined : selected[0], fallback);
  const currentShape = drawing
    ? shapeKind
    : selected.find((a) => a.type === 'rect' || a.type === 'ellipse')?.type;

  const apply = (patch: AnnotationStylePatch): void => {
    const ui = useUiStore.getState();
    // The look chosen becomes the default for the next annotations.
    const { color, strokeWidth, dashed, fontSize } = patch;
    ui.setAnnotationStyle({
      ...(color !== undefined ? { color } : {}),
      ...(strokeWidth !== undefined ? { strokeWidth } : {}),
      ...(dashed !== undefined ? { dashed } : {}),
      ...(fontSize !== undefined ? { fontSize } : {}),
    });
    if (patch.shapeKind) ui.setShapeKind(patch.shapeKind);
    if (!drawing && selected.length) {
      // Keep fills in step with the new colour.
      const filledColor = color && current.filled ? { fill: `${color}${FILL_ALPHA}` } : {};
      useSongStore.getState().styleAnnotations(
        selected.map((a) => a.id),
        { ...patch, ...filledColor },
      );
    }
  };

  const drawHint = drawing ? t.annotations.drawHint[tool] : null;

  return (
    <div
      role="toolbar"
      aria-label={t.annotations.bar}
      onMouseDown={(e) => e.preventDefault()}
      className="flex items-center gap-2 rounded-lg border border-line bg-panel px-2.5 py-1 shadow-lg"
    >
      <div className="flex items-center gap-1" role="group" aria-label={t.annotations.color}>
        {ANNOTATION_PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            title={format(t.annotations.colorNamed, { color: c })}
            aria-label={format(t.annotations.colorNamed, { color: c })}
            aria-pressed={current.color.toUpperCase() === c}
            onClick={() => apply({ color: c })}
            className={`h-5 w-5 rounded-full border ${
              current.color.toUpperCase() === c ? 'border-fg ring-2 ring-accent/70' : 'border-white/20'
            }`}
            style={{ background: c }}
          />
        ))}
      </div>

      {hasStroke && (
        <>
          <Divider />
          <div className="flex items-center gap-0.5" role="group" aria-label={t.annotations.strokeWidth}>
            {STROKE_WIDTHS.map((w, i) => (
              <BarButton
                key={w}
                label={STROKE_LABELS[i] ?? String(w)}
                active={current.strokeWidth === w}
                onClick={() => apply({ strokeWidth: w })}
              >
                <span className="block w-4 rounded-full bg-current" style={{ height: Math.max(1, w / 2) }} />
              </BarButton>
            ))}
          </div>
          <BarButton
            label={t.annotations.dashed}
            active={current.dashed}
            onClick={() => apply({ dashed: !current.dashed })}
          >
            <span className="block w-4 border-t-2 border-dashed border-current" />
          </BarButton>
        </>
      )}

      {types.has('arrow') && (
        <BarButton
          label={t.annotations.curved}
          active={current.curved}
          onClick={() => apply({ curved: !current.curved })}
        >
          <Spline size={15} />
        </BarButton>
      )}

      {onlyShapes && (
        <>
          <Divider />
          <BarButton
            label={t.annotations.rect}
            active={currentShape === 'rect'}
            onClick={() => apply({ shapeKind: 'rect' })}
          >
            <Square size={15} />
          </BarButton>
          <BarButton
            label={t.annotations.ellipse}
            active={currentShape === 'ellipse'}
            onClick={() => apply({ shapeKind: 'ellipse' })}
          >
            <Circle size={15} />
          </BarButton>
          {!drawing && (
            <BarButton
              label={t.annotations.fill}
              active={current.filled}
              onClick={() => apply({ fill: current.filled ? null : `${current.color}${FILL_ALPHA}` })}
            >
              <span className="block h-3.5 w-3.5 rounded-sm border-2 border-current bg-current/40" />
            </BarButton>
          )}
        </>
      )}

      {types.has('text') && (
        <>
          <Divider />
          <div className="flex items-center gap-0.5" role="group" aria-label={t.annotations.fontSize}>
            {FONT_SIZES.map((size) => (
              <BarButton
                key={size}
                label={`${t.annotations.fontSize}: ${size}`}
                active={current.fontSize === size}
                onClick={() => apply({ fontSize: size })}
              >
                <span className="font-semibold" style={{ fontSize: 9 + (size / 72) * 8 }}>
                  A
                </span>
              </BarButton>
            ))}
          </div>
        </>
      )}

      {!drawing && (
        <>
          <Divider />
          <BarButton
            label={t.annotations.bringToFront}
            onClick={() => useSongStore.getState().reorderAnnotations(selectedIds, 'front')}
          >
            <BringToFront size={15} />
          </BarButton>
          <BarButton
            label={t.annotations.sendToBack}
            onClick={() => useSongStore.getState().reorderAnnotations(selectedIds, 'back')}
          >
            <SendToBack size={15} />
          </BarButton>
          <BarButton label={t.annotations.delete} onClick={removeSelection}>
            <Trash2 size={15} />
          </BarButton>
        </>
      )}

      {drawHint && (
        <>
          <Divider />
          <span className="px-1 text-[12px] text-muted">{drawHint}</span>
        </>
      )}
    </div>
  );
}

interface BarButtonProps {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function BarButton({ label, active, onClick, children }: BarButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`flex h-7 min-w-7 items-center justify-center rounded px-1 ${
        active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-fg'
      }`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-0.5 h-4 w-px bg-line" aria-hidden="true" />;
}
