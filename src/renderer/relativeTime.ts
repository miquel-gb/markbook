import { format, t } from './i18n';

/** Short relative time for status texts: "un momento", "3 min", "2 h", "4 d". */
export function formatRelativeTime(then: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - then) / 60_000);
  if (minutes < 1) return t.relativeTime.moment;
  if (minutes < 60) return format(t.relativeTime.minutes, { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return format(t.relativeTime.hours, { count: hours });
  return format(t.relativeTime.days, { count: Math.floor(hours / 24) });
}
