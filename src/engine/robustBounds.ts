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

export interface BodyAnalysis {
  /** Limits of the main body (box around the densest group of points). */
  limits: CoreLimits;
  /** Groups of points separated from the main body, largest first. */
  strays: StrayCluster[];
  /** Number of density groups found (main body included). */
  groups: number;
}

/**
 * Density based "main body": points are binned into a coarse 3D grid over their whole extent, neighbouring
 * occupied cells form groups, and the group with the most points is the main body. Groups lying within
 * about one body size of it are merged in (a plan made of several buildings stays whole); everything else
 * is reported as a stray group. Works also when stray objects are many (a percentile cut would fail).
 */
function analyseOnce(inputs: BoundsInput[], maxStrays: number, reachFactor: number): (BodyAnalysis & { main: StrayCluster }) | null {
  const gmin = [Infinity, Infinity, Infinity];
  const gmax = [-Infinity, -Infinity, -Infinity];
  let total = 0;
  const each = (fn: (x: number, y: number, z: number, layer: number) => void) => {
    inputs.forEach((inp, li) => {
      const p = inp.positions;
      for (let i = 0; i + 2 < p.length; i += 3) fn(p[i], p[i + 1], p[i + 2], li);
      const e = inp.extra ?? [];
      for (let i = 0; i + 2 < e.length; i += 3) fn(e[i], e[i + 1], e[i + 2], li);
    });
  };
  each((x, y, z) => {
    if (!Number.isFinite(x + y + z)) return;
    total++;
    if (x < gmin[0]) gmin[0] = x;
    if (y < gmin[1]) gmin[1] = y;
    if (z < gmin[2]) gmin[2] = z;
    if (x > gmax[0]) gmax[0] = x;
    if (y > gmax[1]) gmax[1] = y;
    if (z > gmax[2]) gmax[2] = z;
  });
  if (total === 0) return null;
  const span = Math.max(gmax[0] - gmin[0], gmax[1] - gmin[1], gmax[2] - gmin[2], 1e-9);
  const cell = span / 128;

  type Cell = { ix: number; iy: number; iz: number; min: number[]; max: number[]; count: number; layers: Set<number> };
  const cells = new Map<string, Cell>();
  each((x, y, z, layer) => {
    if (!Number.isFinite(x + y + z)) return;
    const ix = Math.min(127, Math.floor((x - gmin[0]) / cell));
    const iy = Math.min(127, Math.floor((y - gmin[1]) / cell));
    const iz = Math.min(127, Math.floor((z - gmin[2]) / cell));
    const key = `${ix},${iy},${iz}`;
    let c = cells.get(key);
    if (!c) {
      c = { ix, iy, iz, min: [x, y, z], max: [x, y, z], count: 0, layers: new Set() };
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
  });

  // connected groups of occupied cells
  const keyOf = (c: Cell) => `${c.ix},${c.iy},${c.iz}`;
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    let r = k;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(k, r);
    return r;
  };
  for (const c of cells.values()) parent.set(keyOf(c), keyOf(c));
  for (const c of cells.values()) {
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const nk = `${c.ix + dx},${c.iy + dy},${c.iz + dz}`;
          if (cells.has(nk)) parent.set(find(keyOf(c)), find(nk));
        }
  }
  type Group = StrayCluster;
  const groupMap = new Map<string, Group>();
  for (const c of cells.values()) {
    const r = find(keyOf(c));
    let g = groupMap.get(r);
    if (!g) {
      g = { min: [c.min[0], c.min[1], c.min[2]], max: [c.max[0], c.max[1], c.max[2]], count: 0, layers: [] };
      groupMap.set(r, g);
    }
    g.count += c.count;
    for (let k = 0; k < 3; k++) {
      g.min[k] = Math.min(g.min[k], c.min[k]);
      g.max[k] = Math.max(g.max[k], c.max[k]);
    }
    for (const l of c.layers) if (!g.layers.includes(l)) g.layers.push(l);
  }
  const groups = Array.from(groupMap.values()).sort((a, b) => b.count - a.count);
  const main = groups[0];
  const rest = groups.slice(1);
  const gap = (a: Group, b: Group) => {
    let s = 0;
    for (let k = 0; k < 3; k++) {
      const d = Math.max(0, a.min[k] - b.max[k], b.min[k] - a.max[k]);
      s += d * d;
    }
    return Math.sqrt(s);
  };
  const diag = (g: Group) => Math.hypot(g.max[0] - g.min[0], g.max[1] - g.min[1], g.max[2] - g.min[2]);
  // merge groups close to the main body (within about its own size), repeat until stable
  let changed = true;
  const strays: Group[] = [];
  let pending = rest;
  while (changed) {
    changed = false;
    const reach = Math.max(diag(main) * reachFactor, cell * 4);
    const next: Group[] = [];
    for (const g of pending) {
      if (gap(main, g) <= reach) {
        main.count += g.count;
        for (let k = 0; k < 3; k++) {
          main.min[k] = Math.min(main.min[k], g.min[k]);
          main.max[k] = Math.max(main.max[k], g.max[k]);
        }
        for (const l of g.layers) if (!main.layers.includes(l)) main.layers.push(l);
        changed = true;
      } else next.push(g);
    }
    pending = next;
  }
  // far groups that are close to each other form one stray group
  pending.sort((a, b) => b.count - a.count);
  for (const g of pending) {
    const near = strays.find((s) => gap(s, g) <= Math.max(diag(s), diag(g), cell * 4));
    if (near) {
      near.count += g.count;
      for (let k = 0; k < 3; k++) {
        near.min[k] = Math.min(near.min[k], g.min[k]);
        near.max[k] = Math.max(near.max[k], g.max[k]);
      }
      for (const l of g.layers) if (!near.layers.includes(l)) near.layers.push(l);
    } else strays.push({ ...g, min: [...g.min] as [number, number, number], max: [...g.max] as [number, number, number], layers: [...g.layers] });
  }
  strays.sort((a, b) => b.count - a.count);
  const outliers = strays.reduce((n, s) => n + s.count, 0);
  const pad = 0.001 * Math.max(diag(main), 1e-9);
  return {
    limits: {
      min: [main.min[0] - pad, main.min[1] - pad, main.min[2] - pad],
      max: [main.max[0] + pad, main.max[1] + pad, main.max[2] + pad],
      total,
      outliers,
    },
    strays: strays.slice(0, maxStrays),
    groups: groups.length,
    main,
  };
}

/** Points of `inputs` inside the box (padded), as new inputs. */
function pointsInside(inputs: BoundsInput[], min: number[], max: number[]): BoundsInput[] {
  const pad = 1e-6 * Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2], 1);
  const ok = (x: number, y: number, z: number) =>
    x >= min[0] - pad && x <= max[0] + pad && y >= min[1] - pad && y <= max[1] + pad && z >= min[2] - pad && z <= max[2] + pad;
  return inputs.map((inp) => {
    const out: number[] = [];
    const p = inp.positions;
    for (let i = 0; i + 2 < p.length; i += 3) if (ok(p[i], p[i + 1], p[i + 2])) out.push(p[i], p[i + 1], p[i + 2]);
    const ex: number[] = [];
    const e = inp.extra ?? [];
    for (let i = 0; i + 2 < e.length; i += 3) if (ok(e[i], e[i + 1], e[i + 2])) ex.push(e[i], e[i + 1], e[i + 2]);
    return { positions: Float32Array.from(out), extra: ex };
  });
}

/**
 * Main body of a drawing: far-away groups are found on the whole extent, then the densest group is refined
 * on its own (finer grid, tighter merge distance) so the framing hugs the drawing and not the empty space
 * between its neighbours.
 */
export function analyseBody(inputs: BoundsInput[], maxStrays = 12): BodyAnalysis | null {
  const first = analyseOnce(inputs, maxStrays, 1);
  if (!first) return null;
  if (first.limits.total < 500 && first.strays.length > 0) {
    // too few points for a meaningful density analysis (tiny drawing): one body, no distant groups
    const min = [...first.main.min];
    const max = [...first.main.max];
    for (const st of first.strays) for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], st.min[k]);
      max[k] = Math.max(max[k], st.max[k]);
    }
    const d = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
    const pad = 0.001 * Math.max(d, 1e-9);
    return {
      limits: { min: [min[0] - pad, min[1] - pad, min[2] - pad], max: [max[0] + pad, max[1] + pad, max[2] + pad], total: first.limits.total, outliers: 0 },
      strays: [],
      groups: 1,
    };
  }
  let core = first.main;
  for (let i = 0; i < 3; i++) {
    const sub = analyseOnce(pointsInside(inputs, core.min, core.max), 1, 0.5);
    if (!sub || sub.groups <= 1) break;
    const shrink = Math.max(
      ...[0, 1, 2].map((k) => (core.max[k] - core.min[k] > 0 ? 1 - (sub.main.max[k] - sub.main.min[k]) / (core.max[k] - core.min[k]) : 0))
    );
    if (shrink < 0.05) break;
    // only refine when the finer main group still holds nearly all of the points (never drop real content)
    if (sub.main.count < core.count * 0.9) break;
    core = sub.main;
  }
  const diag = Math.hypot(core.max[0] - core.min[0], core.max[1] - core.min[1], core.max[2] - core.min[2]);
  const pad = 0.001 * Math.max(diag, 1e-9);
  return {
    limits: {
      min: [core.min[0] - pad, core.min[1] - pad, core.min[2] - pad],
      max: [core.max[0] + pad, core.max[1] + pad, core.max[2] + pad],
      total: first.limits.total,
      outliers: first.limits.outliers,
    },
    strays: first.strays,
    groups: first.groups,
  };
}
