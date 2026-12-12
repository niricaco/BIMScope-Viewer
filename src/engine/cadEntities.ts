import * as THREE from 'three';
import type { CadEntityInfo, CadLayerResult } from './cadWorker';
import type { IfcElementRecord, IfcPropertyItem, IfcPropertySetInfo } from '../types/bim';

/** Highlight geometry of a picked drawing entity (line segments in drawing units, three.js axes). */
export interface CadHighlight {
  positions: Float32Array;
  unit: number;
  offset: THREE.Vector3;
}

export interface CadEntityPickerInput {
  layers: CadLayerResult[];
  entities: CadEntityInfo[];
  modelId: string;
  fileName: string;
  /** Drawing units to metres. */
  unit: number;
  offset: THREE.Vector3;
  storeyName: string;
  lang: 'hu' | 'en';
}

const fmt = (v: number, digits = 3) => (Math.abs(v) >= 1000 ? v.toFixed(1) : v.toFixed(digits)).replace(/\.?0+$/, (m) => (m.includes('.') ? '' : m));

/**
 * Builds the shared element record (same shape as an IFC element) for one picked drawing entity.
 * Records are created on demand: a drawing can hold hundreds of thousands of entities.
 */
export function createCadEntityPicker(input: CadEntityPickerInput): (ent: number) => IfcElementRecord | null {
  const { layers, entities, modelId, fileName, unit, offset, storeyName, lang } = input;
  const hu = lang === 'hu';
  const cache = new Map<number, IfcElementRecord>();
  const L = {
    file: hu ? 'Fájlnév' : 'File Name',
    type: hu ? 'Típus' : 'Type',
    layer: hu ? 'Réteg' : 'Layer',
    handle: hu ? 'Handle' : 'Handle',
    color: hu ? 'Szín' : 'Colour',
    ltype: hu ? 'Vonaltípus' : 'Linetype',
    lweight: hu ? 'Vonalvastagság' : 'Lineweight',
    length: hu ? 'Hossz' : 'Length',
    area: hu ? 'Terület' : 'Area',
    radius: hu ? 'Sugár' : 'Radius',
    diameter: hu ? 'Átmérő' : 'Diameter',
    text: hu ? 'Szöveg' : 'Text content',
    block: hu ? 'Blokk neve' : 'Block name',
    rotation: hu ? 'Forgatás' : 'Rotation',
    scale: hu ? 'Méretezés' : 'Scale',
    pos: hu ? 'Pozíció (X, Y, Z)' : 'Position (X, Y, Z)',
    verts: hu ? 'Csúcspontok' : 'Vertices',
    closed: hu ? 'Zárt' : 'Closed',
    yes: hu ? 'igen' : 'yes',
    no: hu ? 'nem' : 'no',
    drawing: hu ? 'CAD entitás' : 'CAD entity',
    attrs: hu ? 'Blokk attribútumok' : 'Block attributes',
    geometry: hu ? 'Geometria' : 'Geometry',
  };

  return (ent: number) => {
    const hit = cache.get(ent);
    if (hit) return hit;
    const info = entities[ent];
    if (!info) return null;

    // Collect the entity's line segments and text rectangles
    const seg: number[] = [];
    const box = new THREE.Box3();
    const add = (x: number, y: number, z: number) => box.expandByPoint(new THREE.Vector3(x, y, z));
    for (const l of layers) {
      const e = l.ent;
      for (let i = 0; i < e.length; i++) {
        if (e[i] !== ent) continue;
        for (let k = 0; k < 6; k++) seg.push(l.positions[i * 6 + k]);
        add(l.positions[i * 6], l.positions[i * 6 + 1], l.positions[i * 6 + 2]);
        add(l.positions[i * 6 + 3], l.positions[i * 6 + 4], l.positions[i * 6 + 5]);
      }
      for (const t of l.texts) {
        if (t.e !== ent) continue;
        const w = Math.max(1, t.s.length * 0.6);
        const o = t.o;
        const ex = t.x;
        const ey = t.y;
        const sx = t.ha === 1 ? -w / 2 : t.ha === 2 ? -w : 0;
        const c = (a: number, b: number): [number, number, number] => [
          o[0] + ex[0] * (sx + a) + ey[0] * b,
          o[1] + ex[1] * (sx + a) + ey[1] * b,
          o[2] + ex[2] * (sx + a) + ey[2] * b,
        ];
        const pts = [c(0, -0.25), c(w, -0.25), c(w, 1.05), c(0, 1.05)];
        for (let k = 0; k < 4; k++) {
          const p = pts[k];
          const q = pts[(k + 1) % 4];
          seg.push(...p, ...q);
          add(...p);
          add(...q);
        }
      }
    }
    if (box.isEmpty()) return null;
    const positions = Float32Array.from(seg);
    const worldBox = new THREE.Box3(box.min.clone().multiplyScalar(unit).add(offset), box.max.clone().multiplyScalar(unit).add(offset));

    const m = (v: number) => `${fmt(v * unit)} m`;
    const props: IfcPropertyItem[] = [
      { name: L.file, value: fileName, link: 'model' },
      { name: L.type, value: info.t },
      { name: L.layer, value: info.l, link: 'type' },
    ];
    if (info.h) props.push({ name: L.handle, value: info.h });
    if (info.c) props.push({ name: L.color, value: info.c });
    if (info.lt) props.push({ name: L.ltype, value: info.lt });
    if (typeof info.lw === 'number' && info.lw > 0) props.push({ name: L.lweight, value: `${fmt(info.lw / 100, 2)} mm` });
    const geo: IfcPropertyItem[] = [];
    if (info.blk) geo.push({ name: L.block, value: info.blk });
    if (info.txt) geo.push({ name: L.text, value: info.txt });
    if (info.len !== undefined) geo.push({ name: L.length, value: m(info.len) });
    if (info.r !== undefined) {
      geo.push({ name: L.radius, value: m(info.r) });
      geo.push({ name: L.diameter, value: m(info.r * 2) });
    }
    if (info.area !== undefined) geo.push({ name: L.area, value: `${fmt(info.area * unit * unit)} m²` });
    if (info.n !== undefined) geo.push({ name: L.verts, value: String(info.n) });
    if (info.closed !== undefined) geo.push({ name: L.closed, value: info.closed ? L.yes : L.no });
    if (info.rot !== undefined && Math.abs(info.rot) > 1e-9) geo.push({ name: L.rotation, value: `${fmt(info.rot, 2)}°` });
    if (info.sc && info.sc.some((v) => Math.abs(v - 1) > 1e-9)) geo.push({ name: L.scale, value: info.sc.map((v) => fmt(v)).join(' × ') });
    if (info.pos) geo.push({ name: L.pos, value: info.pos.map((v) => fmt(v * unit)).join(', ') + ' m' });
    const sets: IfcPropertySetInfo[] = [{ name: L.drawing, properties: props }];
    if (geo.length) sets.push({ name: L.geometry, properties: geo });
    if (info.at?.length) sets.push({ name: L.attrs, properties: info.at.map(([name, value]) => ({ name: name || '—', value })) });

    const title = info.blk ? `${info.t} · ${info.blk}` : info.txt ? `${info.t} · ${info.txt.split('\n')[0].slice(0, 40)}` : info.t;
    const rec: IfcElementRecord & { cadHighlight: CadHighlight } = {
      id: `${modelId}:e${ent}`,
      modelId,
      expressID: 1_000_000 + ent,
      ifcType: `cad:${fileName}|${info.l}`,
      name: title,
      globalId: `cad_${info.h ?? ent}`,
      storeyId: null,
      storeyName,
      meshes: [],
      renderInstances: [],
      worldBox,
      propertySets: sets,
      cadHighlight: { positions, unit, offset: offset.clone() },
    };
    cache.set(ent, rec);
    return rec;
  };
}
