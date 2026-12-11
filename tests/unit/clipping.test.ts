import { describe, expect, it } from 'vitest';
import { buildClipPlane, isPointVisible } from '../../src/utils/clipping';

describe('buildClipPlane', () => {
  it('keeps the side below the plane by default (normal points down)', () => {
    const pl = buildClipPlane('y', { position: 5, flip: false });
    expect(pl).toEqual({ normal: [0, -1, 0], constant: 5 });
    expect(isPointVisible([0, 4, 0], [pl])).toBe(true);
    expect(isPointVisible([0, 6, 0], [pl])).toBe(false);
  });
  it('flip keeps the other side', () => {
    const pl = buildClipPlane('y', { position: 5, flip: true });
    expect(pl).toEqual({ normal: [0, 1, 0], constant: -5 });
    expect(isPointVisible([0, 4, 0], [pl])).toBe(false);
    expect(isPointVisible([0, 6, 0], [pl])).toBe(true);
  });
  it('builds a normal on the right axis', () => {
    expect(buildClipPlane('x', { position: 0, flip: false }).normal).toEqual([-1, 0, 0]);
    expect(buildClipPlane('z', { position: 0, flip: true }).normal).toEqual([0, 0, 1]);
  });
});

describe('isPointVisible', () => {
  const x = buildClipPlane('x', { position: 2, flip: false }); // keeps x <= 2
  const z = buildClipPlane('z', { position: 1, flip: true }); // keeps z >= 1
  it('needs every plane to pass', () => {
    expect(isPointVisible([1, 0, 2], [x, z])).toBe(true);
    expect(isPointVisible([3, 0, 2], [x, z])).toBe(false);
    expect(isPointVisible([1, 0, 0], [x, z])).toBe(false);
  });
  it('treats the plane itself as visible and no planes as all visible', () => {
    expect(isPointVisible([2, 0, 5], [x])).toBe(true);
    expect(isPointVisible([99, 99, 99], [])).toBe(true);
  });
  it('box extremes: a box of 0..2 is fully kept by a plane at its max, half cut at the middle', () => {
    const corners: [number, number, number][] = [];
    for (const a of [0, 2]) for (const b of [0, 1]) for (const c of [0, 1]) corners.push([a, b, c]);
    const atMax = buildClipPlane('x', { position: 2, flip: false });
    expect(corners.every((p) => isPointVisible(p, [atMax]))).toBe(true);
    const mid = buildClipPlane('x', { position: 1, flip: false });
    expect(corners.filter((p) => isPointVisible(p, [mid]))).toHaveLength(4);
  });
});
