import { type CSSProperties, useEffect, useRef, useState } from 'react';
import type { TextAnnotation } from '@shared/model/types';
import { t } from '../i18n';
import { TEXT_LINE_HEIGHT, TEXT_PADDING } from './AnnotationNode';

interface TextEditorProps {
  annotation: TextAnnotation;
  /** Stage scale (CSS pixels per logical unit). */
  scale: number;
  /** Called once with the final text (Escape, Ctrl+Enter or clicking elsewhere). */
  onDone: (text: string) => void;
}

/** In-place editor laid over a text annotation (HTML textarea matching the canvas text). */
export function TextEditor({ annotation: a, scale, onDone }: TextEditorProps) {
  const [text, setText] = useState(a.text);
  const ref = useRef<HTMLTextAreaElement>(null);
  const done = useRef(false);

  const finish = (): void => {
    if (done.current) return;
    done.current = true;
    onDone(ref.current?.value ?? text);
  };

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const style: CSSProperties & { fieldSizing?: string } = {
    left: a.x * scale,
    top: a.y * scale,
    transform: `rotate(${a.rotation}deg)`,
    transformOrigin: 'top left',
    fontSize: a.fontSize * scale,
    lineHeight: TEXT_LINE_HEIGHT,
    padding: TEXT_PADDING * scale,
    color: a.color,
    caretColor: a.color,
    fieldSizing: 'content',
    minWidth: a.fontSize * scale * 3,
  };

  return (
    <textarea
      ref={ref}
      value={text}
      aria-label={t.annotations.textLabel}
      placeholder={t.annotations.textPlaceholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) {
          e.preventDefault();
          finish();
        }
        e.stopPropagation();
      }}
      rows={1}
      spellCheck={false}
      className="absolute resize-none overflow-hidden rounded-sm border border-dashed border-accent bg-black/40 font-bold whitespace-pre outline-none placeholder:text-white/30"
      style={style}
    />
  );
}
