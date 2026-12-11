import { describe, expect, it } from 'vitest';
import { en } from '../../src/i18n/en';
import { hu } from '../../src/i18n/hu';

const keys = (o: unknown, p = ''): string[] =>
  o && typeof o === 'object'
    ? Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => keys(v, p + k + '.'))
    : [p.slice(0, -1)];

describe('i18n', () => {
  it('en and hu define exactly the same keys', () => {
    const e = new Set(keys(en));
    const h = new Set(keys(hu));
    expect([...e].filter((k) => !h.has(k))).toEqual([]);
    expect([...h].filter((k) => !e.has(k))).toEqual([]);
  });
});
