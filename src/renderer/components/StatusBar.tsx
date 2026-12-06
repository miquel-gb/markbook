import { format, t } from '../i18n';
import { selectCurrentPage, selectCurrentPageIndex, useSongStore } from '../store/songStore';
import { useUiStore } from '../store/uiStore';

export function StatusBar() {
  const total = useSongStore((s) => s.song.pages.length);
  const index = useSongStore(selectCurrentPageIndex);
  const onStage = useSongStore((s) => selectCurrentPage(s)?.markers.length ?? 0);
  const people = useSongStore((s) => s.song.people);
  const selectedIds = useUiStore((s) => s.selectedPersonIds);
  const names = people.filter((p) => selectedIds.includes(p.id)).map((p) => p.name);

  return (
    <footer className="flex h-7 shrink-0 items-center gap-4 border-t border-line bg-app px-4 text-[11px] text-muted">
      <span>{format(t.status.pageOf, { current: index + 1, total })}</span>
      <span>
        {onStage === 1 ? t.status.peopleOnStageOne : format(t.status.peopleOnStage, { count: onStage })}
      </span>
      {names.length > 0 && (
        <span className="truncate">
          {format(names.length > 1 ? t.status.selectedMany : t.status.selected, { names: names.join(', ') })}
        </span>
      )}
    </footer>
  );
}
