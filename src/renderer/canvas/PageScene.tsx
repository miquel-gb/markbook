import { useMemo } from 'react';
import Konva from 'konva';
import { Image as KonvaImage, Layer, Line, Rect, Text } from 'react-konva';
import { fitImageRect } from '@shared/backgrounds';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Asset, Background, Page, Person, SongSettings } from '@shared/model/types';
import { AnnotationNode } from './AnnotationNode';
import { CANVAS_FONT } from './fonts';
import { MarkerNode } from './MarkerNode';
import { imageSize, useAssetImage } from './useAssetImage';

export type SceneDetail = 'full' | 'thumbnail';

export interface PageSceneProps {
  page: Page;
  pageNumber: number;
  people: readonly Person[];
  settings: SongSettings;
  /** Embedded images (backgrounds). */
  assets: readonly Asset[];
  detail: SceneDetail;
}

const GRID_COLOR = '#17191E';
const CENTER_LINE_COLOR = '#2A2D35';
const FRONT_LABEL_COLOR = '#5C616B';
const PAGE_TITLE_COLOR = '#A4A9B3';

const NUMBER_FONT_SIZE = 96;
const NUMBER_POS = { x: 44, y: 36 };

/** Content of one page, drawn in logical 1920×1080 units. The parent Stage applies the scale. */
export function PageScene({ page, pageNumber, people, settings, assets, detail }: PageSceneProps) {
  const peopleById = usePeopleById(people);
  return (
    <>
      <Layer listening={false}>
        <StageBackdrop
          page={page}
          pageNumber={pageNumber}
          settings={settings}
          assets={assets}
          detail={detail}
        />
        {page.annotations.map((a) => (
          <AnnotationNode key={a.id} annotation={a} />
        ))}
      </Layer>
      <Layer listening={false}>
        {page.markers.map((m) => {
          const person = peopleById.get(m.personId);
          if (!person) return null;
          return (
            <MarkerNode
              key={m.personId}
              person={person}
              x={m.x}
              y={m.y}
              size={settings.markerSize}
              markerStyle={settings.markerStyle}
              simplified={detail !== 'full'}
            />
          );
        })}
      </Layer>
    </>
  );
}

export function usePeopleById(people: readonly Person[]): Map<string, Person> {
  return useMemo(() => new Map(people.map((p) => [p.id, p])), [people]);
}

export interface StageBackdropProps {
  page: Page;
  pageNumber: number;
  settings: SongSettings;
  assets: readonly Asset[];
  detail: SceneDetail;
}

/** Everything under the markers: background, grid, centre line, front label and page heading. */
export function StageBackdrop({ page, pageNumber, settings, assets, detail }: StageBackdropProps) {
  const full = detail === 'full';
  const background = page.backgroundOverride ?? settings.background;
  return (
    <>
      <BackgroundRect background={background} assets={assets} />
      {full && settings.showGrid && <Grid size={settings.gridSize} />}
      {full && (
        <Line
          points={[STAGE_WIDTH / 2, 0, STAGE_WIDTH / 2, STAGE_HEIGHT]}
          stroke={CENTER_LINE_COLOR}
          strokeWidth={2}
          dash={[10, 10]}
        />
      )}
      {full && settings.stageFrontLabel && (
        <Text
          x={0}
          y={STAGE_HEIGHT - 44}
          width={STAGE_WIDTH}
          align="center"
          text={settings.stageFrontLabel}
          fontFamily={CANVAS_FONT}
          fontSize={20}
          letterSpacing={6}
          fill={FRONT_LABEL_COLOR}
        />
      )}
      {full && <PageHeading number={pageNumber} title={page.title} />}
    </>
  );
}

function BackgroundRect({ background, assets }: { background: Background; assets: readonly Asset[] }) {
  const asset = background.kind === 'image' ? assets.find((a) => a.id === background.assetId) : undefined;
  const image = useAssetImage(asset);
  const color = background.kind === 'color' ? background.color : '#000000';
  let picture = null;
  if (background.kind === 'image' && image) {
    const size = imageSize(image);
    const rect = fitImageRect(size.width, size.height, background.fit);
    picture = <KonvaImage image={image} {...rect} opacity={background.opacity} />;
  }
  return (
    <>
      <Rect x={0} y={0} width={STAGE_WIDTH} height={STAGE_HEIGHT} fill={color} />
      {picture}
    </>
  );
}

function Grid({ size }: { size: number }) {
  const lines = useMemo(() => {
    const result: number[][] = [];
    if (size <= 0) return result;
    for (let x = size; x < STAGE_WIDTH; x += size) result.push([x, 0, x, STAGE_HEIGHT]);
    for (let y = size; y < STAGE_HEIGHT; y += size) result.push([0, y, STAGE_WIDTH, y]);
    return result;
  }, [size]);
  return (
    <>
      {lines.map((points) => (
        <Line key={points.join(',')} points={points} stroke={GRID_COLOR} strokeWidth={1} />
      ))}
    </>
  );
}

function PageHeading({ number, title }: { number: number; title: string | undefined }) {
  const label = String(number);
  const numberWidth = useMemo(
    () =>
      new Konva.Text({
        text: label,
        fontSize: NUMBER_FONT_SIZE,
        fontFamily: CANVAS_FONT,
        fontStyle: 'bold',
      }).width(),
    [label],
  );
  return (
    <>
      <Text
        x={NUMBER_POS.x}
        y={NUMBER_POS.y}
        text={label}
        fontFamily={CANVAS_FONT}
        fontStyle="bold"
        fontSize={NUMBER_FONT_SIZE}
        fill="#FFFFFF"
      />
      {title && (
        <Text
          x={NUMBER_POS.x + numberWidth + 28}
          y={NUMBER_POS.y + 30}
          text={title}
          fontFamily={CANVAS_FONT}
          fontSize={30}
          fill={PAGE_TITLE_COLOR}
        />
      )}
    </>
  );
}
