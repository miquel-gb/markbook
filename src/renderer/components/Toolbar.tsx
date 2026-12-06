import type { ReactNode } from 'react';
import {
  Circle,
  Clapperboard,
  Grid3x3,
  Layers,
  Route,
  MousePointer2,
  MoveUpRight,
  PanelRight,
  Redo2,
  Slash,
  Square,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { format, t } from '../i18n';
import { useHistory, useSongStore } from '../store/songStore';
import { MAX_ZOOM, stepZoom, type Tool, useUiStore } from '../store/uiStore';

const TOOLS: ReadonlyArray<{ id: Tool; label: string; icon: ReactNode }> = [
  { id: 'select', label: t.tools.select, icon: <MousePointer2 size={16} /> },
  { id: 'text', label: t.tools.text, icon: <Type size={16} /> },
  { id: 'arrow', label: t.tools.arrow, icon: <MoveUpRight size={16} /> },
  { id: 'line', label: t.tools.line, icon: <Slash size={16} /> },
  { id: 'rect', label: t.tools.rect, icon: <Square size={16} /> },
];

export function Toolbar() {
  const zoomPercent = useUiStore((s) => Math.round(s.zoom * 100));
  const setZoom = useUiStore((s) => s.setZoom);
  const tool = useUiStore((s) => s.tool);
  const setTool = useUiStore((s) => s.setTool);
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const toggleSidebar = useUiStore((s) => s.toggleSidebar);
  const ghostEnabled = useUiStore((s) => s.ghostEnabled);
  const toggleGhost = useUiStore((s) => s.toggleGhost);
  const pathsEnabled = useUiStore((s) => s.pathsEnabled);
  const togglePaths = useUiStore((s) => s.togglePaths);
  const animatePages = useUiStore((s) => s.animatePages);
  const toggleAnimatePages = useUiStore((s) => s.toggleAnimatePages);
  const showGrid = useSongStore((s) => s.song.settings.showGrid);
  const shapeKind = useUiStore((s) => s.shapeKind);
  const canUndo = useHistory((h) => h.pastStates.length > 0);
  const canRedo = useHistory((h) => h.futureStates.length > 0);
  const undo = useSongStore((s) => s.undo);
  const redo = useSongStore((s) => s.redo);

  return (
    <div className="flex h-12 shrink-0 items-center gap-1 border-b border-line bg-app px-3" role="toolbar">
      {TOOLS.map((item) => (
        <IconButton
          key={item.id}
          label={item.label}
          active={tool === item.id}
          onClick={() => setTool(item.id)}
        >
          {item.id === 'rect' && shapeKind === 'ellipse' ? <Circle size={16} /> : item.icon}
        </IconButton>
      ))}

      <Divider />
      <IconButton label={t.tools.undo} disabled={!canUndo} onClick={undo}>
        <Undo2 size={16} />
      </IconButton>
      <IconButton label={t.tools.redo} disabled={!canRedo} onClick={redo}>
        <Redo2 size={16} />
      </IconButton>

      <Divider />
      <button
        type="button"
        onClick={toggleGhost}
        aria-pressed={ghostEnabled}
        title={t.tools.ghostHint}
        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 ${
          ghostEnabled
            ? 'border-accent/50 bg-accent-soft text-fg'
            : 'border-transparent text-muted hover:text-fg'
        }`}
      >
        <Layers size={14} />
        {t.tools.ghost}
      </button>
      <button
        type="button"
        onClick={togglePaths}
        aria-pressed={pathsEnabled}
        title={t.tools.pathsHint}
        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 ${
          pathsEnabled
            ? 'border-accent/50 bg-accent-soft text-fg'
            : 'border-transparent text-muted hover:text-fg'
        }`}
      >
        <Route size={14} />
        {t.tools.paths}
      </button>
      <button
        type="button"
        onClick={toggleAnimatePages}
        aria-pressed={animatePages}
        title={t.tools.animateHint}
        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 ${
          animatePages
            ? 'border-accent/50 bg-accent-soft text-fg'
            : 'border-transparent text-muted hover:text-fg'
        }`}
      >
        <Clapperboard size={14} />
        {t.tools.animate}
      </button>
      <button
        type="button"
        onClick={() => useSongStore.getState().updateSettings({ showGrid: !showGrid })}
        aria-pressed={showGrid}
        title={t.tools.gridHint}
        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 ${
          showGrid ? 'border-accent/50 bg-accent-soft text-fg' : 'border-transparent text-muted hover:text-fg'
        }`}
      >
        <Grid3x3 size={14} />
        {t.tools.grid}
      </button>

      <div className="ml-auto flex items-center gap-3">
        <div className="flex items-center" role="group" aria-label={t.tools.zoomGroup}>
          <IconButton
            label={t.tools.zoomOut}
            disabled={zoomPercent <= 100}
            onClick={() => setZoom(stepZoom(useUiStore.getState().zoom, -1))}
          >
            <ZoomOut size={16} />
          </IconButton>
          <button
            type="button"
            title={t.tools.zoomReset}
            onClick={() => setZoom(1)}
            className="w-[92px] rounded-md px-1 py-1 text-center text-muted tabular-nums hover:bg-raised hover:text-fg"
            data-testid="zoom-level"
          >
            {format(t.tools.zoom, { percent: zoomPercent })}
          </button>
          <IconButton
            label={t.tools.zoomIn}
            disabled={zoomPercent >= MAX_ZOOM * 100}
            onClick={() => setZoom(stepZoom(useUiStore.getState().zoom, 1))}
          >
            <ZoomIn size={16} />
          </IconButton>
        </div>
        <IconButton label={t.tools.toggleSidebar} active={sidebarOpen} onClick={toggleSidebar}>
          <PanelRight size={16} />
        </IconButton>
      </div>
    </div>
  );
}

interface IconButtonProps {
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  children: ReactNode;
}

function IconButton({ label, active = false, disabled = false, onClick, children }: IconButtonProps) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-md ${
        active ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-raised hover:text-fg'
      } disabled:pointer-events-none disabled:opacity-40`}
    >
      {children}
    </button>
  );
}

function Divider() {
  return <span className="mx-2 h-5 w-px bg-line" aria-hidden="true" />;
}
