import { describe, expect, it } from 'vitest';
import { INVERSE_MIN_DIFF, luminance, measureLineColors, patchAdaptiveFragment, type RGB } from '../../src/utils/adaptiveLine';

describe('measureLineColors', () => {
  it('keeps the inverse colour over dark and bright backgrounds', () => {
    expect(measureLineColors([0, 0, 0]).core).toEqual([1, 1, 1]);
    expect(measureLineColors([1, 1, 1]).core).toEqual([0, 0, 0]);
    expect(measureLineColors([0.1, 0.1, 0.4]).core.map((v) => +v.toFixed(2))).toEqual([0.9, 0.9, 0.6]);
  });
  it('switches to black/white over mid-grey, by the background brightness', () => {
    expect(measureLineColors([0.5, 0.5, 0.5]).core).toEqual([1, 1, 1]); // lum 0.5 is not > 0.5 → white
    expect(measureLineColors([0.45, 0.45, 0.45]).core).toEqual([1, 1, 1]);
    expect(measureLineColors([0.56, 0.56, 0.56]).core).toEqual([0, 0, 0]);
  });
  it('the line always differs clearly from the background it was chosen for', () => {
    for (let l = 0; l <= 1; l += 0.05) {
      const bg: RGB = [l, l, l];
      const { core } = measureLineColors(bg);
      expect(Math.abs(luminance(core) - luminance(bg))).toBeGreaterThanOrEqual(INVERSE_MIN_DIFF - 1e-9);
    }
  });
  it('outline is the opposite tone of the line', () => {
    expect(measureLineColors([0, 0, 0]).outline).toEqual([0, 0, 0]); // white line → black outline
    expect(measureLineColors([1, 1, 1]).outline).toEqual([1, 1, 1]); // black line → white outline
    expect(measureLineColors([0.5, 0.5, 0.5]).outline).toEqual([0, 0, 0]);
  });
  it('coloured mid-brightness backgrounds also get a readable line', () => {
    const { core } = measureLineColors([0.5, 0.2, 0.7]);
    expect(Math.abs(luminance(core) - luminance([0.5, 0.2, 0.7]))).toBeGreaterThan(0.3);
  });
});

describe('patchAdaptiveFragment', () => {
  const lineShader = 'void main() {\n gl_FragColor = vec4( diffuseColor.rgb, alpha );\n #include <tonemapping_fragment>\n #include <colorspace_fragment>\n}';
  it('replaces the output, drops tone mapping/colour-space and declares the uniforms', () => {
    const out = patchAdaptiveFragment(lineShader);
    expect(out).toContain('uniform sampler2D uBg;');
    expect(out).toContain('texture2D( uBg');
    expect(out).not.toContain('diffuseColor.rgb, alpha');
    expect(out).not.toContain('tonemapping_fragment');
    expect(out).not.toContain('colorspace_fragment');
    expect(out).toContain(INVERSE_MIN_DIFF.toFixed(2));
  });
  it('also patches the basic line material output', () => {
    const out = patchAdaptiveFragment('void main() {\n gl_FragColor = vec4( outgoingLight, diffuseColor.a );\n}');
    expect(out).toContain('coreCol');
  });
});
