import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface MenuItem {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  danger?: boolean;
  shortcut?: string;
  /** Tooltip (e.g. the full path of a recent file). */
  hint?: string;
}

export type MenuEntry = MenuItem | 'separator' | { heading: string };

export interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuEntry[];
  onClose: () => void;
}

/**
 * Floating menu at a screen position; closes on outside click, Escape, scroll or blur. It is
 * rendered into <body>: inside a transformed parent (like the centred selection bar), a fixed
 * element would be placed relative to that parent instead of the window.
 */
export function ContextMenu({ x, y, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x, y });

  useLayoutEffect(() => {
    // Keep the menu inside the window.
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    setPos({
      x: Math.min(x, window.innerWidth - width - 8),
      y: Math.min(y, window.innerHeight - height - 8),
    });
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('blur', onClose);
    window.addEventListener('wheel', onClose, true);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('wheel', onClose, true);
    };
  }, [onClose]);

  return createPortal(
    <div
      ref={ref}
      role="menu"
      className="fixed z-50 min-w-56 rounded-lg border border-line bg-panel py-1 shadow-2xl"
      style={{ left: pos.x, top: pos.y }}
    >
      {items.map((item, i) =>
        item === 'separator' ? (
          <div key={`sep${i}`} className="my-1 h-px bg-line" role="separator" />
        ) : 'heading' in item ? (
          <div
            key={`h${i}`}
            className="px-3 pt-1.5 pb-1 text-[11px] font-semibold tracking-wider text-faint uppercase"
          >
            {item.heading}
          </div>
        ) : (
          <button
            key={`${i}:${item.label}`}
            type="button"
            role="menuitem"
            title={item.hint}
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onSelect();
            }}
            className={`flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left hover:bg-raised disabled:pointer-events-none disabled:opacity-40 ${
              item.danger ? 'text-danger' : ''
            }`}
          >
            <span className="max-w-80 truncate">{item.label}</span>
            {item.shortcut && <span className="text-[11px] text-faint">{item.shortcut}</span>}
          </button>
        ),
      )}
    </div>,
    document.body,
  );
}
