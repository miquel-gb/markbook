import { memo } from 'react';
import { Stage } from 'react-konva';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import { PageScene, type PageSceneProps } from './PageScene';

export interface PageCanvasProps extends PageSceneProps {
  /** Rendered width in CSS pixels; height follows the 16:9 ratio. */
  width: number;
}

/** A Konva Stage showing one page, scaled from logical units to the given width. */
export const PageCanvas = memo(function PageCanvas({ width, ...scene }: PageCanvasProps) {
  const scale = width / STAGE_WIDTH;
  const height = Math.round(STAGE_HEIGHT * scale);
  return (
    <Stage width={Math.round(width)} height={height} scaleX={scale} scaleY={scale} listening={false}>
      <PageScene {...scene} />
    </Stage>
  );
});
