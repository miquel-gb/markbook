import { useId, useState } from 'react';
import { t } from '../../i18n';
import { type TextPromptOptions, useDialogStore } from '../../store/dialogStore';
import { Button, Modal } from './Modal';

/** Renders the pending `askChoice()` / `askText()` request, if any. */
export function RequestDialog() {
  const request = useDialogStore((s) => s.request);
  const resolve = useDialogStore((s) => s.resolveRequest);
  if (!request) return null;

  if (request.kind === 'text') {
    return <TextPrompt key={request.options.title} options={request.options} onDone={resolve} />;
  }

  const { title, message, details, choices } = request.options;
  return (
    <Modal
      title={title}
      onClose={() => resolve(null)}
      footer={choices.map((choice, i) => (
        <Button
          key={choice.id}
          variant={choice.variant ?? 'secondary'}
          onClick={() => resolve(choice.id)}
          {...(i === choices.length - 1 ? { 'data-autofocus': true } : {})}
        >
          {choice.label}
        </Button>
      ))}
    >
      <p className="leading-relaxed whitespace-pre-line text-muted">{message}</p>
      {details && (
        <details className="mt-3 text-[12px] text-faint">
          <summary className="cursor-pointer select-none">{t.files.technicalDetails}</summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded bg-app p-2 whitespace-pre-wrap">{details}</pre>
        </details>
      )}
    </Modal>
  );
}

function TextPrompt({ options, onDone }: { options: TextPromptOptions; onDone: (v: string | null) => void }) {
  const [value, setValue] = useState(options.initialValue);
  const id = useId();
  const submit = (): void => {
    if (value.trim()) onDone(value.trim());
  };
  return (
    <Modal
      title={options.title}
      onClose={() => onDone(null)}
      footer={
        <>
          <Button onClick={() => onDone(null)}>{t.common.cancel}</Button>
          <Button variant="primary" onClick={submit} disabled={!value.trim()}>
            {options.confirmLabel}
          </Button>
        </>
      }
    >
      <label htmlFor={id} className="mb-1.5 block text-[12px] text-muted">
        {options.label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') submit();
        }}
        className="w-full rounded-md border border-line bg-app px-3 py-2 outline-none focus:border-accent"
      />
    </Modal>
  );
}
