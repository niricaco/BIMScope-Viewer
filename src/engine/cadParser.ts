import * as THREE from 'three';
import { IfcElementRecord, IfcPropertyItem, LoadedIfcModel } from '../types/bim';
import { MODEL_TINT_PALETTE } from '../utils/ifcCategories';
import { Language } from '../i18n/LanguageContext';
import { en } from '../i18n/en';
import { hu } from '../i18n/hu';
import { buildTextMesh } from './cadText';
import { coreLimits, inlierBox } from './robustBounds';
import type { CadWorkerRequest, CadWorkerResponse } from './cadWorker';

// Drawing units ($INSUNITS) -> metres
const UNIT_TO_METRES: Record<number, number> = {
  1: 0.0254,
  2: 0.3048,
  3: 1609.344,
  4: 0.001,
  5: 0.01,
  6: 1,
  7: 1000,
  8: 2.54e-8,
  9: 2.54e-5,
  10: 0.9144,
  14: 0.1,
  15: 10,
  16: 100,
};

export interface CadProgress {
  percent: number;
  stage: string;
}

/**
 * Opens a .dwg / .dxf drawing in a Web Worker (LibreDWG WASM) and builds one line object per CAD layer.
 * Each layer becomes an "element" so that the Layers panel, visibility, zoom extents and section planes work.
 */
export async function parseCadFile(
  buffer: Uint8Array,
  fileName: string,
  modelIndex: number,
  sharedOffset: THREE.Vector3 | null,
  alignToSharedOrigin: boolean,
  lang: Language = 'en',
  onProgress?: (p: CadProgress) => void
): Promise<{ model: LoadedIfcModel; modelOffset: THREE.Vector3; notice?: string }> {
  const t = lang === 'hu' ? hu : en;
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const copy = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;

  const result = await new Promise<Extract<CadWorkerResponse, { type: 'done' }>>((resolve, reject) => {
    const worker = new Worker(new URL('./cadWorker.ts', import.meta.url), { type: 'module' });
    // A malformed drawing must never keep the loading screen up forever.
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new Error(t.error.cadTimeout));
    }, 120_000);
    const settle = () => clearTimeout(timer);
    worker.onmessageerror = () => {
      settle();
      worker.terminate();
      reject(new Error(t.error.cadFailed));
    };
    worker.onmessage = (ev: MessageEvent<CadWorkerResponse>) => {
      const msg = ev.data;
      if (msg.type === 'progress') {
        onProgress?.({ percent: msg.percent, stage: msg.stage });
      } else if (msg.type === 'done') {
        settle();
        worker.terminate();
        resolve(msg);
      } else {
        settle();
        worker.terminate();
        reject(new Error(msg.message));
      }
    };
    worker.onerror = (e) => {
      settle();
      worker.terminate();
      reject(new Error(e.message || 'CAD worker failed'));
    };
    const req: CadWorkerRequest = { buffer: copy, isDxf: ext === 'dxf' };
    worker.postMessage(req, [copy]);
  });

  if (result.layers.length === 0) {
    throw new Error(lang === 'hu' ? 'A rajz nem tartalmaz megjeleníthető vonalakat.' : 'The drawing contains no displayable lines.');
  }

  // Unit scale: $INSUNITS, or a size heuristic when the drawing is unitless
  // Framing is based on the main body of the drawing: a few stray far-away objects must not shrink it to a speck
  const textPoints = (l: (typeof result.layers)[number]) => l.texts.flatMap((t) => t.o as number[]);
  const limits = coreLimits(result.layers.map((l) => ({ positions: l.positions, extra: textPoints(l) })));
  const raw = new THREE.Box3();
  if (limits) {
    for (const l of result.layers) {
      const b = inlierBox(l.positions, textPoints(l), limits);
      if (b) raw.union(new THREE.Box3(new THREE.Vector3(...b.min), new THREE.Vector3(...b.max)));
    }
  }
  // Stray segments (an end point far outside the main body) are dropped so no giant line crosses the view
  if (limits && limits.outliers > 0) {
    const inside = (p: Float32Array, i: number) =>
      p[i] >= limits.min[0] && p[i] <= limits.max[0] && p[i + 1] >= limits.min[1] && p[i + 1] <= limits.max[1] && p[i + 2] >= limits.min[2] && p[i + 2] <= limits.max[2];
    for (const l of result.layers) {
      const keep: number[] = [];
      for (let i = 0; i + 5 < l.positions.length; i += 6) if (inside(l.positions, i) && inside(l.positions, i + 3)) keep.push(i);
      if (keep.length * 6 !== l.positions.length) {
        const np = new Float32Array(keep.length * 6);
        const nc = new Float32Array(keep.length * 6);
        keep.forEach((i, k) => {
          np.set(l.positions.subarray(i, i + 6), k * 6);
          nc.set(l.colors.subarray(i, i + 6), k * 6);
        });
        l.positions = np;
        l.colors = nc;
      }
      l.texts = l.texts.filter(
        (t) => t.o[0] >= limits.min[0] && t.o[0] <= limits.max[0] && t.o[1] >= limits.min[1] && t.o[1] <= limits.max[1] && t.o[2] >= limits.min[2] && t.o[2] <= limits.max[2]
      );
    }
    result.layers = result.layers.filter((l) => l.positions.length > 0 || l.texts.length > 0);
  }
  const outlierShare = limits && limits.total > 0 ? limits.outliers / limits.total : 0;
  if (raw.isEmpty()) throw new Error(lang === 'hu' ? 'A rajz nem tartalmaz megjeleníthető elemeket.' : 'The drawing contains no displayable objects.');
  const rawSize = raw.getSize(new THREE.Vector3());
  let unit = UNIT_TO_METRES[result.insUnits];
  if (!unit) unit = Math.max(rawSize.x, rawSize.y, rawSize.z) > 2000 ? 0.001 : 1;

  const scaledMin = raw.min.clone().multiplyScalar(unit);
  const scaledMax = raw.max.clone().multiplyScalar(unit);
  const center = scaledMin.clone().add(scaledMax).multiplyScalar(0.5);
  const ownOffset = new THREE.Vector3(-center.x, -scaledMin.y, -center.z);
  let appliedOffset = ownOffset;
  if (alignToSharedOrigin && sharedOffset) {
    const anchorAfterShared = ownOffset.clone().negate().add(sharedOffset);
    if (anchorAfterShared.length() <= 2500) appliedOffset = sharedOffset.clone();
  }

  const modelId = `cad_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const group = new THREE.Group();
  group.name = fileName;
  group.userData = { modelId, fileName };

  const storeyName = lang === 'hu' ? '2D rajz' : '2D Drawing';
  const elements = new Map<number, IfcElementRecord>();
  const modelBox = new THREE.Box3();
  let expressID = 1;
  let totalSegments = 0;
  const types: string[] = [];

  for (const l of result.layers) {
    // Internal layer key is prefixed with the file name so equal layer names in two drawings stay independent
    const layerKey = `cad:${fileName}|${l.name}`;
    let box = new THREE.Box3();
    if (l.positions.length > 0) {
      const geom = new THREE.BufferGeometry();
      geom.setAttribute('position', new THREE.BufferAttribute(l.positions, 3));
      geom.setAttribute('color', new THREE.BufferAttribute(l.colors, 3));
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      const mat = new THREE.LineBasicMaterial({ vertexColors: true });
      const lines = new THREE.LineSegments(geom, mat);
      lines.scale.setScalar(unit);
      lines.position.copy(appliedOffset);
      lines.userData = { cadLayer: layerKey };
      lines.raycast = () => {};
      group.add(lines);
      box.copy(geom.boundingBox!);
    }
    // Per-layer framing ignores stray vertices too (the geometry itself is still drawn)
    const layerCore = limits ? inlierBox(l.positions, textPoints(l), limits) : null;
    const inliersOnly = layerCore ? new THREE.Box3(new THREE.Vector3(...layerCore.min), new THREE.Vector3(...layerCore.max)) : null;
    const textMesh = buildTextMesh(l.texts);
    if (textMesh) {
      textMesh.scale.setScalar(unit);
      textMesh.position.copy(appliedOffset);
      textMesh.userData = { cadLayer: layerKey };
      group.add(textMesh);
      for (const tx of l.texts) box.expandByPoint(new THREE.Vector3(tx.o[0], tx.o[1], tx.o[2]));
    }
    if (box.isEmpty()) continue;
    const strayOnly = !inliersOnly;
    if (inliersOnly) box = inliersOnly;
    // box is in drawing units; move it to model space
    box.min.multiplyScalar(unit).add(appliedOffset);
    box.max.multiplyScalar(unit).add(appliedOffset);
    if (!strayOnly) modelBox.union(box);

    const segs = l.positions.length / 6;
    totalSegments += segs;
    const id = expressID++;
    const props: IfcPropertyItem[] = [
      { name: lang === 'hu' ? 'Fájlnév' : 'File Name', value: fileName },
      { name: lang === 'hu' ? 'Réteg' : 'Layer', value: l.name },
      { name: lang === 'hu' ? 'Vonalszakaszok' : 'Line segments', value: String(segs) },
    ];
    elements.set(id, {
      id: `${modelId}:${id}`,
      modelId,
      expressID: id,
      ifcType: layerKey,
      name: l.name,
      globalId: `cad_${id}`,
      storeyId: null,
      storeyName,
      meshes: [],
      renderInstances: [],
      worldBox: box,
      propertySets: [{ name: lang === 'hu' ? 'CAD réteg' : 'CAD layer', properties: props }],
    });
    types.push(layerKey);
  }

  const model: LoadedIfcModel = {
    id: modelId,
    fileName,
    fileSize: buffer.byteLength,
    schema: ext.toUpperCase(),
    visible: true,
    opacity: 1,
    tintColor: MODEL_TINT_PALETTE[modelIndex % MODEL_TINT_PALETTE.length],
    useTintColor: false,
    elementCount: elements.size,
    triangleCount: totalSegments,
    group,
    worldBox: modelBox,
    batches: [],
    elements,
    types,
    storeys: [{ name: storeyName, elevation: 0, count: elements.size }],
    rawBuffer: buffer.byteLength <= 64 * 1024 * 1024 ? buffer : undefined,
  };
  // Tell the user what is not shown (text, hatches, ... or a truncated huge drawing)
  const skippedList = Object.entries(result.skipped)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${k} ×${v}`)
    .join(', ');
  const parts: string[] = [];
  if (skippedList) parts.push(`${t.error.cadSkipped} ${skippedList}`);
  if (result.truncated) parts.push(t.error.cadTruncated);
  // An extent far from a plausible drawing size usually means a wrong unit or a stray far-away object
  if (outlierShare > 0) {
    const pct = Math.max(0.01, outlierShare * 100);
    parts.push(
      lang === 'hu'
        ? `A vonalak ${pct.toFixed(pct < 1 ? 2 : 0)}%-a a rajz fő részétől távol esik, ezeket a nézet illesztése ki van hagyva a nézetből.`
        : `${pct.toFixed(pct < 1 ? 2 : 0)}% of the geometry lies far from the main drawing and is left out of the view.`
    );
  }
  const sizeM = Math.max(rawSize.x, rawSize.z) * unit;
  if (sizeM > 5000 || sizeM < 0.05) {
    parts.push(
      lang === 'hu'
        ? `Szokatlan rajzméret: ${sizeM.toFixed(sizeM < 1 ? 3 : 0)} m (egység: ${result.insUnits || 'ismeretlen'}). Lehet, hogy egy távoli objektum vagy hibás mértékegység miatt kicsi a rajz.`
        : `Unusual drawing size: ${sizeM.toFixed(sizeM < 1 ? 3 : 0)} m (units: ${result.insUnits || 'unknown'}). A far-away object or a wrong unit may make the drawing look tiny.`
    );
  }
  return { model, modelOffset: appliedOffset, notice: parts.length ? `${fileName}: ${parts.join(' ')}` : undefined };
}
