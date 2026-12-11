import { beforeEach, describe, expect, it } from 'vitest';
import { defaultCategoryHex, loadCategoryColors, saveCategoryColors } from '../../src/utils/categoryColors';
import { getIfcCategoryLabel } from '../../src/utils/ifcCategories';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  (globalThis as unknown as { localStorage: Storage }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage;
});

describe('defaultCategoryHex', () => {
  it('is a stable hex colour', () => {
    expect(defaultCategoryHex('IFCWALL')).toMatch(/^#[0-9a-f]{6}$/);
    expect(defaultCategoryHex('IFCWALL')).toBe(defaultCategoryHex('ifcwall'));
  });
  it('gives known classes distinct colours', () => {
    const types = ['IFCWALL', 'IFCSLAB', 'IFCBEAM', 'IFCCOLUMN', 'IFCDOOR', 'IFCWINDOW', 'IFCPIPESEGMENT'];
    expect(new Set(types.map(defaultCategoryHex)).size).toBe(types.length);
  });
  it('handles unknown classes deterministically', () => {
    expect(defaultCategoryHex('IFCSOMETHINGNEW')).toBe(defaultCategoryHex('IFCSOMETHINGNEW'));
  });
});

describe('category colour storage', () => {
  it('round-trips per file and removes on empty', () => {
    saveCategoryColors(['a.ifc'], { IFCWALL: '#ff0000' });
    expect(loadCategoryColors(['a.ifc'])).toEqual({ IFCWALL: '#ff0000' });
    expect(loadCategoryColors(['b.ifc'])).toEqual({});
    saveCategoryColors(['a.ifc'], {});
    expect(loadCategoryColors(['a.ifc'])).toEqual({});
  });
});

describe('getIfcCategoryLabel', () => {
  it('shows CAD layer keys as "layer · file"', () => {
    expect(getIfcCategoryLabel('cad:plan.dxf|WALLS')).toBe('WALLS · plan.dxf');
  });
  it('keeps non-IFC names', () => expect(getIfcCategoryLabel('SketchUp')).toBe('SketchUp'));
  it('labels known IFC classes in both languages', () => {
    expect(getIfcCategoryLabel('IFCWALL', 'en')).toContain('Wall');
    expect(getIfcCategoryLabel('IFCWALL', 'hu')).not.toBe(getIfcCategoryLabel('IFCWALL', 'en'));
  });
});
