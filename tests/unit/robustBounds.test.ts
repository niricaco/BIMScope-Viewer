import { describe, expect, it } from 'vitest';
import { clusterStrays, coreLimits, inlierBox } from '../../src/engine/robustBounds';

function grid(n: number): Float32Array {
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    a[i * 3] = (i % 100) * 10;
    a[i * 3 + 1] = 0;
    a[i * 3 + 2] = Math.floor(i / 100) * 10;
  }
  return a;
}

describe('robust bounds', () => {
  it('keeps a clean drawing untouched', () => {
    const p = grid(2000);
    const lim = coreLimits([{ positions: p }])!;
    expect(lim.outliers).toBe(0);
    expect(inlierBox(p, undefined, lim)!.max[0]).toBe(990);
  });
  it('ignores a few stray far-away points', () => {
    const base = grid(2000);
    const p = new Float32Array(base.length + 6);
    p.set(base);
    p.set([6.8e8, 0, 6.8e8, -5e7, 0, 3e8], base.length);
    const lim = coreLimits([{ positions: p }])!;
    expect(lim.outliers).toBe(2);
    const box = inlierBox(p, undefined, lim)!;
    expect(box.max[0]).toBe(990);
    expect(box.max[2]).toBe(190);
  });
  it('handles NaN and empty input', () => {
    expect(coreLimits([{ positions: new Float32Array(0) }])).toBeNull();
    const p = new Float32Array([NaN, 0, 0, 1, 1, 1, 2, 2, 2]);
    expect(coreLimits([{ positions: p }])).not.toBeNull();
  });
  it('groups far points into clusters', () => {
    const base = grid(2000);
    const p = new Float32Array(base.length + 12);
    p.set(base);
    p.set([6.8e8, 0, 6.8e8, 6.8e8 + 5, 0, 6.8e8 + 5, -9e8, 0, 1e8, -9e8, 0, 1e8 + 3], base.length);
    const lim = coreLimits([{ positions: p }])!;
    const clusters = clusterStrays([{ positions: p }], lim);
    expect(clusters).toHaveLength(2);
    expect(clusters[0].count).toBe(2);
    expect(clusters[0].layers).toEqual([0]);
  });
});
