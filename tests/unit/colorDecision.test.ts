import { describe, expect, it } from 'vitest';
import { hasChroma, resolveInstanceColor, type ColorDecisionInput } from '../../src/utils/colorDecision';

const base: ColorDecisionInput = {
  colorByCategory: true,
  overrideAll: false,
  hasOwnColor: true,
  manualHex: undefined,
  categoryHex: '#112233',
  baseColorHex: 0xaa0000,
};

describe('hasChroma (neutral colours count as uncoloured)', () => {
  it('white, grey and black are neutral', () => {
    expect(hasChroma(1, 1, 1)).toBe(false);
    expect(hasChroma(0.5, 0.5, 0.5)).toBe(false);
    expect(hasChroma(0.55, 0.5, 0.5)).toBe(false);
    expect(hasChroma(0, 0, 0)).toBe(false);
  });
  it('clearly coloured values are not', () => {
    expect(hasChroma(0.8, 0.1, 0.1)).toBe(true);
    expect(hasChroma(0.5, 0.5, 0.62)).toBe(true);
  });
});

describe('resolveInstanceColor', () => {
  it('keeps the file colour when the instance has its own colour', () => {
    expect(resolveInstanceColor(base)).toBe(0xaa0000);
  });
  it('uses the category colour for uncoloured instances', () => {
    expect(resolveInstanceColor({ ...base, hasOwnColor: false })).toBe('#112233');
  });
  it('a manual colour always wins, even over a file colour', () => {
    expect(resolveInstanceColor({ ...base, manualHex: '#ff00ff' })).toBe('#ff00ff');
    expect(resolveInstanceColor({ ...base, hasOwnColor: false, manualHex: '#ff00ff' })).toBe('#ff00ff');
  });
  it('Override all replaces file colours with category colours, manual still wins', () => {
    expect(resolveInstanceColor({ ...base, overrideAll: true })).toBe('#112233');
    expect(resolveInstanceColor({ ...base, overrideAll: true, manualHex: '#ff00ff' })).toBe('#ff00ff');
  });
  it('with colour-by-category off nothing is replaced', () => {
    const off = { ...base, colorByCategory: false };
    expect(resolveInstanceColor({ ...off, hasOwnColor: false, overrideAll: true, manualHex: '#ff00ff' })).toBe(0xaa0000);
  });
});
