import { useEffect, useMemo, useRef } from 'react';
import { marked } from 'marked';
import manualSource from '../../../docs/manual-usuario.md?raw';
import { t } from '../i18n';

/** Screenshots the manual links as `images/<name>.png`, bundled with the app. */
const IMAGES = import.meta.glob<string>('../../../docs/images/*.png', {
  eager: true,
  query: '?url',
  import: 'default',
});
const IMAGE_URLS = new Map(
  Object.entries(IMAGES).map(([path, url]) => [`images/${path.split('/').pop() ?? ''}`, url]),
);

/** Points the manual's relative image paths at the bundled files. */
function withBundledImages(html: string): string {
  return html.replace(/src="(images\/[^"]+)"/gu, (match, src: string) => {
    const url = IMAGE_URLS.get(src);
    return url ? `src="${url}" loading="lazy"` : match;
  });
}

/** Opens the manual in its own window (the main process creates it or brings it to the front). */
export function openManual(): void {
  void window.markbook.openManual();
}

/** Sections (level-2 headings) for the table of contents. */
function sections(source: string): string[] {
  return marked
    .lexer(source)
    .filter((tok) => tok.type === 'heading' && tok.depth === 2)
    .map((tok) => (tok as { text: string }).text);
}

/**
 * The user manual (docs/manual-usuario.md, bundled with the app), shown full-window in the
 * manual window. It is our own file, so its HTML is trusted.
 */
export function ManualPage() {
  const html = useMemo(() => withBundledImages(marked.parse(manualSource, { async: false })), []);
  const toc = useMemo(() => sections(manualSource), []);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.title = `${t.help.manual} · ${t.app.name}`;
  }, []);

  const goTo = (index: number): void => {
    bodyRef.current?.querySelectorAll('h2')[index]?.scrollIntoView({ block: 'start' });
  };

  return (
    <div className="flex h-screen bg-app text-fg">
      <nav
        aria-label={t.help.contents}
        className="w-60 shrink-0 overflow-y-auto border-r border-line bg-panel px-3 py-5 max-[720px]:hidden"
      >
        <div className="mb-3 px-2 text-[11px] font-semibold tracking-wider text-faint uppercase">
          {t.help.contents}
        </div>
        <ul className="space-y-0.5">
          {toc.map((title, i) => (
            <li key={title}>
              <button
                type="button"
                onClick={() => goTo(i)}
                className="w-full rounded-md px-2 py-1 text-left text-muted hover:bg-raised hover:text-fg"
              >
                {title}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main aria-label={t.help.manual} className="min-w-0 flex-1 overflow-y-auto">
        <div
          ref={bodyRef}
          className="manual mx-auto max-w-[860px] px-8 py-6"
          onClick={(e) => {
            // Links never navigate the manual window away.
            if ((e.target as HTMLElement).closest('a')) e.preventDefault();
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </main>
    </div>
  );
}
