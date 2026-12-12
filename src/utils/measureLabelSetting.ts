// Size of the measurement labels (px). Remembered locally; a stored value that was not used for
// 30 days is dropped so no stale settings pile up.
export const MEASURE_LABEL_KEY = 'kubiro_measure_label_v1';
export const MEASURE_LABEL_TTL_MS = 30 * 24 * 3600 * 1000;
export const MEASURE_LABEL_DEFAULT = 14;
export const MEASURE_LABEL_SIZES = [12, 14, 17, 21] as const;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Reads the size and refreshes its "last used" time; expired values are removed. */
export function readMeasureLabelSize(now = Date.now(), storage: Store | undefined = globalThis.localStorage): number {
  try {
    const raw = storage?.getItem(MEASURE_LABEL_KEY);
    if (!raw) return MEASURE_LABEL_DEFAULT;
    const v = JSON.parse(raw) as { size?: number; usedAt?: number };
    if (typeof v.size !== 'number' || typeof v.usedAt !== 'number' || now - v.usedAt > MEASURE_LABEL_TTL_MS) {
      storage?.removeItem(MEASURE_LABEL_KEY);
      return MEASURE_LABEL_DEFAULT;
    }
    storage?.setItem(MEASURE_LABEL_KEY, JSON.stringify({ size: v.size, usedAt: now }));
    return Math.min(40, Math.max(8, v.size));
  } catch {
    return MEASURE_LABEL_DEFAULT;
  }
}

export function writeMeasureLabelSize(size: number, now = Date.now(), storage: Store | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(MEASURE_LABEL_KEY, JSON.stringify({ size, usedAt: now }));
  } catch {
    // not remembered
  }
}
