import { describe, expect, it } from 'vitest';
import { cleanCadText } from '../../src/engine/cadTextClean';

describe('cleanCadText', () => {
  it('splits MTEXT paragraphs and strips formatting', () => {
    expect(cleanCadText('{\\fArial|b1;Line one}\\PLine \\H2.5;two', true)).toEqual(['Line one', 'Line two']);
  });
  it('maps %% control codes', () => {
    expect(cleanCadText('%%c50 at 45%%d %%p2', false)).toEqual(['Ø50 at 45° ±2']);
  });
  it('keeps escaped backslashes and drops empty text', () => {
    expect(cleanCadText('a\\\\b', true)).toEqual(['a\\b']);
    expect(cleanCadText('', true)).toEqual([]);
  });
});
