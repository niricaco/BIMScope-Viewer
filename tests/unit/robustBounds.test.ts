import { describe, expect, it } from 'vitest';
import { analyseBody, clusterStrays, coreLimits, inlierBox } from '../../src/engine/robustBounds';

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
  it('finds the dense main body even when a sizeable far cluster exists (percentiles would fail)', () => {
    const main = grid(5000); // ~1000 x 500 units
    const far = new Float32Array(900 * 3); // 15% of all points, ~700 km away
    for (let i = 0; i < 900; i++) far.set([6.8e8 + (i % 30) * 10, 0, 6.8e8 + Math.floor(i / 30) * 10], i * 3);
    const all = new Float32Array(main.length + far.length);
    all.set(main);
    all.set(far, main.length);
    const body = analyseBody([{ positions: all }])!;
    expect(body.limits.max[0]).toBeLessThan(2000);
    expect(body.strays).toHaveLength(1);
    expect(body.strays[0].count).toBe(900);
    expect(body.groups).toBe(2);
  });
  it('keeps neighbouring buildings of one plan together', () => {
    const a = grid(3000);
    const b = new Float32Array(a.length);
    for (let i = 0; i < a.length; i += 3) {
      b[i] = a[i] + 1500;
      b[i + 1] = a[i + 1];
      b[i + 2] = a[i + 2];
    }
    const all = new Float32Array(a.length * 2);
    all.set(a);
    all.set(b, a.length);
    const body = analyseBody([{ positions: all }])!;
    expect(body.strays).toHaveLength(0);
    expect(body.limits.max[0]).toBeGreaterThan(2400);
  });
});
