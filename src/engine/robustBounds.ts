// A drawing with a few stray far-away objects (or garbage coordinates) must not decide the framing:
// the camera would fit a 686 km box and the real drawing would be a speck. The "core" box is built from
// percentiles of all vertices; everything outside it (plus a generous margin) counts as an outlier.

export interface BoundsInput {
  /** Flat xyz triples (three.js coordinates, drawing units). */
  positions: Float32Array;
  /** Extra points (text anchors), flat xyz. */
  extra?: number[];
}

export interface CoreLimits {
  min: [number, number, number];
  max: [number, number, number];
  /** Number of vertices considered / found outside the limits. */
  total: number;
  outliers: number;
}

const MAX_SAMPLES = 200_000;

function percentile(sorted: Float64Array, q: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i];
}

/** Limits outside of which a vertex is treated as a stray object. */
export function coreLimits(inputs: BoundsInput[], lowQ = 0.005, highQ = 0.995): CoreLimits | null {
  let total = 0;
  for (const inp of inputs) total += inp.positions.length / 3 + (inp.extra?.length ?? 0) / 3;
  if (total === 0) return null;
  const step = Math.max(1, Math.floor(total / MAX_SAMPLES));
  const axes: number[][] = [[], [], []];
  let n = 0;
  const take = (x: number, y: number, z: number) => {
    if (n++ % step !== 0) return;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return;
    axes[0].push(x);
    axes[1].push(y);
    axes[2].push(z);
  };
  for (const inp of inputs) {
    const p = inp.positions;
    for (let i = 0; i + 2 < p.length; i += 3) take(p[i], p[i + 1], p[i + 2]);
    const e = inp.extra ?? [];
    for (let i = 0; i + 2 < e.length; i += 3) take(e[i], e[i + 1], e[i + 2]);
  }
  if (axes[0].length === 0) return null;
  const lo: number[] = [];
  const hi: number[] = [];
  for (const a of axes) {
    const s = Float64Array.from(a).sort();
    lo.push(percentile(s, lowQ));
    hi.push(percentile(s, highQ));
  }
  const range = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
  const floor = 0.05 * Math.max(range[0], range[1], range[2], 1e-9);
  const min: [number, number, number] = [0, 0, 0];
  const max: [number, number, number] = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    const margin = Math.max(0.5 * range[k], floor);
    min[k] = lo[k] - margin;
    max[k] = hi[k] + margin;
  }
  let outliers = 0;
  const check = (x: number, y: number, z: number) => {
    if (x < min[0] || x > max[0] || y < min[1] || y > max[1] || z < min[2] || z > max[2] || !Number.isFinite(x + y + z)) outliers++;
  };
  for (const inp of inputs) {
    const p = inp.positions;
    for (let i = 0; i + 2 < p.length; i += 3) check(p[i], p[i + 1], p[i + 2]);
    const e = inp.extra ?? [];
    for (let i = 0; i + 2 < e.length; i += 3) check(e[i], e[i + 1], e[i + 2]);
  }
  return { min, max, total, outliers };
}

/** Tight box of the points inside `limits`; null if none. */
export function inlierBox(
  positions: Float32Array,
  extra: number[] | undefined,
  limits: CoreLimits
): { min: [number, number, number]; max: [number, number, number] } | null {
  const bmin: [number, number, number] = [Infinity, Infinity, Infinity];
  const bmax: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  const add = (x: number, y: number, z: number) => {
    if (x < limits.min[0] || x > limits.max[0] || y < limits.min[1] || y > limits.max[1] || z < limits.min[2] || z > limits.max[2]) return;
    if (x < bmin[0]) bmin[0] = x;
    if (y < bmin[1]) bmin[1] = y;
    if (z < bmin[2]) bmin[2] = z;
    if (x > bmax[0]) bmax[0] = x;
    if (y > bmax[1]) bmax[1] = y;
    if (z > bmax[2]) bmax[2] = z;
  };
  for (let i = 0; i + 2 < positions.length; i += 3) add(positions[i], positions[i + 1], positions[i + 2]);
  const e = extra ?? [];
  for (let i = 0; i + 2 < e.length; i += 3) add(e[i], e[i + 1], e[i + 2]);
  return bmin[0] === Infinity ? null : { min: bmin, max: bmax };
}
