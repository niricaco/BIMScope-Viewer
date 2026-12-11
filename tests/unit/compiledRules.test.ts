import { describe, expect, it } from 'vitest';
import {
  UNGROUPED, compileGroupRules, groupIdsOf, setPairEnabled, shouldTestPair, shouldTestPairCompiled,
  type ClashGroupConfig,
} from '../../src/utils/clashGroups';

describe('compiled group rules match the readable rules', () => {
  let cfg: ClashGroupConfig = {
    groups: [
      { id: 'a', name: 'A', members: [{ kind: 'model', fileName: 'a.ifc' }] },
      { id: 'b', name: 'B', members: [{ kind: 'type', ifcType: 'IFCPIPESEGMENT' }] },
      { id: 'c', name: 'C', members: [{ kind: 'model', fileName: 'c.ifc' }, { kind: 'type', ifcType: 'IFCBEAM' }] },
    ],
    disabledPairs: [],
  };
  cfg = setPairEnabled(setPairEnabled(setPairEnabled(cfg, 'a', 'b', false), UNGROUPED, 'c', false), UNGROUPED, UNGROUPED, false);
  const rules = compileGroupRules(cfg);
  const files = ['a.ifc', 'c.ifc', 'x.ifc'];
  const types = ['IFCWALL', 'IFCPIPESEGMENT', 'IFCBEAM'];

  it('gives the same answer for every file/type combination pair', () => {
    for (const fa of files) for (const ta of types) for (const fb of files) for (const tb of types) {
      const slow = shouldTestPair(groupIdsOf(fa, ta, cfg.groups), groupIdsOf(fb, tb, cfg.groups), cfg);
      const fast = shouldTestPairCompiled(rules.indicesOf(fa, ta), rules.indicesOf(fb, tb), rules);
      expect(fast, `${fa}/${ta} vs ${fb}/${tb}`).toBe(slow);
    }
  });
  it('caches group indices per file and type', () => {
    expect(rules.indicesOf('a.ifc', 'IFCWALL')).toBe(rules.indicesOf('a.ifc', 'IFCWALL'));
  });
});
