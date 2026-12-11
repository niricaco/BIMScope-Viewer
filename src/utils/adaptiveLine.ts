// Adaptive contrast for the measurement overlay.
// A plain inverse colour (1 − background) disappears over mid-grey. So the overlay is drawn in its own pass,
// samples the already rendered picture, and chooses per pixel: the inverse colour when it differs enough in
// brightness, otherwise black or white, plus a thin outline in the opposite tone.
// The GLSL below must stay in sync with `measureLineColors` (unit-tested).

/** Minimum brightness difference between the background and its inverse to keep the inverse colour. */
export const INVERSE_MIN_DIFF = 0.35;

export type RGB = [number, number, number];

export const luminance = ([r, g, b]: RGB): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export interface MeasureLineColors {
  /** Colour of the line itself. */
  core: RGB;
  /** Colour of the 1 px outline: the opposite tone of the line. */
  outline: RGB;
}

/** Colours for a line pixel over the given (display-space, 0..1) background. */
export function measureLineColors(bg: RGB, minDiff = INVERSE_MIN_DIFF): MeasureLineColors {
  const inv: RGB = [1 - bg[0], 1 - bg[1], 1 - bg[2]];
  const lb = luminance(bg);
  const core: RGB =
    Math.abs(luminance(inv) - lb) >= minDiff ? inv : lb > 0.5 ? [0, 0, 0] : [1, 1, 1];
  const outline: RGB = luminance(core) > 0.5 ? [0, 0, 0] : [1, 1, 1];
  return { core, outline };
}

/** Replaces the fragment output of a three.js line material with the adaptive colour. */
export function patchAdaptiveFragment(shader: string): string {
  const glsl = /* glsl */ `
      vec3 bgCol = texture2D( uBg, gl_FragCoord.xy / uBgSize ).rgb;
      vec3 invCol = vec3( 1.0 ) - bgCol;
      const vec3 lumW = vec3( 0.2126, 0.7152, 0.0722 );
      float lumBg = dot( bgCol, lumW );
      float lumInv = dot( invCol, lumW );
      vec3 coreCol = abs( lumInv - lumBg ) >= ${INVERSE_MIN_DIFF.toFixed(2)} ? invCol : ( lumBg > 0.5 ? vec3( 0.0 ) : vec3( 1.0 ) );
      float lumCore = dot( coreCol, lumW );
      vec3 outCol = uOutline > 0.5 ? ( lumCore > 0.5 ? vec3( 0.0 ) : vec3( 1.0 ) ) : coreCol;
      gl_FragColor = vec4( outCol, 1.0 );
  `;
  return shader
    .replace(/gl_FragColor\s*=\s*vec4\(\s*diffuseColor\.rgb,\s*alpha\s*\);/, glsl)
    .replace(/gl_FragColor\s*=\s*vec4\(\s*outgoingLight,\s*diffuseColor\.a\s*\);/, glsl)
    .replace('#include <tonemapping_fragment>', '')
    .replace('#include <colorspace_fragment>', '')
    .replace('void main() {', 'uniform sampler2D uBg;\nuniform vec2 uBgSize;\nuniform float uOutline;\nvoid main() {');
}
