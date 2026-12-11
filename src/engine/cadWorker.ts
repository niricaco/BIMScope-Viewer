/// <reference lib="webworker" />
// Web Worker: reads .dwg / .dxf with LibreDWG (WASM, GPL-3.0-or-later) and converts the drawing
// into coloured line segments grouped by CAD layer. Runs off the main thread so large drawings
// never freeze the UI. All data stays in the browser.
import { Dwg_File_Type, LibreDwg } from '@mlightcad/libredwg-web';
import type { DwgDatabase, DwgEntity } from '@mlightcad/libredwg-web';

export interface CadWorkerRequest {
  buffer: ArrayBuffer;
  isDxf: boolean;
}

export interface CadLayerResult {
  name: string;
  /** Vertex pairs, Y-up three.js coordinates in drawing units: (x, z, -y) of the CAD point. */
  positions: Float32Array;
  /** RGB 0..1 per vertex. */
  colors: Float32Array;
}

export type CadWorkerResponse =
  | { type: 'progress'; stage: string; percent: number }
  | {
      type: 'done';
      layers: CadLayerResult[];
      insUnits: number;
      entityCount: number;
      skipped: Record<string, number>;
      /** True when the drawing exceeded the segment limit and the rest was dropped. */
      truncated: boolean;
    }
  | { type: 'error'; message: string };

type Vec3 = { x: number; y: number; z: number };
type Mat = number[]; // 4x4 column-major

const ident = (): Mat => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a: Mat, b: Mat): Mat {
  const o = new Array<number>(16).fill(0);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
}
const translate = (x: number, y: number, z: number): Mat => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const scaleM = (x: number, y: number, z: number): Mat => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
const rotZ = (a: number): Mat => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};
function apply(m: Mat, x: number, y: number, z: number): Vec3 {
  return {
    x: m[0] * x + m[4] * y + m[8] * z + m[12],
    y: m[1] * x + m[5] * y + m[9] * z + m[13],
    z: m[2] * x + m[6] * y + m[10] * z + m[14],
  };
}

/** Object coordinate system (arbitrary axis algorithm) for entities with an extrusion direction. */
function ocsMatrix(n?: Vec3): Mat {
  if (!n || (Math.abs(n.x) < 1e-9 && Math.abs(n.y) < 1e-9 && Math.abs(n.z - 1) < 1e-9)) return ident();
  const len = Math.hypot(n.x, n.y, n.z) || 1;
  const nx = n.x / len;
  const ny = n.y / len;
  const nz = n.z / len;
  let ax: Vec3;
  if (Math.abs(nx) < 1 / 64 && Math.abs(ny) < 1 / 64) {
    // Wy x N
    ax = { x: nz, y: 0, z: -nx };
  } else {
    // Wz x N
    ax = { x: -ny, y: nx, z: 0 };
  }
  const al = Math.hypot(ax.x, ax.y, ax.z) || 1;
  ax = { x: ax.x / al, y: ax.y / al, z: ax.z / al };
  const ay = { x: ny * ax.z - nz * ax.y, y: nz * ax.x - nx * ax.z, z: nx * ax.y - ny * ax.x };
  return [ax.x, ax.y, ax.z, 0, ay.x, ay.y, ay.z, 0, nx, ny, nz, 0, 0, 0, 0, 1];
}

// AutoCAD Color Index -> RGB (0..255). 1-9 explicit, 10-249 generated, 250-255 greys.
function aciToRgb(i: number): [number, number, number] {
  const base: Record<number, [number, number, number]> = {
    1: [255, 0, 0],
    2: [255, 255, 0],
    3: [0, 255, 0],
    4: [0, 255, 255],
    5: [0, 0, 255],
    6: [255, 0, 255],
    7: [229, 231, 235], // white/black: light grey so it reads on dark backgrounds
    8: [128, 128, 128],
    9: [192, 192, 192],
  };
  if (base[i]) return base[i];
  if (i >= 250 && i <= 255) {
    const g = [0x33, 0x5b, 0x84, 0xad, 0xd6, 0xff][i - 250];
    return [g, g, g];
  }
  if (i >= 10 && i <= 249) {
    const hue = (Math.floor((i - 10) / 10) * 15) / 360;
    const pos = (i - 10) % 10;
    const sat = pos % 2 === 0 ? 1 : 0.5;
    const val = [1, 1, 0.65, 0.65, 0.5, 0.5, 0.3, 0.3, 0.15, 0.15][pos];
    const f = (n: number) => {
      const k = (n + hue * 6) % 6;
      return val - val * sat * Math.max(0, Math.min(k, 4 - k, 1));
    };
    return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
  }
  return [229, 231, 235];
}

/** Growable Float32Array (doubles when full): 4 bytes per value instead of 8 for number[]. */
class FBuf {
  arr = new Float32Array(4096);
  n = 0;
  push6(a: number, b: number, c: number, d: number, e: number, f: number) {
    if (this.n + 6 > this.arr.length) {
      const bigger = new Float32Array(this.arr.length * 2);
      bigger.set(this.arr);
      this.arr = bigger;
    }
    const x = this.arr;
    const i = this.n;
    x[i] = a;
    x[i + 1] = b;
    x[i + 2] = c;
    x[i + 3] = d;
    x[i + 4] = e;
    x[i + 5] = f;
    this.n += 6;
  }
  finish(): Float32Array {
    return this.arr.slice(0, this.n);
  }
}

interface LayerBuf {
  pos: FBuf;
  col: FBuf;
}

interface Ctx {
  depth: number;
  insertLayer?: string;
  parentColor?: [number, number, number];
}

// 4M segments = ~96 MB of Float32 data (positions + colours) inside the worker
const MAX_SEGMENTS = 4_000_000;
const ARC_STEP = Math.PI / 36; // 5 degrees

function post(msg: CadWorkerResponse, transfer?: Transferable[]) {
  (self as unknown as Worker).postMessage(msg, transfer ?? []);
}

async function convert(req: CadWorkerRequest) {
  post({ type: 'progress', stage: 'init', percent: 5 });
  // The WASM binary is bundled by Vite as a hashed asset next to the worker script.
  const libredwg = await LibreDwg.create();
  post({ type: 'progress', stage: 'read', percent: 20 });
  const ptr = libredwg.dwg_read_data(req.buffer, req.isDxf ? Dwg_File_Type.DXF : Dwg_File_Type.DWG);
  if (ptr === undefined || ptr === null) throw new Error('Unreadable drawing');
  post({ type: 'progress', stage: 'convert', percent: 45 });
  const db: DwgDatabase = libredwg.convert(ptr);
  try {
    libredwg.dwg_free(ptr);
  } catch {
    // ignore
  }
  post({ type: 'progress', stage: 'geometry', percent: 65 });

  const layerInfo = new Map<string, { rgb: [number, number, number]; hidden: boolean }>();
  for (const l of db.tables?.LAYER?.entries ?? []) {
    const rgb: [number, number, number] =
      l.colorIndex >= 1 && l.colorIndex <= 255
        ? aciToRgb(l.colorIndex)
        : l.color && l.color !== 16777215
          ? [(l.color >> 16) & 255, (l.color >> 8) & 255, l.color & 255]
          : aciToRgb(7);
    layerInfo.set(l.name, { rgb, hidden: !!(l.off || l.frozen) });
  }
  const blocks = new Map<string, DwgEntity[]>();
  for (const b of db.tables?.BLOCK_RECORD?.entries ?? []) {
    if (!b.name || b.name.startsWith('*Model_Space') || b.name.startsWith('*Paper_Space')) continue;
    blocks.set(b.name, b.entities ?? []);
  }

  const layers = new Map<string, LayerBuf>();
  const skipped: Record<string, number> = {};
  let segmentCount = 0;
  let truncated = false;
  let entityCount = 0;

  const seg = (layer: string, rgb: [number, number, number], m: Mat, a: Vec3, b: Vec3) => {
    if (segmentCount >= MAX_SEGMENTS) {
      truncated = true;
      return;
    }
    let buf = layers.get(layer);
    if (!buf) {
      buf = { pos: new FBuf(), col: new FBuf() };
      layers.set(layer, buf);
    }
    const p = apply(m, a.x, a.y, a.z);
    const q = apply(m, b.x, b.y, b.z);
    // CAD Z-up -> three.js Y-up
    buf.pos.push6(p.x, p.z, -p.y, q.x, q.z, -q.y);
    const r = rgb[0] / 255;
    const g = rgb[1] / 255;
    const bl = rgb[2] / 255;
    buf.col.push6(r, g, bl, r, g, bl);
    segmentCount++;
  };

  const polyline = (layer: string, rgb: [number, number, number], m: Mat, pts: Vec3[], closed: boolean) => {
    for (let i = 0; i + 1 < pts.length; i++) seg(layer, rgb, m, pts[i], pts[i + 1]);
    if (closed && pts.length > 2) seg(layer, rgb, m, pts[pts.length - 1], pts[0]);
  };

  const arcPoints = (cx: number, cy: number, z: number, rx: number, ry: number, rot: number, a0: number, a1: number): Vec3[] => {
    let sweep = a1 - a0;
    while (sweep <= 0) sweep += Math.PI * 2;
    const n = Math.max(4, Math.ceil(sweep / ARC_STEP));
    const pts: Vec3[] = [];
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let i = 0; i <= n; i++) {
      const a = a0 + (sweep * i) / n;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      pts.push({ x: cx + lx * cr - ly * sr, y: cy + lx * sr + ly * cr, z });
    }
    return pts;
  };

  // Polyline segment with bulge -> arc points (excluding the start point)
  const bulgePoints = (p0: Vec3, p1: Vec3, bulge: number): Vec3[] => {
    if (!bulge || Math.abs(bulge) < 1e-9) return [p1];
    const theta = 4 * Math.atan(bulge);
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const chord = Math.hypot(dx, dy);
    if (chord < 1e-12) return [p1];
    const r = chord / (2 * Math.sin(Math.abs(theta) / 2));
    const mx = (p0.x + p1.x) / 2;
    const my = (p0.y + p1.y) / 2;
    const h = Math.sqrt(Math.max(0, r * r - (chord / 2) ** 2));
    const sign = bulge > 0 ? 1 : -1;
    const side = Math.abs(theta) > Math.PI ? -sign : sign;
    const cx = mx - (side * h * dy) / chord;
    const cy = my + (side * h * dx) / chord;
    const a0 = Math.atan2(p0.y - cy, p0.x - cx);
    const n = Math.max(2, Math.ceil(Math.abs(theta) / ARC_STEP));
    const out: Vec3[] = [];
    for (let i = 1; i <= n; i++) {
      const a = a0 + (theta * i) / n;
      out.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r, z: p0.z + ((p1.z - p0.z) * i) / n });
    }
    return out;
  };

  const process = (e: DwgEntity, parent: Mat, ctx: Ctx) => {
    const raw = e as unknown as Record<string, unknown> & DwgEntity;
    if (raw.isVisible === false) return;
    const layerName = raw.layer === '0' && ctx.insertLayer ? ctx.insertLayer : raw.layer || '0';
    const info = layerInfo.get(layerName);
    if (info?.hidden) return;
    let rgb = info?.rgb ?? aciToRgb(7);
    const ci = raw.colorIndex;
    if (typeof raw.color === 'number') {
      rgb = [(raw.color >> 16) & 255, (raw.color >> 8) & 255, raw.color & 255];
    } else if (ci === 0 && ctx.parentColor) {
      rgb = ctx.parentColor;
    } else if (typeof ci === 'number' && ci >= 1 && ci <= 255) {
      rgb = aciToRgb(ci);
    }
    const type = raw.type;
    const n3 = (v: unknown): Vec3 | undefined => (v && typeof v === 'object' ? (v as Vec3) : undefined);

    switch (type) {
      case 'LINE': {
        const s = n3(raw.startPoint);
        const t = n3(raw.endPoint);
        if (s && t) seg(layerName, rgb, parent, s, t);
        break;
      }
      case 'LWPOLYLINE': {
        const verts = (raw.vertices as { x: number; y: number; bulge?: number }[]) ?? [];
        const m = mul(parent, ocsMatrix(n3(raw.extrusionDirection)));
        const elev = (raw.elevation as number) || 0;
        // LibreDWG stores the LWPOLYLINE closed bit as 512 (also for imported DXF)
        const closed = ((raw.flag as number) & 512) !== 0;
        const pts: Vec3[] = [];
        for (let i = 0; i < verts.length; i++) {
          const v = verts[i];
          const cur = { x: v.x, y: v.y, z: elev };
          if (i === 0) pts.push(cur);
          const nextIdx = i + 1 < verts.length ? i + 1 : closed ? 0 : -1;
          if (nextIdx >= 0 && v.bulge) {
            const nv = verts[nextIdx];
            const arc = bulgePoints(cur, { x: nv.x, y: nv.y, z: elev }, v.bulge);
            if (nextIdx === 0) arc.pop(); // closing vertex equals first point
            pts.push(...arc);
          } else if (i > 0) {
            pts.push(cur);
          }
        }
        polyline(layerName, rgb, m, pts, closed);
        break;
      }
      case 'POLYLINE2D':
      case 'POLYLINE3D': {
        const verts = (raw.vertices as (Vec3 & { bulge?: number })[]) ?? [];
        const m = type === 'POLYLINE2D' ? mul(parent, ocsMatrix(n3(raw.extrusionDirection))) : parent;
        const closed = ((raw.flag as number) & 1) === 1;
        const pts: Vec3[] = [];
        for (let i = 0; i < verts.length; i++) {
          const v = verts[i];
          const cur = { x: v.x, y: v.y, z: v.z || 0 };
          if (i === 0) {
            pts.push(cur);
            continue;
          }
          const prev = verts[i - 1];
          if (prev.bulge) pts.push(...bulgePoints({ x: prev.x, y: prev.y, z: prev.z || 0 }, cur, prev.bulge));
          else pts.push(cur);
        }
        polyline(layerName, rgb, m, pts, closed);
        break;
      }
      case 'ARC':
      case 'CIRCLE': {
        const c = n3(raw.center);
        const r = raw.radius as number;
        if (!c || !(r > 0)) break;
        const m = mul(parent, ocsMatrix(n3(raw.extrusionDirection)));
        const pts =
          type === 'CIRCLE'
            ? arcPoints(c.x, c.y, c.z, r, r, 0, 0, Math.PI * 2)
            : arcPoints(c.x, c.y, c.z, r, r, 0, raw.startAngle as number, raw.endAngle as number);
        polyline(layerName, rgb, m, pts, false);
        break;
      }
      case 'ELLIPSE': {
        const c = n3(raw.center);
        const ma = n3(raw.majorAxisEndPoint);
        if (!c || !ma) break;
        const rx = Math.hypot(ma.x, ma.y);
        const ry = rx * ((raw.axisRatio as number) || 1);
        const rot = Math.atan2(ma.y, ma.x);
        let a0 = (raw.startAngle as number) || 0;
        let a1 = (raw.endAngle as number) || Math.PI * 2;
        if (Math.abs(a1 - a0) < 1e-9) {
          a0 = 0;
          a1 = Math.PI * 2;
        }
        polyline(layerName, rgb, parent, arcPoints(c.x, c.y, c.z, rx, ry, rot, a0, a1), false);
        break;
      }
      case 'SPLINE': {
        const fit = (raw.fitPoints as Vec3[]) ?? [];
        const ctrl = (raw.controlPoints as Vec3[]) ?? [];
        const pts = fit.length >= 2 ? fit : ctrl; // control polygon is a fair preview of the curve
        polyline(layerName, rgb, parent, pts, ((raw.flag as number) & 1) === 1);
        break;
      }
      case '3DFACE': {
        const pts = [raw.corner1, raw.corner2, raw.corner3, raw.corner4].filter(Boolean).map((p) => p as Vec3);
        polyline(layerName, rgb, parent, pts, true);
        break;
      }
      case 'SOLID':
      case 'TRACE': {
        const pts = [raw.corner1, raw.corner2, raw.corner4, raw.corner3]
          .filter(Boolean)
          .map((p) => p as Vec3);
        polyline(layerName, rgb, mul(parent, ocsMatrix(n3(raw.extrusionDirection))), pts, true);
        break;
      }
      case 'INSERT': {
        if (ctx.depth >= 6) break;
        const block = blocks.get(raw.name as string);
        if (!block) break;
        const ip = n3(raw.insertionPoint) ?? { x: 0, y: 0, z: 0 };
        const xs = (raw.xScale as number) || 1;
        const ys = (raw.yScale as number) || 1;
        const zs = (raw.zScale as number) || 1;
        const rot = (raw.rotation as number) || 0;
        const cols = Math.max(1, (raw.columnCount as number) || 1);
        const rows = Math.max(1, (raw.rowCount as number) || 1);
        const cs = (raw.columnSpacing as number) || 0;
        const rs = (raw.rowSpacing as number) || 0;
        const base = mul(parent, ocsMatrix(n3(raw.extrusionDirection)));
        const childCtx: Ctx = {
          depth: ctx.depth + 1,
          insertLayer: layerName === '0' ? ctx.insertLayer : layerName,
          parentColor: rgb,
        };
        for (let r = 0; r < rows && r * cols < 5000; r++) {
          for (let c = 0; c < cols; c++) {
            const m = mul(
              mul(mul(base, translate(ip.x + c * cs, ip.y + r * rs, ip.z)), rotZ(rot)),
              scaleM(xs, ys, zs)
            );
            for (const child of block) process(child, m, childCtx);
          }
        }
        break;
      }
      default:
        skipped[type] = (skipped[type] ?? 0) + 1;
    }
  };

  const modelEntities = db.entities ?? [];
  for (const e of modelEntities) {
    entityCount++;
    process(e, ident(), { depth: 0 });
  }

  post({ type: 'progress', stage: 'pack', percent: 90 });
  const out: CadLayerResult[] = [];
  const transfer: Transferable[] = [];
  for (const [name, buf] of layers) {
    if (buf.pos.n === 0) continue;
    const positions = buf.pos.finish();
    const colors = buf.col.finish();
    out.push({ name, positions, colors });
    transfer.push(positions.buffer, colors.buffer);
  }
  const header = db.header as unknown as { INSUNITS?: number } | undefined;
  post(
    { type: 'done', layers: out, insUnits: header?.INSUNITS ?? 0, entityCount, skipped, truncated },
    transfer
  );
}

self.onmessage = (ev: MessageEvent<CadWorkerRequest>) => {
  convert(ev.data).catch((err) => {
    post({ type: 'error', message: err instanceof Error ? err.message : String(err) });
  });
};
