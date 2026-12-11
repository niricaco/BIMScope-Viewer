import { describe, expect, it } from 'vitest';
import { EDGES_STORAGE_KEY, readEdgesSetting, writeEdgesSetting } from '../../src/utils/edgesSetting';
import { migrateLocalStorage } from '../../src/utils/legacyMigration';

const memStore = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  const s = {
    get length() {
      return m.size;
    },
    key: (i: number) => Array.from(m.keys())[i] ?? null,
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => {
      m.set(k, String(v));
    },
    removeItem: (k: string) => {
      m.delete(k);
    },
  };
  return { s, m, asStorage: s as unknown as Storage };
};

describe('edges setting', () => {
  it('is on when nothing is saved', () => {
    expect(readEdgesSetting(memStore().s)).toBe(true);
  });

  it('respects an explicit off under the current key', () => {
    const { s } = memStore({ [EDGES_STORAGE_KEY]: '0' });
    expect(readEdgesSetting(s)).toBe(false);
  });

  it('ignores values saved under older keys', () => {
    const { s } = memStore({ kubiro_show_edges_v2: '0', bimscope_show_edges: '0' });
    expect(readEdgesSetting(s)).toBe(true);
  });

  it('is not turned off by the legacy migration', () => {
    const { s, m, asStorage } = memStore({ bimscope_show_edges_v2: '0', bimscope_show_edges: '0', bimscope_bg_color: '#000000' });
    migrateLocalStorage(asStorage);
    expect(readEdgesSetting(s)).toBe(true);
    expect(m.has('bimscope_show_edges_v2')).toBe(false);
    expect(m.has('kubiro_show_edges_v2')).toBe(false);
    expect(m.get('kubiro_bg_color')).toBe('#000000');
  });

  it('remembers an explicit switch-off and on again', () => {
    const { s, m } = memStore();
    writeEdgesSetting(false, s);
    expect(m.get(EDGES_STORAGE_KEY)).toBe('0');
    expect(readEdgesSetting(s)).toBe(false);
    writeEdgesSetting(true, s);
    expect(readEdgesSetting(s)).toBe(true);
  });
});
