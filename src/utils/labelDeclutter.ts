export interface LabelCandidate {
  id: string;
  /** Screen position of the label anchor (px). */
  x: number;
  y: number;
  /** Estimated label size (px). */
  w: number;
  h: number;
  /** Distance from the camera; nearer labels win overlaps. */
  camDist: number;
  hovered: boolean;
}

/** Labels of very short (on screen) measurements are hidden unless hovered. */
export const MIN_LABEL_LINE_PX = 30;

export function shouldShowLabel(opts: { hovered: boolean; showLabels: boolean; lineLengthPx: number }): boolean {
  if (opts.hovered) return true;
  return opts.showLabels && opts.lineLengthPx >= MIN_LABEL_LINE_PX;
}

/** Keeps hovered labels first, then nearer ones; drops any label overlapping an already kept one. */
export function declutterLabels<T extends LabelCandidate>(cands: T[]): T[] {
  const sorted = [...cands].sort((p, q) =>
    p.hovered === q.hovered ? p.camDist - q.camDist : p.hovered ? -1 : 1
  );
  const kept: T[] = [];
  for (const c of sorted) {
    const clash = kept.some(
      (k) => Math.abs(k.x - c.x) < (k.w + c.w) / 2 && Math.abs(k.y - c.y) < (k.h + c.h) / 2
    );
    if (!clash) kept.push(c);
  }
  return kept;
}
