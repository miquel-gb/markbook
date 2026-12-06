import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type Konva from 'konva';
import { Arrow, Circle, Group, Label, Layer, Line, Rect, Stage, Tag, Text, Transformer } from 'react-konva';
import { STAGE_HEIGHT, STAGE_WIDTH } from '@shared/model/constants';
import type { Annotation, ID, MarkerStyle, Person, TextAnnotation } from '@shared/model/types';
import {
  createArrowAnnotation,
  createLineAnnotation,
  createShapeAnnotation,
  createTextAnnotation,
} from '@shared/ops/annotations';
import {
  alignmentGuides,
  linkedTravelers,
  type TravelPath,
  travelBendThrough,
  travelControlPoint,
  travelPathPoints,
  travelPaths,
} from '@shared/ops/formation';
import type { Point } from '@shared/ops/markers';
import {
  selectCurrentPage,
  selectCurrentPageIndex,
  selectPreviousPage,
  useSongStore,
} from '../store/songStore';
import { type Tool, useUiStore } from '../store/uiStore';
import { AnnotationNode } from './AnnotationNode';
import { CANVAS_FONT } from './fonts';
import { MarkerNode } from './MarkerNode';
import { StageBackdrop, usePeopleById } from './PageScene';
import { EDITOR_TRANSITION_S, LeavingMarkers, usePageTransition } from './usePageTransition';
import { TextEditor } from './TextEditor';

const ACCENT = '#8AB4FF';
/** Below this size (logical units) a rubber-band drag counts as a click on the empty stage. */
const MIN_BAND = 6;
/** Arrows and lines shorter than this (logical units) are not created. */
const MIN_LINE_LENGTH = 10;
/** Radius of the endpoint handles of arrows and lines, in screen pixels. */
const HANDLE_RADIUS_PX = 7;
/** Gap between a travel path's ends and the edge of the markers (logical units). */
const TRAVEL_GAP = 4;
const ROTATION_SNAPS = [0, 45, 90, 135, 180, 225, 270, 315];
const NO_ANNOTATIONS: Annotation[] = [];
/** Distance (screen pixels) at which a dragged person snaps into line with another one. */
const GUIDE_TOLERANCE_PX = 6;
const PATH_COLOR = '#7A808C';

/** Items on the stage: people (`p:`) and annotations (`a:`). */
type ItemKey = string;
const personKey = (id: ID): ItemKey => `p:${id}`;
const annotationKey = (id: ID): ItemKey => `a:${id}`;
const parseKey = (key: ItemKey): { kind: 'p' | 'a'; id: ID } => ({
  kind: key.startsWith('p:') ? 'p' : 'a',
  id: key.slice(2),
});

interface Band {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  additive: boolean;
}

interface DragState {
  anchor: ItemKey;
  /** Node positions at drag start (annotation groups start at 0,0). */
  start: Map<ItemKey, Point>;
  /** Point of the anchor item that snaps to the grid. */
  snapRef: Point;
  /** People not being dragged, for the smart guides. */
  others: Point[];
  /** Delta applied by the last drag move (including snapping). */
  lastDelta: Point;
}

type DrawTool = Exclude<Tool, 'select' | 'text'>;

interface Draft {
  tool: DrawTool;
  from: Point;
  to: Point;
}

interface TextEdit {
  pageId: ID;
  annotation: TextAnnotation;
  isNew: boolean;
}

function isAdditive(evt: MouseEvent): boolean {
  return evt.shiftKey || evt.ctrlKey || evt.metaKey;
}

/** Rounds a point to the grid when snapping is on. */
function snapPoint(p: Point): Point {
  const { snapToGrid, gridSize } = useSongStore.getState().song.settings;
  if (!snapToGrid || gridSize <= 0) return p;
  return { x: Math.round(p.x / gridSize) * gridSize, y: Math.round(p.y / gridSize) * gridSize };
}

/** Point of an annotation used for grid snapping while dragging it. */
function annotationSnapRef(a: Annotation): Point {
  if (a.type === 'arrow' || a.type === 'line') return { x: a.points[0] ?? 0, y: a.points[1] ?? 0 };
  return { x: a.x, y: a.y };
}

/** Shift while drawing: lines at multiples of 45°, shapes square. */
function constrain(tool: DrawTool, from: Point, to: Point): Point {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (tool === 'rect') {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return { x: from.x + Math.sign(dx || 1) * size, y: from.y + Math.sign(dy || 1) * size };
  }
  const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
  const len = Math.hypot(dx, dy);
  return { x: from.x + Math.cos(angle) * len, y: from.y + Math.sin(angle) * len };
}

function buildDraftAnnotation(draft: Draft): Annotation {
  const ui = useUiStore.getState();
  const style = ui.annotationStyle;
  if (draft.tool === 'arrow') return createArrowAnnotation(draft.from, draft.to, style);
  if (draft.tool === 'line') return createLineAnnotation(draft.from, draft.to, style);
  return createShapeAnnotation(ui.shapeKind, draft.from, draft.to, style);
}

/** Interactive stage of the current page: people, annotations, selection and drawing tools. */
export function EditorCanvas({ width }: { width: number }) {
  const scale = width / STAGE_WIDTH;
  const height = Math.round(STAGE_HEIGHT * scale);

  const page = useSongStore(selectCurrentPage);
  const pageIndex = useSongStore(selectCurrentPageIndex);
  const previousPage = useSongStore(selectPreviousPage);
  const people = useSongStore((s) => s.song.people);
  const settings = useSongStore((s) => s.song.settings);
  const assets = useSongStore((s) => s.song.assets);
  const ghostEnabled = useUiStore((s) => s.ghostEnabled);
  const pathsEnabled = useUiStore((s) => s.pathsEnabled);
  const selectedTravelId = useUiStore((s) => s.selectedTravelId);
  // Live travel paths (people with a travel arrow on this page already have theirs drawn).
  const livePaths = useMemo(() => {
    if (!pathsEnabled || !previousPage || !page) return [];
    const linked = linkedTravelers(page);
    return travelPaths(previousPage, page).filter((path) => !linked.has(path.personId));
  }, [pathsEnabled, previousPage, page]);
  const selectedTravel = livePaths.find((path) => path.personId === selectedTravelId);
  const travelNodes = useRef(new Map<ID, Konva.Line>());
  const registerTravelNode = useCallback((personId: ID, node: Konva.Line | null) => {
    if (node) travelNodes.current.set(personId, node);
    else travelNodes.current.delete(personId);
  }, []);
  const getTravelNode = useCallback((personId: ID) => travelNodes.current.get(personId), []);
  const selectedIds = useUiStore((s) => s.selectedPersonIds);
  const selectedAnnotationIds = useUiStore((s) => s.selectedAnnotationIds);
  const tool = useUiStore((s) => s.tool);
  const peopleById = usePeopleById(people);
  const animatePages = useUiStore((s) => s.animatePages);

  const stageRef = useRef<Konva.Stage>(null);
  const annotationLayerRef = useRef<Konva.Layer>(null);
  const transformerRef = useRef<Konva.Transformer>(null);
  /** Draggable node of each item: marker groups and the outer group of annotations. */
  const nodes = useRef(new Map<ItemKey, Konva.Node>());
  /** Geometry node of each annotation (positioned group, Arrow or Line). */
  const innerNodes = useRef(new Map<ID, Konva.Node>());
  const drag = useRef<DragState | null>(null);
  const getMarkerNode = useCallback((personId: ID) => nodes.current.get(personKey(personId)), []);
  const pageTransition = usePageTransition(page, {
    enabled: animatePages,
    duration: EDITOR_TRANSITION_S,
    getNode: getMarkerNode,
  });
  const finishTransition = pageTransition.finish;
  const guideXRef = useRef<Konva.Line>(null);
  const guideYRef = useRef<Konva.Line>(null);
  const scaleRef = useRef(scale);
  useEffect(() => {
    scaleRef.current = scale;
  }, [scale]);
  const [band, setBand] = useState<Band | null>(null);
  const bandRef = useRef<Band | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const draftRef = useRef<Draft | null>(null);
  const [textEdit, setTextEdit] = useState<TextEdit | null>(null);
  const [hoveredId, setHoveredId] = useState<ID | null>(null);
  const [dragging, setDragging] = useState(false);

  const selecting = tool === 'select';
  const selected = new Set(selectedIds);
  const selectedAnnotations = new Set(selectedAnnotationIds);

  const setCursor = useCallback((cursor: string): void => {
    const container = stageRef.current?.container();
    if (container) container.style.cursor = cursor;
  }, []);

  useEffect(() => setCursor(selecting ? 'default' : 'crosshair'), [selecting, setCursor]);

  // Leaving the page (navigation, undo…) cancels any text being edited.
  useEffect(
    () =>
      useSongStore.subscribe((state, prev) => {
        if (state.currentPageId !== prev.currentPageId) setTextEdit(null);
      }),
    [],
  );

  // ── Selection and dragging of people and annotations (handlers read fresh store state) ───
  const registerNode = useCallback((key: ItemKey, node: Konva.Node | null) => {
    if (node) nodes.current.set(key, node);
    else nodes.current.delete(key);
  }, []);

  const registerInner = useCallback((id: ID, node: Konva.Node | null) => {
    if (node) innerNodes.current.set(id, node);
    else innerNodes.current.delete(id);
  }, []);

  const getInnerNode = useCallback((id: ID) => innerNodes.current.get(id), []);

  const onItemMouseDown = useCallback(
    (key: ItemKey, evt: MouseEvent) => {
      finishTransition();
      const ui = useUiStore.getState();
      ui.setFocusZone('stage');
      const { kind, id } = parseKey(key);
      const list = kind === 'p' ? ui.selectedPersonIds : ui.selectedAnnotationIds;
      const isSelected = list.includes(id);
      if (isAdditive(evt)) {
        const next = isSelected ? list.filter((x) => x !== id) : [...list, id];
        if (kind === 'p') ui.setSelectedPersons(next);
        else ui.setSelectedAnnotations(next);
      } else if (!isSelected) {
        ui.setSelection(kind === 'p' ? [id] : [], kind === 'a' ? [id] : []);
      }
    },
    [finishTransition],
  );

  const onItemClick = useCallback((key: ItemKey, evt: MouseEvent) => {
    // A plain click on one item of a multi-selection keeps only that item.
    if (isAdditive(evt)) return;
    const { kind, id } = parseKey(key);
    useUiStore.getState().setSelection(kind === 'p' ? [id] : [], kind === 'a' ? [id] : []);
  }, []);

  const onDragStart = useCallback(
    (key: ItemKey) => {
      finishTransition();
      const ui = useUiStore.getState();
      const { kind, id } = parseKey(key);
      if (kind === 'p' && !ui.selectedPersonIds.includes(id))
        ui.setSelectedPersons([...ui.selectedPersonIds, id]);
      if (kind === 'a' && !ui.selectedAnnotationIds.includes(id)) {
        ui.setSelectedAnnotations([...ui.selectedAnnotationIds, id]);
      }
      const fresh = useUiStore.getState();
      const keys = [
        ...fresh.selectedPersonIds.map(personKey),
        ...fresh.selectedAnnotationIds.map(annotationKey),
      ];
      const start = new Map<ItemKey, Point>();
      for (const k of keys) {
        const node = nodes.current.get(k);
        if (node) start.set(k, node.position());
      }
      const current = selectCurrentPage(useSongStore.getState());
      let snapRef = start.get(key) ?? { x: 0, y: 0 };
      if (kind === 'a') {
        const a = current?.annotations.find((x) => x.id === id);
        if (a) snapRef = annotationSnapRef(a);
      }
      const others = (current?.markers ?? []).filter((m) => !start.has(personKey(m.personId)));
      drag.current = { anchor: key, start, snapRef, others, lastDelta: { x: 0, y: 0 } };
      setDragging(true);
      setHoveredId(null);
    },
    [finishTransition],
  );

  /** Current delta of a drag, snapped to the grid through the anchor's reference point. */
  const showGuides = useCallback((x: number | null, y: number | null): void => {
    const v = guideXRef.current;
    const h = guideYRef.current;
    v?.visible(x !== null);
    h?.visible(y !== null);
    if (x !== null) v?.points([x, 0, x, STAGE_HEIGHT]);
    if (y !== null) h?.points([0, y, STAGE_WIDTH, y]);
    v?.getLayer()?.batchDraw();
  }, []);

  /**
   * Current delta of a drag: snapped to the grid through the anchor's reference point, or,
   * without grid snapping, into line with other people (smart guides) when a person is dragged.
   */
  const dragDelta = useCallback(
    (state: DragState): Point | null => {
      const anchor = nodes.current.get(state.anchor);
      const origin = state.start.get(state.anchor);
      if (!anchor || !origin) return null;
      const raw = { x: anchor.x() - origin.x, y: anchor.y() - origin.y };
      if (useSongStore.getState().song.settings.snapToGrid) {
        const snapped = snapPoint({ x: state.snapRef.x + raw.x, y: state.snapRef.y + raw.y });
        return { x: snapped.x - state.snapRef.x, y: snapped.y - state.snapRef.y };
      }
      if (parseKey(state.anchor).kind !== 'p') return raw;
      const at = { x: origin.x + raw.x, y: origin.y + raw.y };
      const guide = alignmentGuides(at, state.others, GUIDE_TOLERANCE_PX / scaleRef.current);
      showGuides(guide.x, guide.y);
      return {
        x: guide.x !== null ? guide.x - origin.x : raw.x,
        y: guide.y !== null ? guide.y - origin.y : raw.y,
      };
    },
    [showGuides],
  );

  const onDragMove = useCallback(() => {
    const state = drag.current;
    if (!state) return;
    const delta = dragDelta(state);
    if (!delta) return;
    state.lastDelta = delta;
    for (const [k, p] of state.start) nodes.current.get(k)?.position({ x: p.x + delta.x, y: p.y + delta.y });
    transformerRef.current?.forceUpdate();
  }, [dragDelta]);

  const onDragEnd = useCallback(() => {
    const state = drag.current;
    drag.current = null;
    setDragging(false);
    if (!state) return;
    showGuides(null, null);
    const delta = state.lastDelta;
    const moves = [];
    const annotationIds: ID[] = [];
    for (const [k, p] of state.start) {
      const { kind, id } = parseKey(k);
      if (kind === 'p') moves.push({ personId: id, x: p.x + delta.x, y: p.y + delta.y });
      else annotationIds.push(id);
    }
    useSongStore.getState().moveSelection(moves, annotationIds, delta.x, delta.y);
    // Annotation groups go back to 0,0 (their geometry now holds the move); markers re-sync
    // with the stored (clamped) positions, as React may not re-render unchanged props.
    for (const id of annotationIds) nodes.current.get(annotationKey(id))?.position({ x: 0, y: 0 });
    const markers = selectCurrentPage(useSongStore.getState())?.markers ?? [];
    for (const m of markers) {
      if (state.start.has(personKey(m.personId))) nodes.current.get(personKey(m.personId))?.position(m);
    }
  }, [showGuides]);

  const onHover = useCallback((personId: ID | null) => {
    if (drag.current) return;
    setHoveredId(personId);
  }, []);

  const onEditText = useCallback((annotation: TextAnnotation) => {
    const current = useSongStore.getState().currentPageId;
    useUiStore.getState().setSelection([], [annotation.id]);
    setTextEdit({ pageId: current, annotation, isNew: false });
  }, []);

  // ── Rubber band and drawing (finished on mouseup anywhere in the window) ──────────────────
  const finishBand = useCallback(() => {
    const b = bandRef.current;
    bandRef.current = null;
    setBand(null);
    if (!b) return;
    const ui = useUiStore.getState();
    const [minX, maxX] = [Math.min(b.x0, b.x1), Math.max(b.x0, b.x1)];
    const [minY, maxY] = [Math.min(b.y0, b.y1), Math.max(b.y0, b.y1)];
    if (maxX - minX < MIN_BAND && maxY - minY < MIN_BAND) {
      if (!b.additive) ui.setSelection([], []);
      return;
    }
    const current = selectCurrentPage(useSongStore.getState());
    const people = (current?.markers ?? [])
      .filter((m) => m.x >= minX && m.x <= maxX && m.y >= minY && m.y <= maxY)
      .map((m) => m.personId);
    const layer = annotationLayerRef.current;
    const annotations = (current?.annotations ?? [])
      .filter((a) => {
        const node = nodes.current.get(annotationKey(a.id));
        if (!node || !layer) return false;
        const r = node.getClientRect({ relativeTo: layer });
        return r.x >= minX && r.y >= minY && r.x + r.width <= maxX && r.y + r.height <= maxY;
      })
      .map((a) => a.id);
    if (b.additive) {
      ui.setSelection(
        [...new Set([...ui.selectedPersonIds, ...people])],
        [...new Set([...ui.selectedAnnotationIds, ...annotations])],
      );
    } else {
      ui.setSelection(people, annotations);
    }
  }, []);

  const finishDraft = useCallback(() => {
    const d = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (!d) return;
    const isLine = d.tool === 'arrow' || d.tool === 'line';
    if (isLine && Math.hypot(d.to.x - d.from.x, d.to.y - d.from.y) < MIN_LINE_LENGTH) return;
    const annotation = buildDraftAnnotation(d);
    useSongStore.getState().addAnnotations([annotation]);
    const ui = useUiStore.getState();
    ui.setSelection([], [annotation.id]);
    ui.setTool('select');
  }, []);

  useEffect(() => {
    const onUp = (): void => {
      finishBand();
      finishDraft();
    };
    window.addEventListener('mouseup', onUp);
    return () => window.removeEventListener('mouseup', onUp);
  }, [finishBand, finishDraft]);

  const pointer = (): Point | null => stageRef.current?.getRelativePointerPosition() ?? null;

  const onStageMouseDown = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    finishTransition();
    useUiStore.getState().setFocusZone('stage');
    if (e.evt.button !== 0) return;
    const p = pointer();
    if (!p) return;
    if (tool === 'select') {
      if (e.target !== e.target.getStage()) return;
      const b = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, additive: isAdditive(e.evt) };
      bandRef.current = b;
      setBand(b);
      return;
    }
    e.evt.preventDefault(); // keep the focus in the text editor that is about to open
    if (tool === 'text') {
      const style = useUiStore.getState().annotationStyle;
      const at = snapPoint({ x: p.x, y: p.y - style.fontSize * 0.6 });
      const annotation = createTextAnnotation(at, '', style);
      setTextEdit({ pageId: useSongStore.getState().currentPageId, annotation, isNew: true });
      useUiStore.getState().setTool('select');
      return;
    }
    const start = snapPoint(p);
    const d = { tool, from: start, to: start };
    draftRef.current = d;
    setDraft(d);
  };

  const onStageMouseMove = (e: Konva.KonvaEventObject<MouseEvent>): void => {
    const p = pointer();
    if (!p) return;
    const d = draftRef.current;
    if (d) {
      const to = e.evt.shiftKey ? constrain(d.tool, d.from, p) : snapPoint(p);
      const next = { ...d, to };
      draftRef.current = next;
      setDraft(next);
      return;
    }
    const b = bandRef.current;
    if (!b) return;
    const next = { ...b, x1: p.x, y1: p.y };
    bandRef.current = next;
    setBand(next);
  };

  const commitText = (edit: TextEdit, text: string): void => {
    setTextEdit(null);
    const song = useSongStore.getState();
    if (song.currentPageId !== edit.pageId) return;
    const value = text.replace(/\s+$/u, '');
    const ui = useUiStore.getState();
    if (edit.isNew) {
      if (!value) return;
      song.addAnnotations([{ ...edit.annotation, text: value }]);
      ui.setSelection([], [edit.annotation.id]);
    } else if (!value) {
      song.removeSelection([], [edit.annotation.id]);
      ui.setSelection([], []);
    } else if (value !== edit.annotation.text) {
      const latest = selectCurrentPage(song)?.annotations.find((a) => a.id === edit.annotation.id);
      if (latest?.type === 'text') song.replaceAnnotation({ ...latest, text: value });
    }
  };

  // ── Resize / rotate handles ───────────────────────────────────────────────────────────────
  const annotations = page?.annotations ?? NO_ANNOTATIONS;
  const selectedList = annotations.filter((a) => selectedAnnotations.has(a.id));
  const single = selectedList.length === 1 && selectedIds.length === 0 ? selectedList[0] : undefined;
  const singleTransformable =
    single && single.type !== 'arrow' && single.type !== 'line' ? single : undefined;
  const singleLine = single && (single.type === 'arrow' || single.type === 'line') ? single : undefined;
  const editingId = textEdit && !textEdit.isNew ? textEdit.annotation.id : null;
  // Annotations wrapped by the transformer: one text/shape (resize + rotate) or a multi-selection (box only).
  let attachIds = '';
  if (!editingId) {
    if (singleTransformable) attachIds = singleTransformable.id;
    else if (selectedList.length > 1) attachIds = selectedList.map((a) => a.id).join(',');
  }

  useEffect(() => {
    const tr = transformerRef.current;
    if (!tr) return;
    const attached = attachIds
      .split(',')
      .map((id) => innerNodes.current.get(id))
      .filter((n): n is Konva.Node => n !== undefined);
    tr.nodes(attached);
    tr.getLayer()?.batchDraw();
  }, [attachIds, annotations]);

  const onTransformEnd = (): void => {
    const a = singleTransformable;
    const node = a ? innerNodes.current.get(a.id) : undefined;
    if (!a || !node) return;
    const sx = node.scaleX();
    const sy = node.scaleY();
    node.scale({ x: 1, y: 1 });
    const r = (n: number): number => Math.round(n * 100) / 100;
    const base = { x: r(node.x()), y: r(node.y()), rotation: r(node.rotation()) };
    if (a.type === 'text') {
      const fontSize = Math.max(8, Math.min(400, Math.round(a.fontSize * sx)));
      useSongStore.getState().replaceAnnotation({ ...a, ...base, fontSize });
    } else {
      useSongStore.getState().replaceAnnotation({
        ...a,
        ...base,
        w: r(Math.max(4, a.w * sx)),
        h: r(Math.max(4, a.h * sy)),
      });
    }
  };

  if (!page) return null;
  const radius = settings.markerSize / 2;
  const hovered = hoveredId && !dragging ? page.markers.find((m) => m.personId === hoveredId) : undefined;
  const hoveredPerson = hovered ? peopleById.get(hovered.personId) : undefined;
  const draftAnnotation = draft ? buildDraftAnnotation(draft) : null;
  const multi = !singleTransformable;

  return (
    <>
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
          <StageBackdrop
            page={page}
            pageNumber={pageIndex + 1}
            settings={settings}
            assets={assets}
            detail="full"
          />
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
        <Layer ref={annotationLayerRef} listening={selecting}>
          {pathsEnabled && previousPage && (
            <TravelPaths
              paths={livePaths}
              selectedId={selectedTravelId}
              registerNode={registerTravelNode}
              setCursor={setCursor}
              trim={radius + TRAVEL_GAP}
            />
          )}
          {page.annotations.map((a) => (
            <InteractiveAnnotation
              key={a.id}
              annotation={a}
              hidden={a.id === editingId}
              draggable={selecting}
              registerNode={registerNode}
              registerInner={registerInner}
              onMouseDown={onItemMouseDown}
              onClick={onItemClick}
              onDragStart={onDragStart}
              onDragMove={onDragMove}
              onDragEnd={onDragEnd}
              onEditText={onEditText}
              setCursor={setCursor}
            />
          ))}
        </Layer>
        <Layer listening={selecting}>
          <LeavingMarkers
            leaving={pageTransition.leaving}
            peopleById={peopleById}
            register={pageTransition.registerLeaving}
            render={(person) => (
              <MarkerNode
                person={person}
                x={0}
                y={0}
                size={settings.markerSize}
                markerStyle={settings.markerStyle}
              />
            )}
          />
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
                draggable={selecting}
                registerNode={registerNode}
                onMouseDown={onItemMouseDown}
                onClick={onItemClick}
                onDragStart={onDragStart}
                onDragMove={onDragMove}
                onDragEnd={onDragEnd}
                onHover={onHover}
                setCursor={setCursor}
              />
            );
          })}
        </Layer>
        <Layer>
          <Transformer
            ref={transformerRef}
            resizeEnabled={!multi}
            rotateEnabled={!multi}
            keepRatio={singleTransformable?.type === 'text'}
            enabledAnchors={
              singleTransformable?.type === 'text'
                ? ['top-left', 'top-right', 'bottom-left', 'bottom-right']
                : undefined
            }
            rotationSnaps={ROTATION_SNAPS}
            rotationSnapTolerance={6}
            flipEnabled={false}
            ignoreStroke
            borderStroke={ACCENT}
            borderDash={multi ? [6, 4] : undefined}
            anchorStroke={ACCENT}
            anchorFill="#0E0F12"
            anchorSize={10}
            anchorCornerRadius={2}
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 8 || newBox.height < 8 ? oldBox : newBox)}
            onTransformEnd={onTransformEnd}
          />
          {selectedTravel && !dragging && (
            <TravelHandle
              key={`${selectedTravel.personId}:${travelPathPoints(selectedTravel).join(',')}`}
              path={selectedTravel}
              scale={scale}
              getNode={getTravelNode}
              setCursor={setCursor}
              trim={radius + TRAVEL_GAP}
            />
          )}
          {singleLine && !dragging && (
            <EndpointHandles
              annotation={singleLine}
              scale={scale}
              getNode={getInnerNode}
              setCursor={setCursor}
            />
          )}
          {/* Overlay: guides, the annotation being drawn, the selection band and the tooltip. */}
          <Group listening={false}>
            <Line
              ref={guideXRef}
              visible={false}
              stroke={ACCENT}
              strokeWidth={1.5 / scale}
              dash={[6 / scale, 4 / scale]}
            />
            <Line
              ref={guideYRef}
              visible={false}
              stroke={ACCENT}
              strokeWidth={1.5 / scale}
              dash={[6 / scale, 4 / scale]}
            />
            {draftAnnotation && <AnnotationNode annotation={draftAnnotation} />}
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
          </Group>
        </Layer>
      </Stage>
      {textEdit && (
        <TextEditor
          key={textEdit.annotation.id}
          annotation={textEdit.annotation}
          scale={scale}
          onDone={(text) => commitText(textEdit, text)}
        />
      )}
    </>
  );
}

interface EndpointHandlesProps {
  annotation: Extract<Annotation, { type: 'arrow' | 'line' }>;
  scale: number;
  getNode: (id: ID) => Konva.Node | undefined;
  setCursor: (cursor: string) => void;
}

/** Draggable handles on each point of a selected arrow or line. */
function EndpointHandles({ annotation, scale, getNode, setCursor }: EndpointHandlesProps) {
  const count = annotation.points.length / 2;
  const radius = HANDLE_RADIUS_PX / scale;

  const pointsWith = (index: number, p: Point): number[] => {
    const line = getNode(annotation.id) as Konva.Line | undefined;
    const points = [...(line?.points() ?? annotation.points)];
    points[index * 2] = p.x;
    points[index * 2 + 1] = p.y;
    return points;
  };

  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <Circle
          key={`${annotation.id}:${i}:${annotation.points.join(',')}`}
          x={annotation.points[i * 2] ?? 0}
          y={annotation.points[i * 2 + 1] ?? 0}
          radius={radius}
          fill="#0E0F12"
          stroke={ACCENT}
          strokeWidth={2 / scale}
          draggable
          onMouseDown={(e) => {
            e.cancelBubble = true;
          }}
          onMouseEnter={() => setCursor('crosshair')}
          onMouseLeave={() => setCursor('default')}
          onDragMove={(e) => {
            const p = snapPoint(e.target.position());
            e.target.position(p);
            (getNode(annotation.id) as Konva.Line | undefined)?.points(pointsWith(i, p));
          }}
          onDragEnd={(e) => {
            const p = snapPoint(e.target.position());
            const points = pointsWith(i, p).map((v) => Math.round(v * 100) / 100);
            useSongStore.getState().replaceAnnotation({ ...annotation, points });
          }}
        />
      ))}
    </>
  );
}

interface InteractiveAnnotationProps {
  annotation: Annotation;
  hidden: boolean;
  draggable: boolean;
  registerNode: (key: ItemKey, node: Konva.Node | null) => void;
  registerInner: (id: ID, node: Konva.Node | null) => void;
  onMouseDown: (key: ItemKey, evt: MouseEvent) => void;
  onClick: (key: ItemKey, evt: MouseEvent) => void;
  onDragStart: (key: ItemKey) => void;
  onDragMove: () => void;
  onDragEnd: () => void;
  onEditText: (annotation: TextAnnotation) => void;
  setCursor: (cursor: string) => void;
}

const InteractiveAnnotation = memo(function InteractiveAnnotation(props: InteractiveAnnotationProps) {
  const { annotation, hidden, draggable, registerNode, registerInner } = props;
  const id = annotation.id;
  const key = annotationKey(id);
  const ref = useCallback((node: Konva.Group | null) => registerNode(key, node), [registerNode, key]);
  const innerRef = useCallback((node: Konva.Node | null) => registerInner(id, node), [registerInner, id]);

  return (
    <Group
      ref={ref}
      draggable={draggable}
      onMouseDown={(e) => {
        e.cancelBubble = true;
        if (e.evt.button === 0) props.onMouseDown(key, e.evt);
      }}
      onClick={(e) => props.onClick(key, e.evt)}
      onDblClick={() => {
        if (annotation.type === 'text') props.onEditText(annotation);
      }}
      onDragStart={() => props.onDragStart(key)}
      onDragMove={props.onDragMove}
      onDragEnd={props.onDragEnd}
      onMouseEnter={() => props.setCursor('move')}
      onMouseLeave={() => props.setCursor('default')}
    >
      <AnnotationNode annotation={annotation} nodeRef={innerRef} hidden={hidden} />
    </Group>
  );
});

interface InteractiveMarkerProps {
  person: Person;
  x: number;
  y: number;
  size: number;
  markerStyle: MarkerStyle;
  selected: boolean;
  draggable: boolean;
  registerNode: (key: ItemKey, node: Konva.Node | null) => void;
  onMouseDown: (key: ItemKey, evt: MouseEvent) => void;
  onClick: (key: ItemKey, evt: MouseEvent) => void;
  onDragStart: (key: ItemKey) => void;
  onDragMove: () => void;
  onDragEnd: () => void;
  onHover: (personId: ID | null) => void;
  setCursor: (cursor: string) => void;
}

const InteractiveMarker = memo(function InteractiveMarker(props: InteractiveMarkerProps) {
  const { person, x, y, size, markerStyle, selected, draggable, registerNode } = props;
  const id = person.id;
  const key = personKey(id);
  const radius = size / 2;
  const ref = useCallback((node: Konva.Group | null) => registerNode(key, node), [registerNode, key]);

  return (
    <Group
      ref={ref}
      x={x}
      y={y}
      draggable={draggable}
      onMouseDown={(e) => {
        e.cancelBubble = true;
        if (e.evt.button === 0) props.onMouseDown(key, e.evt);
      }}
      onClick={(e) => props.onClick(key, e.evt)}
      onDragStart={() => props.onDragStart(key)}
      onDragMove={props.onDragMove}
      onDragEnd={props.onDragEnd}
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

/**
 * Live travel paths from the previous page (grey, dashed). A click selects one, to curve it
 * with its middle handle; a double click makes it straight again.
 */
function TravelPaths({
  paths,
  selectedId,
  registerNode,
  setCursor,
  trim,
}: {
  paths: readonly TravelPath[];
  selectedId: ID | null;
  registerNode: (personId: ID, node: Konva.Line | null) => void;
  setCursor: (cursor: string) => void;
  /** Distance kept between the path ends and the marker centres. */
  trim: number;
}) {
  return (
    <>
      {paths.map((path) => {
        const selected = path.personId === selectedId;
        const color = selected ? ACCENT : PATH_COLOR;
        return (
          <Arrow
            key={path.personId}
            ref={(node) => registerNode(path.personId, node)}
            name="travel-path"
            points={travelPathPoints(path, trim)}
            tension={path.bend ? 0.5 : 0}
            stroke={color}
            fill={color}
            strokeWidth={selected ? 3 : 2}
            hitStrokeWidth={24}
            dash={[8, 8]}
            pointerLength={10}
            pointerWidth={10}
            opacity={selected ? 1 : 0.8}
            onMouseDown={(e) => {
              if (e.evt.button !== 0) return;
              e.cancelBubble = true;
              useUiStore.getState().setFocusZone('stage');
              useUiStore.getState().setSelectedTravel(path.personId);
            }}
            onDblClick={() => {
              if (path.bend) useSongStore.getState().setTravelBend(path.personId, null);
            }}
            onMouseEnter={() => setCursor('pointer')}
            onMouseLeave={() => setCursor('default')}
          />
        );
      })}
    </>
  );
}

/** Handle in the middle of the selected travel path: dragging it curves the path. */
function TravelHandle({
  path,
  scale,
  getNode,
  setCursor,
  trim,
}: {
  path: TravelPath;
  scale: number;
  getNode: (personId: ID) => Konva.Line | undefined;
  setCursor: (cursor: string) => void;
  /** Distance kept between the path ends and the marker centres. */
  trim: number;
}) {
  const m = travelControlPoint(path.from, path.to, path.bend);
  const pointsThrough = (p: Point): { points: number[]; curved: boolean } => {
    const bend = travelBendThrough(path.from, path.to, p, 8);
    return {
      points: travelPathPoints({ ...path, ...(bend ? { bend } : { bend: undefined }) }, trim),
      curved: !!bend,
    };
  };
  return (
    <Circle
      name="travel-handle"
      x={m.x}
      y={m.y}
      radius={HANDLE_RADIUS_PX / scale}
      fill="#0E0F12"
      stroke={ACCENT}
      strokeWidth={2 / scale}
      draggable
      onMouseDown={(e) => {
        e.cancelBubble = true;
      }}
      onMouseEnter={() => setCursor('crosshair')}
      onMouseLeave={() => setCursor('default')}
      onDragMove={(e) => {
        const node = getNode(path.personId);
        const { points, curved } = pointsThrough(e.target.position());
        node?.points(points);
        node?.tension(curved ? 0.5 : 0);
      }}
      onDragEnd={(e) => {
        const bend = travelBendThrough(path.from, path.to, e.target.position(), 8);
        useSongStore.getState().setTravelBend(path.personId, bend);
      }}
      onDblClick={() => useSongStore.getState().setTravelBend(path.personId, null)}
    />
  );
}
