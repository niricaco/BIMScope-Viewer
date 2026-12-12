import type { CadEntityInfo, CadFileDiag, CadLayerResult, CadTextItem, CadWorkerResponse } from './cadWorker';

/** Result in the same shape the DWG worker delivers, so a PDF page goes through the common drawing pipeline. */
export type PdfDone = Extract<CadWorkerResponse, { type: 'done' }>;

/** insUnits value used for PDF pages: 1 unit = 1 PDF point (1/72 in) on paper. */
export const PDF_POINT_UNITS = 99;

interface PdfOps {
  save: number; restore: number; transform: number; constructPath: number;
  stroke: number; closeStroke: number; fill: number; eoFill: number; fillStroke: number; eoFillStroke: number;
  closeFillStroke: number; closeEOFillStroke: number;
  setStrokeRGBColor: number; setFillRGBColor: number;
  beginMarkedContent: number; beginMarkedContentProps: number; endMarkedContent: number;
  paintFormXObjectBegin: number; paintFormXObjectEnd: number;
  paintImageXObject: number; paintInlineImageXObject: number; paintImageMaskXObject: number;
}

type Mat = [number, number, number, number, number, number];
const mulM = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

const MAX_SEGMENTS = 3_000_000;
const MAX_ENTITIES = 600_000;
const hexRgb = (h: unknown): [number, number, number] | null => {
  if (typeof h !== 'string' || !/^#[0-9a-f]{6}$/i.test(h)) return null;
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
};
/** Black or very dark strokes vanish on the dark background: lift them like the DWG path does. */
const legible = (c: [number, number, number]): [number, number, number] => {
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return lum < 70 ? [225, 225, 225] : c;
};

interface Buf { pos: number[]; col: number[]; ent: number[]; texts: CadTextItem[] }

/**
 * Extracts the vector content of one PDF page (paths, text, optional-content layers) as drawing geometry.
 * `page` and `optionalContent` come from pdf.js; geometry is in PDF points, y up, like a CAD drawing.
 */
export async function extractPdfPage(
  page: {
    getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[] }>;
    getTextContent(): Promise<{ items: unknown[] }>;
  },
  OPS: PdfOps,
  optionalContent: { getGroup(id: string): { name?: string } | null; isVisible?(g: unknown): boolean } | null,
  isGroupVisible: (id: string) => boolean,
  /** The page's /Rotate (degrees, clockwise): the drawing is shown the way a PDF viewer shows it. */
  rotation = 0
): Promise<{ done: PdfDone; imageCount: number }> {
  const ol = await page.getOperatorList();
  const layers = new Map<string, Buf>();
  const entities: CadEntityInfo[] = [];
  let segs = 0;
  let truncated = false;
  let imageCount = 0;
  const bufOf = (name: string): Buf => {
    let b = layers.get(name);
    if (!b) {
      b = { pos: [], col: [], ent: [], texts: [] };
      layers.set(name, b);
    }
    return b;
  };

  const rad = (((Math.round(rotation / 90) * 90) % 360) * Math.PI) / 180;
  const rc = Math.round(Math.cos(rad));
  const rs = Math.round(Math.sin(rad));
  const pageRot: Mat = [rc, -rs, rs, rc, 0, 0]; // clockwise page rotation in y-up space
  let ctm: Mat = pageRot;
  const stack: Mat[] = [];
  let stroke: [number, number, number] = [0, 0, 0];
  let fillC: [number, number, number] = [0, 0, 0];
  const mc: ({ name: string; hidden: boolean } | null)[] = [];
  const currentLayer = () => {
    for (let i = mc.length - 1; i >= 0; i--) if (mc[i]) return mc[i]!;
    return { name: 'PDF', hidden: false };
  };

  const paint = new Set([OPS.stroke, OPS.closeStroke, OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const fills = new Set([OPS.fill, OPS.eoFill]);
  const closeOps = new Set([OPS.closeStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i];
    const args = ol.argsArray[i] as unknown[] | null;
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.transform && args) ctm = mulM(ctm, args as unknown as Mat);
    else if (fn === OPS.paintFormXObjectBegin && args) {
      stack.push(ctm);
      if (Array.isArray(args[0])) ctm = mulM(ctm, args[0] as Mat);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? ctm;
    else if (fn === OPS.setStrokeRGBColor && args) stroke = hexRgb(args[0]) ?? stroke;
    else if (fn === OPS.setFillRGBColor && args) fillC = hexRgb(args[0]) ?? fillC;
    else if (fn === OPS.beginMarkedContentProps && args) {
      const prop = args[1] as { type?: string; id?: string } | undefined;
      if (args[0] === 'OC' && prop && prop.type === 'OCG' && prop.id) {
        const g = optionalContent?.getGroup(prop.id);
        mc.push({ name: g?.name || `Layer ${prop.id}`, hidden: !isGroupVisible(prop.id) });
      } else mc.push(null);
    } else if (fn === OPS.beginMarkedContent) mc.push(null);
    else if (fn === OPS.endMarkedContent) mc.pop();
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) imageCount++;
    else if (fn === OPS.constructPath && args) {
      const paintOp = args[0] as number;
      const data = (args[1] as ArrayLike<number>[])[0];
      if (!data || !paint.has(paintOp)) continue;
      const layer = currentLayer();
      if (layer.hidden) continue;
      const isFill = fills.has(paintOp);
      const rgb = legible(isFill ? fillC : stroke);
      const buf = bufOf(layer.name);
      const ent = entities.length;
      if (ent >= MAX_ENTITIES) {
        truncated = true;
        continue;
      }
      let len = 0;
      let startX = 0;
      let startY = 0;
      let cx = 0;
      let cy = 0;
      let n = 0;
      const pt = (x: number, y: number): [number, number] => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]];
      const seg = (x0: number, y0: number, x1: number, y1: number) => {
        if (segs >= MAX_SEGMENTS) {
          truncated = true;
          return;
        }
        if (!Number.isFinite(x0 + y0 + x1 + y1)) return;
        buf.pos.push(x0, 0, -y0, x1, 0, -y1);
        buf.col.push(rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255);
        buf.ent.push(ent);
        len += Math.hypot(x1 - x0, y1 - y0);
        segs++;
        n++;
      };
      let k = 0;
      const d = data as unknown as ArrayLike<number>;
      const total = (d as { length?: number }).length ?? Object.keys(d).length;
      while (k < total) {
        const op = d[k++];
        if (op === 0) {
          const [x, y] = pt(d[k++], d[k++]);
          startX = cx = x;
          startY = cy = y;
        } else if (op === 1) {
          const [x, y] = pt(d[k++], d[k++]);
          seg(cx, cy, x, y);
          cx = x;
          cy = y;
        } else if (op === 2) {
          const [x1, y1] = pt(d[k++], d[k++]);
          const [x2, y2] = pt(d[k++], d[k++]);
          const [x3, y3] = pt(d[k++], d[k++]);
          let px = cx;
          let py = cy;
          for (let s = 1; s <= 8; s++) {
            const t = s / 8;
            const u = 1 - t;
            const x = u * u * u * cx + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3;
            const y = u * u * u * cy + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3;
            seg(px, py, x, y);
            px = x;
            py = y;
          }
          cx = x3;
          cy = y3;
        } else if (op === 3) {
          const [x1, y1] = pt(d[k++], d[k++]);
          const [x2, y2] = pt(d[k++], d[k++]);
          let px = cx;
          let py = cy;
          for (let s = 1; s <= 6; s++) {
            const t = s / 6;
            const u = 1 - t;
            const x = u * u * cx + 2 * u * t * x1 + t * t * x2;
            const y = u * u * cy + 2 * u * t * y1 + t * t * y2;
            seg(px, py, x, y);
            px = x;
            py = y;
          }
          cx = x2;
          cy = y2;
        } else if (op === 4) {
          if (Math.hypot(cx - startX, cy - startY) > 1e-9) seg(cx, cy, startX, startY);
          cx = startX;
          cy = startY;
        } else break;
      }
      if (closeOps.has(paintOp) && Math.hypot(cx - startX, cy - startY) > 1e-9) seg(cx, cy, startX, startY);
      if (n > 0) entities.push({ t: isFill ? 'FILL' : 'PATH', l: layer.name, c: `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()}`, len, n });
      else {
        // nothing was drawn: remove the empty entity slot again
        for (const b of layers.values()) while (b.ent.length && b.ent[b.ent.length - 1] === ent) { b.ent.pop(); }
      }
    }
  }

  // Text
  const tc = await page.getTextContent();
  let textCount = 0;
  for (const it of tc.items as { str?: string; transform?: number[]; height?: number }[]) {
    if (!it.str || !it.str.trim() || !it.transform) continue;
    const [a, b, c, dd, e, f] = mulM(pageRot, it.transform as Mat);
    if (!Number.isFinite(a + b + c + dd + e + f)) continue;
    const ent = entities.length;
    if (ent >= MAX_ENTITIES) break;
    entities.push({ t: 'TEXT', l: 'Text', txt: it.str, pos: [e, f, 0] });
    bufOf('Text').texts.push({
      s: it.str,
      o: [e, 0, -f],
      x: [a, 0, -b],
      y: [c, 0, -dd],
      ha: 0,
      rgb: [225, 225, 225],
      e: ent,
    });
    textCount++;
  }

  const out: CadLayerResult[] = [];
  for (const [name, b] of layers) {
    if (b.pos.length === 0 && b.texts.length === 0) continue;
    out.push({ name, positions: Float32Array.from(b.pos), colors: Float32Array.from(b.col), texts: b.texts, ent: Uint32Array.from(b.ent) });
  }
  const typeCounts: Record<string, number> = {};
  for (const e of entities) typeCounts[e.t] = (typeCounts[e.t] ?? 0) + 1;
  const diag: CadFileDiag = {
    typeCounts, segmentsByType: { PATH: segs }, insertCount: 0, blockCount: 0, blockEntityTotal: 0, paperSpaceEntities: 0,
    layerCount: out.length, hiddenLayerCount: 0, textItems: textCount, pointCount: 0, header: {},
  };
  return {
    done: { type: 'done', layers: out, entities, insUnits: PDF_POINT_UNITS, entityCount: entities.length, skipped: {}, truncated, diag },
    imageCount,
  };
}
