import { describe, expect, it } from 'vitest';
import fs from 'node:fs';

describe('versioning', () => {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  it('package.json version is SemVer', () => expect(pkg.version).toMatch(/^\d+\.\d+\.\d+$/));
  it('latest CHANGELOG heading matches package.json', () => {
    const m = fs.readFileSync('CHANGELOG.md', 'utf8').match(/^## \[(\d+\.\d+\.\d+)\]/m);
    expect(m?.[1]).toBe(pkg.version);
  });
  it('licence is AGPL, never MIT', () => {
    expect(pkg.license).toBe('AGPL-3.0-or-later');
    expect(fs.readFileSync('LICENSE', 'utf8')).toContain('GNU AFFERO GENERAL PUBLIC LICENSE');
  });
});
