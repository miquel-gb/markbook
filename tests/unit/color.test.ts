import { describe, expect, it } from 'vitest';
import { contrastTextColor, parseHex } from '@shared/utils/color';
import { PERSON_PALETTE } from '@shared/model/constants';

describe('parseHex', () => {
  it('parses short and long hex', () => {
    expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHex('#E53935')).toEqual({ r: 0xe5, g: 0x39, b: 0x35 });
  });
  it('rejects invalid input', () => {
    expect(parseHex('red')).toBeNull();
    expect(parseHex('#12345')).toBeNull();
  });
});

describe('contrastTextColor', () => {
  it('uses white on dark colours and black on light ones', () => {
    expect(contrastTextColor('#000000')).toBe('#FFFFFF');
    expect(contrastTextColor('#2962FF')).toBe('#FFFFFF');
    expect(contrastTextColor('#FFD600')).toBe('#000000');
    expect(contrastTextColor('#FFFFFF')).toBe('#000000');
  });
  it('falls back to white for invalid colours', () => {
    expect(contrastTextColor('nope')).toBe('#FFFFFF');
  });
  it('palette has 20 distinct valid colours', () => {
    expect(new Set(PERSON_PALETTE).size).toBe(20);
    for (const c of PERSON_PALETTE) expect(parseHex(c)).not.toBeNull();
  });
});
