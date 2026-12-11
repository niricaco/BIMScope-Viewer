import { describe, expect, it } from 'vitest';
import { formatDistance } from '../../src/utils/units';

describe('formatDistance', () => {
  it('formats metres with 3 decimals', () => expect(formatDistance(1.5, 'm')).toBe('1.500 m'));
  it('formats centimetres with 1 decimal', () => expect(formatDistance(1.234, 'cm')).toBe('123.4 cm'));
  it('rounds millimetres', () => expect(formatDistance(0.0126, 'mm')).toBe('13 mm'));
});
