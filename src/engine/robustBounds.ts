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

export interface StrayCluster {
  min: [number, number, number];
  max: [number, number, number];
  /** Number of stray vertices in the cluster. */
  count: number;
  /** Indices (into `inputs`) of the layers that contribute. */
  layers: number[];
}

/**
 * Groups the vertices outside the core limits into clusters of nearby points (cell size twice the core span,
 * neighbouring cells merged). Largest clusters first, at most `max` returned.
 */
export function clusterStrays(inputs: BoundsInput[], limits: CoreLimits, max = 12): StrayCluster[] {
  if (limits.outliers === 0) return [];
  const span = Math.max(limits.max[0] - limits.min[0], limits.max[1] - limits.min[1], limits.max[2] - limits.min[2], 1e-6);
  const cell = span * 2;
  type Cell = { key: string; ix: number; iy: number; iz: number; min: number[]; max: number[]; count: number; layers: Set<number> };
  const cells = new Map<string, Cell>();
  const outside = (x: number, y: number, z: number) =>
    x < limits.min[0] || x > limits.max[0] || y < limits.min[1] || y > limits.max[1] || z < limits.min[2] || z > limits.max[2];
  const add = (x: number, y: number, z: number, layer: number) => {
    if (!Number.isFinite(x + y + z) || !outside(x, y, z)) return;
    const ix = Math.floor(x / cell);
    const iy = Math.floor(y / cell);
    const iz = Math.floor(z / cell);
    const key = `${ix},${iy},${iz}`;
    let c = cells.get(key);
    if (!c) {
      c = { key, ix, iy, iz, min: [x, y, z], max: [x, y, z], count: 0, layers: new Set() };
      cells.set(key, c);
    }
    c.count++;
    c.layers.add(layer);
    if (x < c.min[0]) c.min[0] = x;
    if (y < c.min[1]) c.min[1] = y;
    if (z < c.min[2]) c.min[2] = z;
    if (x > c.max[0]) c.max[0] = x;
    if (y > c.max[1]) c.max[1] = y;
    if (z > c.max[2]) c.max[2] = z;
  };
  inputs.forEach((inp, li) => {
    const p = inp.positions;
    for (let i = 0; i + 2 < p.length; i += 3) add(p[i], p[i + 1], p[i + 2], li);
    const e = inp.extra ?? [];
    for (let i = 0; i + 2 < e.length; i += 3) add(e[i], e[i + 1], e[i + 2], li);
  });
  // union neighbouring cells
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(k, r);
    return r;
  };
  for (const k of cells.keys()) parent.set(k, k);
  for (const c of cells.values()) {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const nk = `${c.ix + dx},${c.iy + dy},${c.iz + dz}`;
          if (nk !== c.key && cells.has(nk)) parent.set(find(c.key), find(nk));
        }
  }
  const groups = new Map<string, StrayCluster>();
  for (const c of cells.values()) {
    const r = find(c.key);
    let g = groups.get(r);
    if (!g) {
      g = { min: [c.min[0], c.min[1], c.min[2]], max: [c.max[0], c.max[1], c.max[2]], count: 0, layers: [] };
      groups.set(r, g);
    }
    g.count += c.count;
    for (let k = 0; k < 3; k++) {
      g.min[k] = Math.min(g.min[k], c.min[k]);
      g.max[k] = Math.max(g.max[k], c.max[k]);
    }
    for (const l of c.layers) if (!g.layers.includes(l)) g.layers.push(l);
  }
  return Array.from(groups.values()).sort((a, b) => b.count - a.count).slice(0, max);
}
