import { describe, expect, it } from 'vitest';
import { initialsFromName, normalizeInitials } from '@shared/utils/initials';

describe('initialsFromName', () => {
  it.each([
    // One letter per word, up to three.
    ['Esther', 'E'],
    ['Jose Luis', 'JL'],
    ['Manuel Gomez Rodriguez', 'MGR'],
    ['José Gómez', 'JG'],
    ['Nerea', 'N'],
    ['Marta C.', 'MC'],
    ['Ana María', 'AM'],
    ['María de la O', 'MO'],
    ['  álvaro   ruiz  ', 'ÁR'],
    ['Juan Carlos Pérez López', 'JCP'],
    ['Ana-Belén Sanz', 'ABS'],
    ['', ''],
  ])('%s → %s', (name, expected) => {
    expect(initialsFromName(name)).toBe(expected);
  });
});

describe('normalizeInitials', () => {
  it('upper-cases, strips spaces and truncates to 3 characters', () => {
    expect(normalizeInitials(' m c ')).toBe('MC');
    expect(normalizeInitials('abcd')).toBe('ABC');
  });
});
