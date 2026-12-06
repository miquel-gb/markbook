import { PagesPanel } from '../components/PagesPanel';
import { Sidebar } from '../components/Sidebar';
import { StageArea } from '../components/StageArea';
import { StatusBar } from '../components/StatusBar';
import { Toolbar } from '../components/Toolbar';
import { useUiStore } from '../store/uiStore';

/** Four-zone editor: toolbar, page thumbnails, 16:9 stage and the notes/cast sidebar. */
export function EditorView() {
  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  return (
    <>
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        <PagesPanel />
        <StageArea />
        {sidebarOpen && <Sidebar />}
      </div>
      <StatusBar />
    </>
  );
}
