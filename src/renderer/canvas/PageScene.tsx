import { useCallback, useMemo, useRef } from 'react';
import Konva from 'konva';
import { Circle, Group, Image as KonvaImage, Layer, Line, Rect, Text } from 'react-konva';
import { fitImageRect } from '@shared/backgrounds';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Asset, Background, Marker, Page, Person, SongSettings } from '@shared/model/types';
import { mapAnnotationColors } from '@shared/ops/annotations';
import { printColor } from '@shared/utils/color';
import { AnnotationNode } from './AnnotationNode';
import { CANVAS_FONT } from './fonts';
import { MarkerNode } from './MarkerNode';
import { imageSize, useAssetImage } from './useAssetImage';
import { LeavingMarkers, usePageTransition } from './usePageTransition';

export type SceneDetail = 'full' | 'thumbnail';
/** "print" = ink-saving export: white stage, outlined people, darker light colours. */
export type SceneTheme = 'screen' | 'print';

const THEMES = {
  screen: {
    base: '#000000',
    grid: '#17191E',
    centre: '#2A2D35',
    frontLabel: '#5C616B',
    number: '#FFFFFF',
    title: '#A4A9B3',
  },
  print: {
    base: '#FFFFFF',
    grid: '#E6E8EB',
    centre: '#C9CDD3',
    frontLabel: '#8A8F98',
    number: '#111317',
    title: '#555B66',
  },
} as const;

type ThemeColors = (typeof THEMES)[SceneTheme];

export interface PageSceneProps {
  page: Page;
  pageNumber: number;
  people: readonly Person[];
  settings: SongSettings;
  /** Embedded images (backgrounds). */
  assets: readonly Asset[];
  detail: SceneDetail;
  theme?: SceneTheme;
  /** Animate page changes, in seconds (presentation mode). */
  transitionDuration?: number;
  /** Positions of the previous page, drawn as dashed circles under everything else (exports). */
  ghost?: readonly Marker[];
}

const NUMBER_FONT_SIZE = 96;
const NUMBER_POS = { x: 44, y: 36 };

/** Content of one page, drawn in logical 1920×1080 units. The parent Stage applies the scale. */
export function PageScene({
  page,
  pageNumber,
  people,
  settings,
  assets,
  detail,
  theme = 'screen',
  transitionDuration,
  ghost,
}: PageSceneProps) {
  const peopleById = usePeopleById(people);
  const print = theme === 'print';
  if (transitionDuration) {
    return (
      <>
        <Layer listening={false}>
          <StageBackdrop
            page={page}
            pageNumber={pageNumber}
            settings={settings}
            assets={assets}
            detail={detail}
            theme={theme}
          />
          {page.annotations.map((a) => (
            <AnnotationNode key={a.id} annotation={a} />
          ))}
        </Layer>
        <AnimatedMarkerLayer
          page={page}
          peopleById={peopleById}
          settings={settings}
          duration={transitionDuration}
        />
      </>
    );
  }
  return (
    <>
      <Layer listening={false}>
        <StageBackdrop
          page={page}
          pageNumber={pageNumber}
          settings={settings}
          assets={assets}
          detail={detail}
          theme={theme}
        />
        {ghost && (
          <GhostMarkers
            markers={ghost}
            peopleById={peopleById}
            markerSize={settings.markerSize}
            print={print}
          />
        )}
        {page.annotations.map((a) => (
          <AnnotationNode key={a.id} annotation={print ? mapAnnotationColors(a, printColor) : a} />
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
              print={print}
            />
          );
        })}
      </Layer>
    </>
  );
}

/**
 * Where people stood on the previous page: a dashed circle in each person's colour, a little
 * smaller than a marker. Used by the editor's "Ver página anterior" and by exports.
 */
export function GhostMarkers({
  markers,
  peopleById,
  markerSize,
  print = false,
}: {
  markers: readonly Marker[];
  peopleById: ReadonlyMap<string, Person>;
  markerSize: number;
  print?: boolean;
}) {
  return (
    <>
      {markers.map((m) => {
        const person = peopleById.get(m.personId);
        return person ? (
          <Circle
            key={m.personId}
            x={m.x}
            y={m.y}
            radius={markerSize / 2 - 2}
            stroke={print ? printColor(person.color) : person.color}
            strokeWidth={3}
            dash={[8, 7]}
            opacity={print ? 0.7 : 0.5}
          />
        ) : null;
      })}
    </>
  );
}

/** Markers in positioned groups, gliding to their new places when the page changes. */
function AnimatedMarkerLayer({
  page,
  peopleById,
  settings,
  duration,
}: {
  page: Page;
  peopleById: ReadonlyMap<string, Person>;
  settings: SongSettings;
  duration: number;
}) {
  const nodes = useRef(new Map<string, Konva.Node>());
  const getNode = useCallback((personId: string) => nodes.current.get(personId), []);
  const { leaving, registerLeaving } = usePageTransition(page, { enabled: true, duration, getNode });
  const marker = (person: Person) => (
    <MarkerNode person={person} x={0} y={0} size={settings.markerSize} markerStyle={settings.markerStyle} />
  );
  return (
    <Layer listening={false}>
      <LeavingMarkers leaving={leaving} peopleById={peopleById} register={registerLeaving} render={marker} />
      {page.markers.map((m) => {
        const person = peopleById.get(m.personId);
        if (!person) return null;
        return (
          <Group
            key={m.personId}
            x={m.x}
            y={m.y}
            ref={(node) => {
              if (node) nodes.current.set(m.personId, node);
              else nodes.current.delete(m.personId);
            }}
          >
            {marker(person)}
          </Group>
        );
      })}
    </Layer>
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
  theme?: SceneTheme;
}

/** Everything under the markers: background, grid, centre line, front label and page heading. */
export function StageBackdrop({
  page,
  pageNumber,
  settings,
  assets,
  detail,
  theme = 'screen',
}: StageBackdropProps) {
  const full = detail === 'full';
  const colors: ThemeColors = THEMES[theme];
  const background = page.backgroundOverride ?? settings.background;
  return (
    <>
      <BackgroundRect background={background} assets={assets} base={theme === 'print' ? colors.base : null} />
      {full && settings.showGrid && <Grid size={settings.gridSize} color={colors.grid} />}
      {full && (
        <Line
          points={[STAGE_WIDTH / 2, 0, STAGE_WIDTH / 2, STAGE_HEIGHT]}
          stroke={colors.centre}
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
          fill={colors.frontLabel}
        />
      )}
      {full && (
        <PageHeading
          number={pageNumber}
          title={page.title}
          numberColor={colors.number}
          titleColor={colors.title}
        />
      )}
    </>
  );
}

function BackgroundRect({
  background,
  assets,
  base,
}: {
  background: Background;
  assets: readonly Asset[];
  /** Forces the background colour (print theme); null keeps the song's colour. */
  base: string | null;
}) {
  const asset = background.kind === 'image' ? assets.find((a) => a.id === background.assetId) : undefined;
  const image = useAssetImage(asset);
  const color = base ?? (background.kind === 'color' ? background.color : '#000000');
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

function Grid({ size, color }: { size: number; color: string }) {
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
        <Line key={points.join(',')} points={points} stroke={color} strokeWidth={1} />
      ))}
    </>
  );
}

function PageHeading({
  number,
  title,
  numberColor,
  titleColor,
}: {
  number: number;
  title: string | undefined;
  numberColor: string;
  titleColor: string;
}) {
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
        fill={numberColor}
      />
      {title && (
        <Text
          x={NUMBER_POS.x + numberWidth + 28}
          y={NUMBER_POS.y + 30}
          text={title}
          fontFamily={CANVAS_FONT}
          fontSize={30}
          fill={titleColor}
        />
      )}
    </>
  );
}
