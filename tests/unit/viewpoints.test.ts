import { describe, expect, it } from 'vitest';
import { parseViewpointsJson } from '../../src/utils/viewpointStorage';

const planes = (on = false) => ({
  x: { enabled: on, position: 1, flip: false },
  y: { enabled: false, position: 0, flip: true },
  z: { enabled: false, position: 0, flip: false },
});
const good = {
  name: 'Corner',
  camera: { position: [1, 2, 3], target: [0, 0, 0] },
  section: { enabled: true, planes: planes(true) },
  hiddenTypes: ['IFCSLAB'],
  hiddenStoreys: [],
  hiddenModels: [],
};

describe('parseViewpointsJson', () => {
  it('accepts a valid viewpoint and assigns fresh ids', () => {
    const out = parseViewpointsJson(JSON.stringify({ app: 'x', viewpoints: [good, good] }));
    expect(out).toHaveLength(2);
    expect(out[0].id).not.toBe(out[1].id);
    expect(out[0].hiddenTypes).toEqual(['IFCSLAB']);
    expect(out[0].section.planes.y.flip).toBe(true);
  });
  it('skips entries with bad cameras or sections', () => {
    const bad1 = { ...good, camera: { position: [1, 2], target: [0, 0, 0] } };
    const bad2 = { ...good, camera: { position: [1, 2, NaN], target: [0, 0, 0] } };
    const bad3 = { ...good, section: { enabled: true } };
    const bad4 = { camera: good.camera, section: good.section };
    expect(parseViewpointsJson(JSON.stringify({ viewpoints: [bad1, bad2, bad3, bad4, good] }))).toHaveLength(1);
  });
  it('truncates long names and tolerates missing list', () => {
    const out = parseViewpointsJson(JSON.stringify({ viewpoints: [{ ...good, name: 'x'.repeat(200) }] }));
    expect(out[0].name).toHaveLength(80);
    expect(parseViewpointsJson('{}')).toEqual([]);
  });
  it('throws on invalid JSON', () => {
    expect(() => parseViewpointsJson('nope')).toThrow();
  });
});
