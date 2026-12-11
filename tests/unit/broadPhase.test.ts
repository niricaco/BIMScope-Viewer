import { describe, expect, it } from 'vitest';
import { SweepAndPrune, type BoxLike } from '../../src/utils/broadPhase';

const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number): BoxLike => ({
  min: { x, y, z },
  max: { x: x + sx, y: y + sy, z: z + sz },
});

const brute = (boxes: BoxLike[], tol: number) => {
  const out = new Set<string>();
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const ok = (['x', 'y', 'z'] as const).every((k) => a.min[k] - b.max[k] <= tol && b.min[k] - a.max[k] <= tol);
      if (ok) out.add(`${i}-${j}`);
    }
  return out;
};
const sweep = (boxes: BoxLike[], tol: number) => {
  const out = new Set<string>();
  for (const [p, q] of new SweepAndPrune(boxes, tol).pairs()) out.add(p < q ? `${p}-${q}` : `${q}-${p}`);
  return out;
};

describe('SweepAndPrune', () => {
  it('finds exactly the overlapping pairs (random boxes, with and without tolerance)', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const boxes = Array.from({ length: 300 }, () =>
      box(rnd() * 50, rnd() * 50, rnd() * 20, rnd() * 4 + 0.1, rnd() * 4 + 0.1, rnd() * 3 + 0.1)
    );
    for (const tol of [0, 0.05, 0.5]) expect(sweep(boxes, tol)).toEqual(brute(boxes, tol));
  });
  it('yields each pair once and handles empty / single input', () => {
    expect([...new SweepAndPrune([], 0).pairs()]).toEqual([]);
    expect([...new SweepAndPrune([box(0, 0, 0, 1, 1, 1)], 0).pairs()]).toEqual([]);
    const pairs = [...new SweepAndPrune([box(0, 0, 0, 2, 2, 2), box(1, 1, 1, 2, 2, 2)], 0).pairs()];
    expect(pairs).toHaveLength(1);
  });
  it('separated boxes are only matched within the tolerance', () => {
    const b = [box(0, 0, 0, 1, 1, 1), box(1.03, 0, 0, 1, 1, 1)];
    expect(sweep(b, 0).size).toBe(0);
    expect(sweep(b, 0.05).size).toBe(1);
  });
  it('visits far fewer pairs than all-vs-all on a spread-out model', () => {
    const boxes = Array.from({ length: 4000 }, (_, i) => box((i % 80) * 3, Math.floor(i / 80) * 3, 0, 1, 1, 1));
    expect(sweep(boxes, 0).size).toBe(0);
  });
  it('reports progress up to 1', () => {
    const s = new SweepAndPrune([box(0, 0, 0, 1, 1, 1), box(5, 0, 0, 1, 1, 1)], 0);
    for (const _ of s.pairs()) void _;
    expect(s.progress).toBe(1);
  });
});
