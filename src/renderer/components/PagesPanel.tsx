import { useEffect, useRef } from 'react';
import { t } from '../i18n';
import { PageCanvas } from '../canvas/PageCanvas';
import { useSongStore } from '../store/songStore';

const THUMB_WIDTH = 144;

export function PagesPanel() {
  const pages = useSongStore((s) => s.song.pages);
  const people = useSongStore((s) => s.song.people);
  const settings = useSongStore((s) => s.song.settings);
  const currentPageId = useSongStore((s) => s.currentPageId);
  const setCurrentPage = useSongStore((s) => s.setCurrentPage);
  const activeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentPageId]);

  return (
    <aside
      className="flex w-[220px] shrink-0 flex-col border-r border-line bg-app"
      aria-label={t.pages.heading}
    >
      <h2 className="px-3 pt-4 pb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">
        {t.pages.heading}
      </h2>
      <ol className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
        {pages.map((page, index) => {
          const active = page.id === currentPageId;
          return (
            <li key={page.id}>
              <button
                ref={active ? activeRef : undefined}
                type="button"
                onClick={() => setCurrentPage(page.id)}
                aria-current={active ? 'true' : undefined}
                className={`flex w-full gap-2 rounded-lg p-2 text-left ${
                  active ? 'bg-raised' : 'hover:bg-panel'
                }`}
              >
                <span className="w-5 shrink-0 pt-0.5 text-right text-[12px] text-muted">{index + 1}</span>
                <span className="min-w-0 flex-1">
                  <span
                    className={`block overflow-hidden rounded-md border-2 ${
                      active ? 'border-accent' : 'border-transparent'
                    }`}
                    style={{ width: THUMB_WIDTH + 4 }}
                  >
                    <PageCanvas
                      width={THUMB_WIDTH}
                      page={page}
                      pageNumber={index + 1}
                      people={people}
                      settings={settings}
                      detail="thumbnail"
                    />
                  </span>
                  <span className={`mt-1.5 block truncate ${page.title ? '' : 'text-faint italic'}`}>
                    {page.title ?? t.pages.untitled}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
