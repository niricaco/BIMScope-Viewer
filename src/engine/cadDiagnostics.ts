import type { CadFileDiag, CadLayerResult } from './cadWorker';
import type { BodyAnalysis } from './robustBounds';

// A structure report of a loaded drawing that can be pasted into a bug report. It contains counts, extents
// and cluster sizes only: no text content, no coordinates of real objects beyond the extents. Layer names
// are included only when the user opts in.

const MAX_SAMPLES = 200_000;
const GRID = 16;

const r3 = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : n);
const vec = (v: ArrayLike<number>) => Array.from(v as ArrayLike<number>, r3);

export interface CadDiagnostics {
  kubiro: string;
  file: { name: string; kb: number; ext: string };
  units: { insUnits: number; chosenMetresPerUnit: number; guessed: boolean };
  header: CadFileDiag['header'];
  counts: Omit<CadFileDiag, 'header'> & { layersWithGeometry: number; segments: number; vertices: number };
  rawBox: { min: number[]; max: number[]; sizeMetres: number };
  percentiles: Record<string, number[]>;
  densityGrid: { axes: string; cells: number[][] };
  mainBody: { min: number[]; max: number[]; sizeMetres: number; points: number } | null;
  densityGroups: number;
  strays: { points: number; centre: number[]; size: number[]; distanceFromBodyMetres: number; layerIndices: number[] }[];
  layers: { i: number; name?: string; segments: number; texts: number; boxSize: number[] }[];
}

export function buildCadDiagnostics(opts: {
  version: string;
  fileName: string;
  fileBytes: number;
  layers: CadLayerResult[];
  diag: CadFileDiag;
  insUnits: number;
  unit: number;
  body: BodyAnalysis | null;
  includeNames: boolean;
}): CadDiagnostics {
  const { layers, unit, body } = opts;
  let vertices = 0;
  let segments = 0;
  const gmin = [Infinity, Infinity, Infinity];
  const gmax = [-Infinity, -Infinity, -Infinity];
  const layerInfo = layers.map((l, i) => {
    const bmin = [Infinity, Infinity, Infinity];
    const bmax = [-Infinity, -Infinity, -Infinity];
    const p = l.positions;
    for (let k = 0; k + 2 < p.length; k += 3) {
      for (let a = 0; a < 3; a++) {
        const v = p[k + a];
        if (!Number.isFinite(v)) continue;
        if (v < bmin[a]) bmin[a] = v;
        if (v > bmax[a]) bmax[a] = v;
        if (v < gmin[a]) gmin[a] = v;
        if (v > gmax[a]) gmax[a] = v;
      }
    }
    vertices += p.length / 3;
    segments += p.length / 6;
    return {
      i,
      ...(opts.includeNames ? { name: l.name } : {}),
      segments: p.length / 6,
      texts: l.texts.length,
      boxSize: bmin[0] === Infinity ? [0, 0, 0] : [r3(bmax[0] - bmin[0]), r3(bmax[1] - bmin[1]), r3(bmax[2] - bmin[2])],
    };
  });

  // percentiles and a coarse XZ density grid from a sample of the vertices
  const step = Math.max(1, Math.floor(vertices / MAX_SAMPLES));
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  let n = 0;
  for (const l of layers) {
    const p = l.positions;
    for (let k = 0; k + 2 < p.length; k += 3) {
      if (n++ % step !== 0) continue;
      if (!Number.isFinite(p[k] + p[k + 1] + p[k + 2])) continue;
      xs.push(p[k]);
      ys.push(p[k + 1]);
      zs.push(p[k + 2]);
    }
  }
  const pct = (arr: number[]) => {
    const s = Float64Array.from(arr).sort();
    return [0, 0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 1].map((q) => (s.length ? r3(s[Math.min(s.length - 1, Math.round(q * (s.length - 1)))]) : 0));
  };
  const cells: number[][] = Array.from({ length: GRID }, () => new Array<number>(GRID).fill(0));
  const sx = (gmax[0] - gmin[0]) || 1;
  const sz = (gmax[2] - gmin[2]) || 1;
  xs.forEach((x, i) => {
    const gx = Math.min(GRID - 1, Math.floor(((x - gmin[0]) / sx) * GRID));
    const gz = Math.min(GRID - 1, Math.floor(((zs[i] - gmin[2]) / sz) * GRID));
    cells[gz][gx]++;
  });

  const size = (min: number[], max: number[]) => Math.max(max[0] - min[0], max[2] - min[2]) * unit;
  const b = body?.limits;
  const bodyCentre = b ? [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2] : null;
  const { header, ...diagRest } = opts.diag;
  return {
    kubiro: opts.version,
    file: { name: opts.includeNames ? opts.fileName : '(hidden)', kb: Math.round(opts.fileBytes / 1024), ext: opts.fileName.split('.').pop()?.toLowerCase() ?? '' },
    units: { insUnits: opts.insUnits, chosenMetresPerUnit: unit, guessed: !opts.insUnits },
    header,
    counts: { ...diagRest, layersWithGeometry: layers.length, segments, vertices },
    rawBox: { min: vec(gmin), max: vec(gmax), sizeMetres: r3(size(gmin, gmax)) },
    percentiles: { levels: [0, 0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 1], x: pct(xs), y: pct(ys), z: pct(zs) },
    densityGrid: { axes: 'rows = Z (low to high), columns = X (low to high), counts of sampled vertices', cells },
    mainBody: b && bodyCentre ? { min: vec(b.min), max: vec(b.max), sizeMetres: r3(size(b.min, b.max)), points: b.total - b.outliers } : null,
    densityGroups: body?.groups ?? 0,
    strays: (body?.strays ?? []).map((s) => {
      const c = [(s.min[0] + s.max[0]) / 2, (s.min[1] + s.max[1]) / 2, (s.min[2] + s.max[2]) / 2];
      return {
        points: s.count,
        centre: vec(c),
        size: [r3(s.max[0] - s.min[0]), r3(s.max[1] - s.min[1]), r3(s.max[2] - s.min[2])],
        distanceFromBodyMetres: bodyCentre ? r3(Math.hypot(c[0] - bodyCentre[0], c[2] - bodyCentre[2]) * unit) : 0,
        layerIndices: s.layers,
      };
    }),
    layers: layerInfo.sort((a, c) => c.segments - a.segments).slice(0, 25),
  };
}
