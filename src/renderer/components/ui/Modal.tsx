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
        className={`${widthClass} max-h-[90vh] overflow-hidden rounded-xl border border-line bg-panel shadow-2xl outline-none`}
      >
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h2 id={titleId} className="text-[17px] font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.close}
            className="rounded-md p-1 text-muted hover:bg-raised hover:text-fg"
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
    primary: 'bg-fg text-app font-semibold hover:bg-white',
    secondary: 'border border-line text-fg hover:bg-raised',
    danger: 'bg-red-500 text-white font-semibold hover:bg-red-400',
  }[variant];
  return (
    <button
      type="button"
      {...props}
      className={`rounded-md px-4 py-2 disabled:pointer-events-none disabled:opacity-50 ${styles} ${className}`}
    />
  );
}
