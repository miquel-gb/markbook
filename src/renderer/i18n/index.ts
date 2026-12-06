import { es, type Messages } from '@shared/i18n/es';

/** Active UI strings. Only Spanish exists for now. */
export const t: Messages = es;

/** Replaces {key} placeholders: format('Página {n}', { n: 3 }) → 'Página 3'. */
export function format(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/gu, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}
