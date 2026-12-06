import { memo, useCallback, useEffect, useRef, useState } from 'react';
import type Konva from 'konva';
import { Circle, Group, Label, Layer, Rect, Stage, Tag, Text } from 'react-konva';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { ID, MarkerStyle, Person } from '@shared/model/types';
import type { Point } from '@shared/ops/markers';
import {
  selectCurrentPage,
  selectCurrentPageIndex,
  selectPreviousPage,
  useSongStore,
} from '../store/songStore';
import { useUiStore } from '../store/uiStore';
import { CANVAS_FONT } from './fonts';
import { MarkerNode } from './MarkerNode';
import { StageBackdrop, usePeopleById } from './PageScene';

const ACCENT = '#8AB4FF';
/** Below this size (logical units) a rubber-band drag counts as a click on the empty stage. */
const MIN_BAND = 6;

interface Band {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  additive: boolean;
}

interface DragState {
  anchorId: ID;
  start: Map<ID, Point>;
}

function isAdditive(evt: MouseEvent): boolean {
  return evt.shiftKey || evt.ctrlKey || evt.metaKey;
}

/** Interactive stage of the current page: drag markers, select with click or rubber band. */
export function EditorCanvas({ width }: { width: number }) {
  const scale = width / STAGE_WIDTH;
  const height = Math.round(STAGE_HEIGHT * scale);

  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const previousPage = useSongStore(selectPreviousPage);
  const people = useSongStore((s) => s.song.people);
  const settings = useSongStore((s) => s.song.settings);
  const ghostEnabled = useUiStore((s) => s.ghostEnabled);
  const selectedIds = useUiStore((s) => s.selectedPersonIds);
  const tool = useUiStore((s) => s.tool);
  const peopleById = usePeopleById(people);

  const stageRef = useRef<Konva.Stage>(null);
  const nodes = useRef(new Map<ID, Konva.Group>());
  const drag = useRef<DragState | null>(null);
  const [band, setBand] = useState<Band | null>(null);
  const bandRef = useRef<Band | null>(null);
  const [hoveredId, setHoveredId] = useState<ID | null>(null);
  const [dragging, setDragging] = useState(false);

  const draggable = tool === 'select';
  const selected = new Set(selectedIds);

  const setCursor = (cursor: string): void => {
    const container = stageRef.current?.container();
    if (container) container.style.cursor = cursor;
  };

  // ── Marker handlers (stable: they read fresh state from the stores) ──────────────────────
  const registerNode = useCallback((personId: ID, node: Konva.Group | null) => {
    if (node) nodes.current.set(personId, node);
    else nodes.current.delete(personId);
  }, []);

  const onMarkerMouseDown = useCallback((personId: ID, evt: MouseEvent) => {
    const ui = useUiStore.getState();
    ui.setFocusZone('stage');
    const current = ui.selectedPersonIds;
    if (isAdditive(evt)) {
      ui.setSelectedPersons(
        current.includes(personId) ? current.filter((id) => id !== personId) : [...current, personId],
      );
    } else if (!current.includes(personId)) {
      ui.setSelectedPersons([personId]);
    }
  }, []);

  const onMarkerClick = useCallback((personId: ID, evt: MouseEvent) => {
    // A plain click on one marker of a multi-selection keeps only that marker.
    if (!isAdditive(evt)) useUiStore.getState().setSelectedPersons([personId]);
  }, []);

  const onDragStart = useCallback((personId: ID) => {
    const ui = useUiStore.getState();
    let ids = ui.selectedPersonIds;
    if (!ids.includes(personId)) {
      ids = [...ids, personId];
      ui.setSelectedPersons(ids);
    }
    const markers = selectCurrentPage(useSongStore.getState())?.markers ?? [];
    const start = new Map<ID, Point>();
    for (const m of markers) if (ids.includes(m.personId)) start.set(m.personId, { x: m.x, y: m.y });
    drag.current = { anchorId: personId, start };
    setDragging(true);
    setHoveredId(null);
  }, []);

  const onDragMove = useCallback((personId: ID) => {
    const state = drag.current;
    const anchor = nodes.current.get(personId);
    const origin = state?.start.get(personId);
    if (!state || !anchor || !origin) return;
    const dx = anchor.x() - origin.x;
    const dy = anchor.y() - origin.y;
    for (const [id, p] of state.start) {
      if (id !== personId) nodes.current.get(id)?.position({ x: p.x + dx, y: p.y + dy });
    }
  }, []);

  const onDragEnd = useCallback((personId: ID) => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    const anchor = nodes.current.get(personId);
    const origin = state?.start.get(personId);
    if (!state || !anchor || !origin) return;
    const dx = anchor.x() - origin.x;
    const dy = anchor.y() - origin.y;
    const moves = [...state.start].map(([id, p]) => ({ personId: id, x: p.x + dx, y: p.y + dy }));
    useSongStore.getState().moveMarkers(moves);
    // Re-sync Konva nodes with the stored (clamped) positions: React may not re-render if unchanged.
    const markers = selectCurrentPage(useSongStore.getState())?.markers ?? [];
    for (const m of markers) {
      if (state.start.has(m.personId)) nodes.current.get(m.personId)?.position({ x: m.x, y: m.y });
    }
  }, []);

  const onHover = useCallback((personId: ID | null) => {
    if (drag.current) return;
    setHoveredId(personId);
  }, []);

  // ── Rubber-band selection on the empty stage ─────────────────────────────────────────────
  const finishBand = useCallback(() => {
    const b = bandRef.current;
    bandRef.current = null;
    setBand(null);
    if (!b) return;
    const ui = useUiStore.getState();
    const [minX, maxX] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)];
    const [minY, maxY] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
    if (maxX - minX < MIN_BAND && maxY - minY < MIN_BAND) {
      if (!b.additive) ui.setSelectedPersons([]);
      return;
    }
    const markers = selectCurrentPage(useSongStore.getState())?.markers ?? [];
    const inside = markers
      .filter((m) => m.x >= minX && m.x <= maxX && m.y >= minY && m.y <= maxY)
      .map((m) => m.personId);
    ui.setSelectedPersons(b.additive ? [...new Set([...ui.selectedPersonIds, ...inside])] : inside);
  }, []);

  useEffect(() => {
    const onUp = (): void => finishBand();
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [finishBand]);

  const pointer = (): Point | null => stageRef.current?.getRelativePointerPosition() ?? null;

  const onStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    useUiStore.getState().setFocusZone('stage');
    if (e.target !== e.target.getStage() || tool !== 'select' || e.evt.button !== 0) return;
    const p = pointer();
    if (!p) return;
    const b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: isAdditive(e.evt) };
    bandRef.current = b;
    setBand(b);
  };

  const onStageMouseMove = (): void => {
    const b = bandRef.current;
    const p = pointer();
    if (!b || !p) return;
    const next = { ...b, x1: p.x, y1: p.y };
    bandRef.current = next;
    setBand(next);
  };

  if (!page) return null;
  const radius = settings.markerSize / 2;
  const hovered = hoveredId && !dragging ? page.markers.find((m) => m.personId === hoveredId) : undefined;
  const hoveredPerson = hovered ? peopleById.get(hovered.personId) : undefined;

  return (
    <Stage
      ref={stageRef}
      width={Math.round(width)}
      height={height}
      scaleX={scale}
      scaleY={scale}
      onMouseDown={onStageMouseDown}
      onMouseMove={onStageMouseMove}
    >
      <Layer listening={false}>
        <StageBackdrop page={page} pageNumber={pageIndex + 1} settings={settings} detail="full" />
        {ghostEnabled &&
          previousPage?.markers.map((m) => {
            const person = peopleById.get(m.personId);
            return person ? (
              <Circle
                key={m.personId}
                x={m.x}
                y={m.y}
                radius={radius - 2}
                stroke={person.color}
                strokeWidth={3}
                dash={[8, 7]}
                opacity={0.5}
              />
            ) : null;
          })}
      </Layer>
      <Layer>
        {page.markers.map((m) => {
          const person = peopleById.get(m.personId);
          if (!person) return null;
          return (
            <InteractiveMarker
              key={m.personId}
              person={person}
              x={m.x}
              y={m.y}
              size={settings.markerSize}
              markerStyle={settings.markerStyle}
              selected={selected.has(m.personId)}
              draggable={draggable}
              registerNode={registerNode}
              onMouseDown={onMarkerMouseDown}
              onClick={onMarkerClick}
              onDragStart={onDragStart}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
              onHover={onHover}
              setCursor={setCursor}
            />
          );
        })}
      </Layer>
      <Layer listening={false}>
        {band && (
          <Rect
            x={Math.min(band.x0, band.x1)}
            y={Math.min(band.y0, band.y1)}
            width={Math.abs(band.x1 - band.x0)}
            height={Math.abs(band.y1 - band.y0)}
            stroke={ACCENT}
            strokeWidth={2}
            dash={[8, 6]}
            fill="rgba(138,180,255,0.08)"
          />
        )}
        {hovered && hoveredPerson && (
          <Label x={hovered.x} y={hovered.y - radius - 14}>
            <Tag
              fill="#1A1C22"
              stroke="#2E323B"
              strokeWidth={1.5}
              cornerRadius={8}
              pointerDirection="down"
              pointerWidth={16}
              pointerHeight={9}
            />
            <Text
              text={hoveredPerson.name}
              fontFamily={CANVAS_FONT}
              fontSize={24}
              padding={12}
              fill="#E6E8EC"
            />
          </Label>
        )}
      </Layer>
    </Stage>
  );
}

interface InteractiveMarkerProps {
  person: Person;
  x: number;
  y: number;
  size: number;
  markerStyle: MarkerStyle;
  selected: boolean;
  draggable: boolean;
  registerNode: (personId: ID, node: Konva.Group | null) => void;
  onMouseDown: (personId: ID, evt: MouseEvent) => void;
  onClick: (personId: ID, evt: MouseEvent) => void;
  onDragStart: (personId: ID) => void;
  onDragMove: (personId: ID) => void;
  onDragEnd: (personId: ID) => void;
  onHover: (personId: ID | null) => void;
  setCursor: (cursor: string) => void;
}

const InteractiveMarker = memo(function InteractiveMarker(props: InteractiveMarkerProps) {
  const { person, x, y, size, markerStyle, selected, draggable, registerNode } = props;
  const id = person.id;
  const radius = size / 2;
  const ref = useCallback((node: Konva.Group | null) => registerNode(id, node), [registerNode, id]);

  return (
    <Group
      ref={ref}
      x={x}
      y={y}
      draggable={draggable}
      onMouseDown={(e) => {
        e.cancelBubble = true;
        if (e.evt.button === 0) props.onMouseDown(id, e.evt);
      }}
      onClick={(e) => props.onClick(id, e.evt)}
      onDragStart={() => props.onDragStart(id)}
      onDragMove={() => props.onDragMove(id)}
      onDragEnd={() => props.onDragEnd(id)}
      onMouseEnter={() => {
        props.onHover(id);
        props.setCursor(draggable ? 'grab' : 'pointer');
      }}
      onMouseLeave={() => {
        props.onHover(null);
        props.setCursor('default');
      }}
    >
      {selected && <Circle radius={radius + 8} stroke={ACCENT} strokeWidth={4} />}
      {/* Transparent hit area so the "text" marker style is as easy to grab as a circle. */}
      <Circle radius={radius} fill="rgba(0,0,0,0.001)" />
      <MarkerNode person={person} x={0} y={0} size={size} markerStyle={markerStyle} />
    </Group>
  );
});
