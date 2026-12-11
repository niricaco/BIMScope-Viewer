/** Neutral white/grey (chroma ≤ 0.1) counts as "no colour" so category colours can replace it. */
export function hasChroma(r: number, g: number, b: number): boolean {
  return Math.max(r, g, b) - Math.min(r, g, b) > 0.1;
}

export interface ColorDecisionInput {
  colorByCategory: boolean;
  overrideAll: boolean;
  /** The file itself provides a (non-neutral) colour for this instance. */
  hasOwnColor: boolean;
  /** Colour the user picked for this category in the Layers panel, if any. */
  manualHex?: string;
  categoryHex: string;
  baseColorHex: number;
}

/**
 * Colour of one instance when it is not selected/clashing/tinted:
 * 1. a manual category colour always wins,
 * 2. otherwise, with colour-by-category on, the category colour is used for uncoloured instances
 *    (or for every instance when "Override all" is on),
 * 3. otherwise the file colour.
 */
export function resolveInstanceColor(i: ColorDecisionInput): string | number {
  if (i.colorByCategory && (i.overrideAll || !i.hasOwnColor || i.manualHex !== undefined)) {
    return i.manualHex ?? i.categoryHex;
  }
  return i.baseColorHex;
}
