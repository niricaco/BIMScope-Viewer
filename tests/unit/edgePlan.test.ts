import { describe, expect, it } from 'vitest';
import { EdgeBudget, edgeCaps, shouldBuildMeshEdges, sortLargestFirst } from '../../src/utils/edgePlan';

describe('edge caps', () => {
  it('uses 12M tris / 24M floats on desktop and 1.5M / 6M on touch', () => {
    expect(edgeCaps(false)).toEqual({ maxTris: 12_000_000, maxFloats: 24_000_000 });
    expect(edgeCaps(true)).toEqual({ maxTris: 1_500_000, maxFloats: 6_000_000 });
  });
});

describe('sortLargestFirst', () => {
  it('orders by size descending without mutating the input', () => {
    const input = [{ size: 1 }, { size: 9 }, { size: 4 }];
    expect(sortLargestFirst(input).map((i) => i.size)).toEqual([9, 4, 1]);
    expect(input.map((i) => i.size)).toEqual([1, 9, 4]);
    expect(sortLargestFirst([])).toEqual([]);
  });
});

describe('EdgeBudget', () => {
  it('takes everything under the caps and is not limited', () => {
    const b = new EdgeBudget({ maxTris: 100, maxFloats: 1000 });
    expect(b.check(40)).toBe('take');
    expect(b.check(40)).toBe('take');
    expect(b.limited).toBe(false);
  });
  it('skips one over-budget mesh but still takes smaller ones after it', () => {
    const b = new EdgeBudget({ maxTris: 100, maxFloats: 1000 });
    expect(b.check(60)).toBe('take');
    expect(b.check(60)).toBe('skip');
    expect(b.check(30)).toBe('take');
    expect(b.limited).toBe(true);
  });
  it('stops when the float budget is spent', () => {
    const b = new EdgeBudget({ maxTris: 100, maxFloats: 1000 });
    b.addFloats(1001);
    expect(b.check(1)).toBe('stop');
    expect(b.limited).toBe(true);
  });
});

describe('shouldBuildMeshEdges', () => {
  it('builds every mesh on desktop', () => {
    expect(shouldBuildMeshEdges(5_000_000, false)).toBe(true);
  });
  it('skips meshes above 200k triangles on touch devices', () => {
    expect(shouldBuildMeshEdges(200_001, true)).toBe(false);
    expect(shouldBuildMeshEdges(200_000, true)).toBe(true);
    expect(shouldBuildMeshEdges(10, true)).toBe(true);
  });
});
