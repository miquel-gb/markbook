/**
 * Animated page changes: when the page shown changes, people glide from where they stood on
 * the page shown before to their new positions; people who join fade in and people who leave
 * fade out. Only the marker nodes are animated (Konva tweens), the document never changes.
 */
import { type ReactNode, useCallback, useLayoutEffect, useRef, useState } from 'react';
import Konva from 'konva';
import { Group } from 'react-konva';
import type { ID, Marker, Page, Person } from '@shared/model/types';

/** Seconds a page change takes in the editor and in presentation mode. */
export const EDITOR_TRANSITION_S = 0.4;
export const PRESENTATION_TRANSITION_S = 0.7;

export interface PageTransition {
  /** The page shown before (as it was when it was left). */
  from: Page;
  toId: ID;
}

/** Konva easing (time, start, change, duration): slow start and end, natural for walking. */
function easeInOutCubic(t: number, b: number, c: number, d: number): number {
  let x = t / (d / 2);
  if (x < 1) return (c / 2) * x * x * x + b;
  x -= 2;
  return (c / 2) * (x * x * x + 2) + b;
}

/** True when the operating system asks for reduced motion. */
export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export interface PageTransitionApi {
  transition: PageTransition | null;
  /** People of the previous page who are not on this one, drawn while they fade out. */
  leaving: Marker[];
  /** Registers the fading node of a leaving person. */
  registerLeaving: (personId: ID, node: Konva.Node | null) => void;
  /** Jumps every running animation to its end (e.g. before the user drags someone). */
  finish: () => void;
}

/**
 * Tracks page changes of `page` and animates them.
 * @param getNode the positioned node of a person on the current page
 */
export function usePageTransition(
  page: Page | undefined,
  options: { enabled: boolean; duration: number; getNode: (personId: ID) => Konva.Node | undefined },
): PageTransitionApi {
  const { enabled, duration, getNode } = options;
  // Previous page, kept with the "state from props" pattern so a change is seen while rendering.
  const [shown, setShown] = useState(page);
  const [transition, setTransition] = useState<PageTransition | null>(null);
  if (page !== shown) {
    setShown(page);
    if (page && shown && page.id !== shown.id) {
      setTransition(enabled && !prefersReducedMotion() ? { from: shown, toId: page.id } : null);
    }
  }
  const active = transition && page && transition.toId === page.id ? transition : null;

  const leavingNodes = useRef(new Map<ID, Konva.Node>());
  const tweens = useRef<Konva.Tween[]>([]);

  const registerLeaving = useCallback((personId: ID, node: Konva.Node | null) => {
    if (node) leavingNodes.current.set(personId, node);
    else leavingNodes.current.delete(personId);
  }, []);

  const finish = useCallback(() => {
    for (const tween of tweens.current) {
      tween.finish();
      tween.destroy();
    }
    tweens.current = [];
  }, []);

  // Runs before the browser paints the new page, so people never flash at their new places.
  useLayoutEffect(() => {
    if (!active || !page) return;
    const before = new Map(active.from.markers.map((m) => [m.personId, m]));
    const easing = easeInOutCubic;
    const created: Konva.Tween[] = [];
    for (const m of page.markers) {
      const node = getNode(m.personId);
      if (!node) continue;
      const from = before.get(m.personId);
      if (from) {
        if (from.x === m.x && from.y === m.y) continue;
        node.position({ x: from.x, y: from.y });
        created.push(new Konva.Tween({ node, x: m.x, y: m.y, duration, easing }));
      } else {
        node.opacity(0);
        created.push(new Konva.Tween({ node, opacity: 1, duration, easing }));
      }
    }
    for (const node of leavingNodes.current.values()) {
      created.push(new Konva.Tween({ node, opacity: 0, duration: duration * 0.75, easing }));
    }
    tweens.current = created;
    created.forEach((tween) => tween.play());
    const timer = window.setTimeout(() => setTransition(null), duration * 1000 + 50);
    return () => {
      window.clearTimeout(timer);
      finish();
    };
    // `page` and `getNode` are read when the transition starts; later edits do not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, duration, finish]);

  const leaving = active
    ? active.from.markers.filter((m) => !page?.markers.some((n) => n.personId === m.personId))
    : [];
  return { transition: active, leaving, registerLeaving, finish };
}

/** People leaving the stage, drawn where they were until they have faded out. */
export function LeavingMarkers({
  leaving,
  peopleById,
  register,
  render,
}: {
  leaving: readonly Marker[];
  peopleById: ReadonlyMap<ID, Person>;
  register: (personId: ID, node: Konva.Node | null) => void;
  render: (person: Person) => ReactNode;
}) {
  return (
    <>
      {leaving.map((m) => {
        const person = peopleById.get(m.personId);
        if (!person) return null;
        return (
          <Group
            key={`leaving-${m.personId}`}
            x={m.x}
            y={m.y}
            listening={false}
            ref={(node) => register(m.personId, node)}
          >
            {render(person)}
          </Group>
        );
      })}
    </>
  );
}
