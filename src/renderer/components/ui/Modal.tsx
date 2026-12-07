import { type ReactNode, useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';
import { t } from '../../i18n';

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Tailwind width class, e.g. "w-[720px]". */
  widthClass?: string;
}

/** Centred modal dialog with a dimmed backdrop. Escape closes it. */
export function Modal({ title, onClose, children, footer, widthClass = 'w-[480px]' }: ModalProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  useEffect(() => {
    // Focus the first field (or the dialog) when it opens.
    const panel = panelRef.current;
    const field = panel?.querySelector<HTMLElement>('input, textarea, select, [data-autofocus]');
    (field ?? panel)?.focus();
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`${widthClass} max-h-[90vh] overflow-hidden rounded-xl border border-line bg-raised shadow-[0_10px_40px_rgb(0_0_0/55%)] outline-none`}
      >
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id={titleId} className="text-[18px] font-bold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-md p-1 text-muted hover:text-fg"
          >
            <X size={16} />
          </button>
        </header>
        <div className="max-h-[calc(90vh-140px)] overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <footer className="flex items-center justify-end gap-2 border-t border-line px-6 py-4">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }) {
  const styles = {
    // The one main action of a dialog.
    primary: 'border border-accent bg-accent text-accent-ink font-semibold hover:brightness-110',
    secondary: 'border border-line bg-panel text-fg hover:border-muted',
    // Destructive: default look, red on hover (the safe choice is the primary button).
    danger: 'border border-line bg-panel text-fg hover:border-danger hover:text-danger',
  }[variant];
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md px-3 py-[7px] disabled:pointer-events-none disabled:opacity-40 ${styles} ${className}`}
    />
  );
}
