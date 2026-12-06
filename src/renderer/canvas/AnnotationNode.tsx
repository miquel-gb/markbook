import { memo } from 'react';
import type Konva from 'konva';
import { Arrow, Ellipse, Group, Line, Rect, Text } from 'react-konva';
import type { Annotation } from '@shared/model/types';
import { CANVAS_FONT } from './fonts';

/** Stroke width of shapes saved without one (the original spec had no width for shapes). */
export const DEFAULT_SHAPE_STROKE = 4;
/** Extra clickable width around thin lines, in logical units. */
const HIT_PADDING = 16;
/** Text box padding, so the in-place editor lines up with the drawn text. */
export const TEXT_PADDING = 4;
export const TEXT_LINE_HEIGHT = 1.2;

export function dashFor(dashed: boolean | undefined, strokeWidth: number): number[] | undefined {
  return dashed ? [strokeWidth * 3, strokeWidth * 2.5] : undefined;
}

export interface AnnotationNodeProps {
  annotation: Annotation;
  /**
   * Receives the node that carries the annotation's own geometry: the positioned group of
   * text and shapes (for the resize/rotate handles) or the Arrow/Line (for endpoint editing).
   */
  nodeRef?: (node: Konva.Node | null) => void;
  /** Hide while the text is being edited in place. */
  hidden?: boolean;
}

/** Draws one annotation in logical stage units (absolute coordinates). */
export const AnnotationNode = memo(function AnnotationNode({
  annotation: a,
  nodeRef,
  hidden,
}: AnnotationNodeProps) {
  const ref = nodeRef as ((node: Konva.Group | null) => void) | undefined;
  switch (a.type) {
    case 'text':
      return (
        <Group ref={ref} x={a.x} y={a.y} rotation={a.rotation} visible={!hidden}>
          <Text
            text={a.text}
            fontFamily={CANVAS_FONT}
            fontStyle="bold"
            fontSize={a.fontSize}
            lineHeight={TEXT_LINE_HEIGHT}
            padding={TEXT_PADDING}
            fill={a.color}
          />
        </Group>
      );
    case 'arrow': {
      const pointer = a.strokeWidth * 3 + 8;
      return (
        <Arrow
          ref={nodeRef}
          points={a.points}
          tension={a.curved ? 0.5 : 0}
          stroke={a.color}
          fill={a.color}
          strokeWidth={a.strokeWidth}
          hitStrokeWidth={a.strokeWidth + HIT_PADDING}
          dash={dashFor(a.dashed, a.strokeWidth)}
          pointerLength={pointer}
          pointerWidth={pointer}
          lineCap="round"
          lineJoin="round"
        />
      );
    }
    case 'line':
      return (
        <Line
          ref={nodeRef}
          points={a.points}
          stroke={a.color}
          strokeWidth={a.strokeWidth}
          hitStrokeWidth={a.strokeWidth + HIT_PADDING}
          dash={dashFor(a.dashed, a.strokeWidth)}
          lineCap="round"
        />
      );
    case 'rect':
    case 'ellipse': {
      const strokeWidth = a.strokeWidth ?? DEFAULT_SHAPE_STROKE;
      const common = {
        stroke: a.stroke,
        strokeWidth,
        hitStrokeWidth: strokeWidth + HIT_PADDING,
        dash: dashFor(a.dashed, strokeWidth),
        ...(a.fill ? { fill: a.fill } : {}),
      };
      return (
        <Group ref={ref} x={a.x} y={a.y} rotation={a.rotation}>
          {a.type === 'rect' ? (
            <Rect width={a.w} height={a.h} cornerRadius={6} {...common} />
          ) : (
            <Ellipse x={a.w / 2} y={a.h / 2} radiusX={a.w / 2} radiusY={a.h / 2} {...common} />
          )}
        </Group>
      );
    }
  }
});
