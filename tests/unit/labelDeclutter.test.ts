import { describe, expect, it } from 'vitest';
import { declutterLabels, shouldShowLabel, type LabelCandidate } from '../../src/utils/labelDeclutter';

const L = (id: string, x: number, y: number, camDist: number, hovered = false): LabelCandidate => ({
  id, x, y, w: 60, h: 24, camDist, hovered,
});

describe('shouldShowLabel', () => {
  it('hides short lines and honours the switch', () => {
    expect(shouldShowLabel({ hovered: false, showLabels: true, lineLengthPx: 29 })).toBe(false);
    expect(shouldShowLabel({ hovered: false, showLabels: true, lineLengthPx: 30 })).toBe(true);
    expect(shouldShowLabel({ hovered: false, showLabels: false, lineLengthPx: 500 })).toBe(false);
  });
  it('hover always shows, even for short lines or when labels are off', () => {
    expect(shouldShowLabel({ hovered: true, showLabels: false, lineLengthPx: 2 })).toBe(true);
  });
});

describe('declutterLabels', () => {
  it('keeps non-overlapping labels', () => {
    expect(declutterLabels([L('a', 0, 0, 5), L('b', 200, 0, 9)]).map((l) => l.id)).toEqual(['a', 'b']);
  });
  it('the nearer label wins an overlap', () => {
    expect(declutterLabels([L('far', 10, 5, 20), L('near', 0, 0, 3)]).map((l) => l.id)).toEqual(['near']);
  });
  it('a hovered label beats a nearer one', () => {
    expect(declutterLabels([L('near', 0, 0, 3), L('hov', 10, 5, 50, true)]).map((l) => l.id)).toEqual(['hov']);
  });
  it('handles an empty list', () => expect(declutterLabels([])).toEqual([]));
});
