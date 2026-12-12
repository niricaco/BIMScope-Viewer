import { describe, it, expect } from 'vitest';
import { formatDistance } from '../../src/utils/units';

describe('formatDistance', () => {
  it('metric', () => {
    expect(formatDistance(1.2346, 'm')).toBe('1.235 m');
    expect(formatDistance(1.2346, 'cm')).toBe('123.5 cm');
    expect(formatDistance(1.2346, 'mm')).toBe('1235 mm');
  });
  it('imperial: feet and inches to 1/16, or decimal inches', () => {
    expect(formatDistance(0.3048, 'ft')).toBe(`1' 0"`);
    expect(formatDistance(0.3048 + 0.0254 * 3.5, 'ft')).toBe(`1' 3 1/2"`);
    expect(formatDistance(0.0254 * 5, 'ft')).toBe(`5"`);
    expect(formatDistance(0.0254 * 2.5, 'in')).toBe('2.50 in');
  });
});
