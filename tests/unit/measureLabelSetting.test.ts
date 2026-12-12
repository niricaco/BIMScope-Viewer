import { describe, it, expect } from 'vitest';
import { readMeasureLabelSize, writeMeasureLabelSize, MEASURE_LABEL_DEFAULT, MEASURE_LABEL_TTL_MS } from '../../src/utils/measureLabelSetting';

const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};

describe('measure label size setting', () => {
  it('defaults, remembers, and drops after 30 days unused', () => {
    const s = mem();
    expect(readMeasureLabelSize(1000, s)).toBe(MEASURE_LABEL_DEFAULT);
    writeMeasureLabelSize(21, 1000, s);
    expect(readMeasureLabelSize(2000, s)).toBe(21);
    expect(readMeasureLabelSize(2000 + MEASURE_LABEL_TTL_MS - 1, s)).toBe(21); // use refreshes the time
    expect(readMeasureLabelSize(2000 + 2 * MEASURE_LABEL_TTL_MS, s)).toBe(MEASURE_LABEL_DEFAULT);
    expect(s.m.size).toBe(0);
  });
});
