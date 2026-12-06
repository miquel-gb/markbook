import { format, t } from '../i18n';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';

export function StatusBar() {
  const total = useSongStore((s) => s.song.pages.length);
  const index = useSongStore(selectCurrentPageIndex);
  const onStage = useSongStore((s) => selectCurrentPage(s)?.markers.length ?? 0);

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-line bg-app px-4 text-[11px] text-muted">
      <span>{format(t.status.pageOf, { current: index + 1, total })}</span>
      <span>{format(t.status.peopleOnStage, { count: onStage })}</span>
    </footer>
  );
}
