import { useMemo, useRef } from 'react';
import { marked } from 'marked';
import manualSource from '../../../docs/MANUAL.md?raw';
import { t } from '../i18n';
import { useDialogStore } from '../store/dialogStore';
import { Modal } from './ui/Modal';

export function ManualDialogHost() {
  const open = useDialogStore((s) => s.manualOpen);
  return open ? <ManualDialog onClose={() => useDialogStore.getState().setManualOpen(false)} /> : null;
}

export function openManual(): void {
  useDialogStore.getState().setManualOpen(true);
}

/** Sections (level-2 headings) for the table of contents. */
function sections(source: string): string[] {
  return marked
    .lexer(source)
    .filter((tok) => tok.type === 'heading' && tok.depth === 2)
    .map((tok) => (tok as { text: string }).text);
}

/**
 * The user manual (docs/MANUAL.md, bundled with the app) rendered in a dialog. It is our own
 * file, so its HTML is trusted.
 */
function ManualDialog({ onClose }: { onClose: () => void }) {
  const html = useMemo(() => marked.parse(manualSource, { async: false }), []);
  const toc = useMemo(() => sections(manualSource), []);
  const bodyRef = useRef<HTMLDivElement>(null);

  const goTo = (index: number): void => {
    bodyRef.current?.querySelectorAll('h2')[index]?.scrollIntoView({ block: 'start' });
  };

  return (
    <Modal title={t.help.manual} onClose={onClose} widthClass="w-[960px]">
      <div className="flex gap-6">
        <nav aria-label={t.help.contents} className="sticky top-0 w-52 shrink-0 self-start">
          <ul className="space-y-1">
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
        <div
          ref={bodyRef}
          className="manual min-w-0 flex-1"
          onClick={(e) => {
            // Links never navigate the app window away.
            if ((e.target as HTMLElement).closest('a')) e.preventDefault();
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    </Modal>
  );
}
