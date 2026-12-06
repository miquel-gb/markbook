/** Lower-case name particles that do not contribute an initial ("María de la O" → "MO"). */
const PARTICLES = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'i', 'da', 'do', 'van', 'von']);

export const MAX_INITIALS = 3;

/**
 * Builds initials from a person's name: first letter of each significant word, upper-case,
 * at most MAX_INITIALS characters. "José Gómez" → "JG", "Marta C." → "MC", "Nerea" → "N".
 */
export function initialsFromName(name: string): string {
  const words = name
    .trim()
    .split(/[\s\-.]+/u)
    .filter((w) => w.length > 0);
  const significant = words.filter((w, i) => i === 0 || !PARTICLES.has(w));
  return significant
    .map((w) => Array.from(w)[0] ?? '')
    .join('')
    .toLocaleUpperCase('es')
    .slice(0, MAX_INITIALS);
}

/** Normalises user-typed initials: trimmed, upper-case, max MAX_INITIALS characters. */
export function normalizeInitials(value: string): string {
  return Array.from(value.replace(/\s+/gu, '').toLocaleUpperCase('es')).slice(0, MAX_INITIALS).join('');
}
