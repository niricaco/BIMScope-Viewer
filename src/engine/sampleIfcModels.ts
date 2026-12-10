/**
 * Procedural generator of valid IFC2X3 STEP files for immediate out-of-the-box
 * multi-discipline BIM inspection & geometric clash detection testing.
 */

class StepBuilder {
  private nextId = 1;
  private lines: string[] = [];

  add(entity: string): number {
    const id = this.nextId++;
    this.lines.push(`#${id}=${entity};`);
    return id;
  }

  ref(id: number): string {
    return `#${id}`;
  }

  build(fileName: string, description: string): Uint8Array {
    const header = [
      'ISO-10303-21;',
      'HEADER;',
      `FILE_DESCRIPTION(('${description}'),'2;1');`,
      `FILE_NAME('${fileName}','2026-12-10T09:00:00',('BIMScope'),('BIMScope Studio'),'IFC2X3 Generator','BIMScope','');`,
      `FILE_SCHEMA(('IFC2X3'));`,
      'ENDSEC;',
      'DATA;',
    ].join('\n');

    const footer = '\nENDSEC;\nEND-ISO-10303-21;\n';
    const fullText = `${header}\n${this.lines.join('\n')}${footer}`;
    return new TextEncoder().encode(fullText);
  }
}

function makeGuid(seed: number): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
  let out = '2B';
  let v = Math.abs(seed * 2654435761) >>> 0;
  for (let i = 0; i < 20; i++) {
    v = (v * 1664525 + 1013904223) >>> 0;
    out += chars[v % 64];
  }
  return out;
}

interface BoxElementSpec {
  ifcClass:
    | 'IFCWALL'
    | 'IFCSLAB'
    | 'IFCBEAM'
    | 'IFCCOLUMN'
    | 'IFCDOOR'
    | 'IFCWINDOW'
    | 'IFCROOF'
    | 'IFCPIPESEGMENT'
    | 'IFCDUCTSEGMENT'
    | 'IFCCABLECARRIERSEGMENT'
    | 'IFCFOOTING'
    | 'IFCSTAIRFLIGHT';
  name: string;
  /** Center X, Center Y (plan), Base Z (elevation) in IFC Z-up meters */
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  dz: number;
  color: [number, number, number];
  opacity?: number;
  /** Optional cylinder radius instead of box */
  radius?: number;
  /** Extrusion axis: 'Z' (vertical) or 'X' or 'Y' (horizontal pipes/ducts/beams) */
  axis?: 'X' | 'Y' | 'Z';
  storeyIndex: 0 | 1;
  props?: Record<string, string>;
}

function generateIfcDocument(
  fileName: string,
  projectTitle: string,
  elements: BoxElementSpec[]
): Uint8Array {
  const b = new StepBuilder();

  // Base geometry/unit context
  const org = b.add(`IFCORGANIZATION($,'BIMScope Engineering',$,$,$)`);
  const app = b.add(`IFCAPPLICATION(#${org},'1.0','BIMScope Viewer','BIMScope')`);
  const person = b.add(`IFCPERSON($,'Engineer','BIM',$,$,$,$,$)`);
  const pOrg = b.add(`IFCPERSONANDORGANIZATION(#${person},#${org},$)`);
  const owner = b.add(`IFCOWNERHISTORY(#${pOrg},#${app},$,.ADDED.,$,#${pOrg},#${app},1765353600)`);

  const originPt = b.add(`IFCCARTESIANPOINT((0.,0.,0.))`);
  const dirZ = b.add(`IFCDIRECTION((0.,0.,1.))`);
  const dirX = b.add(`IFCDIRECTION((1.,0.,0.))`);
  const dirY = b.add(`IFCDIRECTION((0.,1.,0.))`);
  const worldAxis = b.add(`IFCAXIS2PLACEMENT3D(#${originPt},#${dirZ},#${dirX})`);
  const worldPlace = b.add(`IFCLOCALPLACEMENT($,#${worldAxis})`);

  const unitLen = b.add(`IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)`);
  const unitArea = b.add(`IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)`);
  const unitVol = b.add(`IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)`);
  const unitAngle = b.add(`IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)`);
  const unitAssign = b.add(`IFCUNITASSIGNMENT((#${unitLen},#${unitArea},#${unitVol},#${unitAngle}))`);

  const ctx = b.add(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#${worldAxis},$)`);
  const subCtx = b.add(
    `IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#${ctx},$,.MODEL_VIEW.,$)`
  );

  const proj = b.add(
    `IFCPROJECT('${makeGuid(1)}',#${owner},'${projectTitle}',$,$,$,$,(#${ctx}),#${unitAssign})`
  );
  const site = b.add(
    `IFCSITE('${makeGuid(2)}',#${owner},'Budapest Irodapark',$,$,#${worldPlace},$,$,.ELEMENT.,$,$,$,$,$)`
  );
  const bldg = b.add(
    `IFCBUILDING('${makeGuid(3)}',#${owner},'Központi Pavilon',$,$,#${worldPlace},$,$,.ELEMENT.,$,$,$)`
  );

  // Two storeys: Ground Floor (0.0m) & First Floor (3.6m)
  const s0Pt = b.add(`IFCCARTESIANPOINT((0.,0.,0.))`);
  const s0Ax = b.add(`IFCAXIS2PLACEMENT3D(#${s0Pt},#${dirZ},#${dirX})`);
  const s0Pl = b.add(`IFCLOCALPLACEMENT(#${worldPlace},#${s0Ax})`);
  const storey0 = b.add(
    `IFCBUILDINGSTOREY('${makeGuid(4)}',#${owner},'Földszint (+0.00 m)',$,$,#${s0Pl},$,$,.ELEMENT.,0.)`
  );

  const s1Pt = b.add(`IFCCARTESIANPOINT((0.,0.,3.6))`);
  const s1Ax = b.add(`IFCAXIS2PLACEMENT3D(#${s1Pt},#${dirZ},#${dirX})`);
  const s1Pl = b.add(`IFCLOCALPLACEMENT(#${worldPlace},#${s1Ax})`);
  const storey1 = b.add(
    `IFCBUILDINGSTOREY('${makeGuid(5)}',#${owner},'1. Emelet (+3.60 m)',$,$,#${s1Pl},$,$,.ELEMENT.,3.6)`
  );

  b.add(`IFCRELAGGREGATES('${makeGuid(6)}',#${owner},$,$,#${proj},(#${site}))`);
  b.add(`IFCRELAGGREGATES('${makeGuid(7)}',#${owner},$,$,#${site},(#${bldg}))`);
  b.add(`IFCRELAGGREGATES('${makeGuid(8)}',#${owner},$,$,#${bldg},(#${storey0},#${storey1}))`);

  const pt2dZero = b.add(`IFCCARTESIANPOINT((0.,0.))`);
  const dir2dX = b.add(`IFCDIRECTION((1.,0.))`);
  const ax2dZero = b.add(`IFCAXIS2PLACEMENT2D(#${pt2dZero},#${dir2dX})`);

  const storey0Items: number[] = [];
  const storey1Items: number[] = [];

  elements.forEach((el, idx) => {
    const seed = idx + 100;
    const axis = el.axis ?? 'Z';

    let locPt: number;
    let locAx: number;
    let profile: number;
    let depth: number;

    if (axis === 'Z') {
      locPt = b.add(
        `IFCCARTESIANPOINT((${el.x.toFixed(4)},${el.y.toFixed(4)},${el.z.toFixed(4)}))`
      );
      locAx = b.add(`IFCAXIS2PLACEMENT3D(#${locPt},#${dirZ},#${dirX})`);
      profile = el.radius
        ? b.add(`IFCCIRCLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.radius.toFixed(4)})`)
        : b.add(
            `IFCRECTANGLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.dx.toFixed(4)},${el.dy.toFixed(4)})`
          );
      depth = el.dz;
    } else if (axis === 'X') {
      // Extrude along +X from x - dx/2 to x + dx/2
      const startX = el.x - el.dx / 2;
      const centerZ = el.z + el.dz / 2;
      locPt = b.add(
        `IFCCARTESIANPOINT((${startX.toFixed(4)},${el.y.toFixed(4)},${centerZ.toFixed(4)}))`
      );
      locAx = b.add(`IFCAXIS2PLACEMENT3D(#${locPt},#${dirX},#${dirY})`);
      profile = el.radius
        ? b.add(`IFCCIRCLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.radius.toFixed(4)})`)
        : b.add(
            `IFCRECTANGLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.dy.toFixed(4)},${el.dz.toFixed(4)})`
          );
      depth = el.dx;
    } else {
      // Extrude along +Y from y - dy/2 to y + dy/2
      const startY = el.y - el.dy / 2;
      const centerZ = el.z + el.dz / 2;
      locPt = b.add(
        `IFCCARTESIANPOINT((${el.x.toFixed(4)},${startY.toFixed(4)},${centerZ.toFixed(4)}))`
      );
      locAx = b.add(`IFCAXIS2PLACEMENT3D(#${locPt},#${dirY},#${dirX})`);
      profile = el.radius
        ? b.add(`IFCCIRCLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.radius.toFixed(4)})`)
        : b.add(
            `IFCRECTANGLEPROFILEDEF(.AREA.,$,#${ax2dZero},${el.dx.toFixed(4)},${el.dz.toFixed(4)})`
          );
      depth = el.dy;
    }

    const solidAx = b.add(`IFCAXIS2PLACEMENT3D(#${originPt},#${dirZ},#${dirX})`);
    const solid = b.add(
      `IFCEXTRUDEDAREASOLID(#${profile},#${solidAx},#${dirZ},${Math.max(0.02, depth).toFixed(4)})`
    );

    // Style & color
    const [cr, cg, cb] = el.color;
    const transparency = el.opacity !== undefined ? (1 - el.opacity).toFixed(3) : '0.';
    const colRgb = b.add(`IFCCOLOURRGB($,${cr.toFixed(3)},${cg.toFixed(3)},${cb.toFixed(3)})`);
    const rendering = b.add(
      `IFCSURFACESTYLERENDERING(#${colRgb},${transparency},$,$,$,$,$,$,.NOTDEFINED.)`
    );
    const surfStyle = b.add(`IFCSURFACESTYLE('${el.name}_Mat',.BOTH.,(#${rendering}))`);
    const styleAssign = b.add(`IFCPRESENTATIONSTYLEASSIGNMENT((#${surfStyle}))`);
    b.add(`IFCSTYLEDITEM(#${solid},(#${styleAssign}),$)`);

    const shapeRep = b.add(
      `IFCSHAPEREPRESENTATION(#${subCtx},'Body','SweptSolid',(#${solid}))`
    );
    const prodShape = b.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(#${shapeRep}))`);
    const elemPlace = b.add(`IFCLOCALPLACEMENT(#${worldPlace},#${locAx})`);

    let elemId: number;
    if (el.ifcClass === 'IFCDOOR') {
      elemId = b.add(
        `IFCDOOR('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$,${el.dz.toFixed(3)},${Math.max(el.dx, el.dy).toFixed(3)})`
      );
    } else if (el.ifcClass === 'IFCWINDOW') {
      elemId = b.add(
        `IFCWINDOW('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$,${el.dz.toFixed(3)},${Math.max(el.dx, el.dy).toFixed(3)})`
      );
    } else if (el.ifcClass === 'IFCSLAB') {
      elemId = b.add(
        `IFCSLAB('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$,.FLOOR.)`
      );
    } else if (el.ifcClass === 'IFCROOF') {
      elemId = b.add(
        `IFCROOF('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$,.FLAT_ROOF.)`
      );
    } else if (
      el.ifcClass === 'IFCPIPESEGMENT' ||
      el.ifcClass === 'IFCDUCTSEGMENT' ||
      el.ifcClass === 'IFCCABLECARRIERSEGMENT'
    ) {
      // In IFC2X3, IFCFLOWSEGMENT represents pipes/ducts/cable trays cleanly across all web-ifc versions
      // Wait: let's check if IFCPIPESEGMENT is IFC4 only! In IFC2X3, pipes/ducts are IFCFLOWSEGMENT or IFCBUILDINGELEMENTPROXY, OR in IFC4 we can use IFC4!
      // Wait: web-ifc supports IFC4 natively! Let's check: using IFC2X3 with IFCFLOWSEGMENT OR IFC4 with IFCPIPESEGMENT & IFCDUCTSEGMENT!
      elemId = b.add(
        `IFCFLOWSEGMENT('${makeGuid(seed)}',#${owner},'${el.name}',$,'${el.ifcClass}',#${elemPlace},#${prodShape},$)`
      );
    } else if (el.ifcClass === 'IFCSTAIRFLIGHT') {
      elemId = b.add(
        `IFCSTAIRFLIGHT('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$,$,$,$,$)`
      );
    } else {
      elemId = b.add(
        `${el.ifcClass}('${makeGuid(seed)}',#${owner},'${el.name}',$,$,#${elemPlace},#${prodShape},$)`
      );
    }

    if (el.storeyIndex === 0) storey0Items.push(elemId);
    else storey1Items.push(elemId);

    // Optional property set
    if (el.props && Object.keys(el.props).length > 0) {
      const propIds: number[] = [];
      for (const [k, v] of Object.entries(el.props)) {
        propIds.push(
          b.add(`IFCPROPERTYSINGLEVALUE('${k}',$,IFCTEXT('${v}'),$)`)
        );
      }
      const pset = b.add(
        `IFCPROPERTYSET('${makeGuid(seed + 5000)}',#${owner},'BIMScope_Adatok',$,(${propIds.map((p) => `#${p}`).join(',')}))`
      );
      b.add(
        `IFCRELDEFINESBYPROPERTIES('${makeGuid(seed + 9000)}',#${owner},$,$,(#${elemId}),#${pset})`
      );
    }
  });

  if (storey0Items.length > 0) {
    b.add(
      `IFCRELCONTAINEDINSPATIALSTRUCTURE('${makeGuid(990)}',#${owner},$,$,(${storey0Items.map((id) => `#${id}`).join(',')}),#${storey0})`
    );
  }
  if (storey1Items.length > 0) {
    b.add(
      `IFCRELCONTAINEDINSPATIALSTRUCTURE('${makeGuid(991)}',#${owner},$,$,(${storey1Items.map((id) => `#${id}`).join(',')}),#${storey1})`
    );
  }

  return b.build(fileName, projectTitle);
}

export interface SampleIfcDataset {
  fileName: string;
  buffer: Uint8Array;
}

export function buildSampleIfcModels(): SampleIfcDataset[] {
  // 1. Architecture Model (16m x 11m, 2 storeys: 0..3.6m & 3.6..7.2m)
  const archElements: BoxElementSpec[] = [
    // Ground & Upper slabs
    {
      ifcClass: 'IFCSLAB',
      name: 'Földszinti alaplemez S-01',
      x: 0, y: 0, z: 0, dx: 16.4, dy: 11.4, dz: 0.25,
      color: [0.55, 0.58, 0.63], storeyIndex: 0,
      props: { Anyag: 'Vasbeton C30/37', Vastagság: '250 mm', Tűzállóság: 'REI 120' },
    },
    {
      ifcClass: 'IFCSLAB',
      name: '1. Emeleti födém S-02',
      x: 0, y: 0, z: 3.45, dx: 16.2, dy: 11.2, dz: 0.25,
      color: [0.62, 0.65, 0.70], storeyIndex: 1,
      props: { Anyag: 'Vasbeton C30/37', Vastagság: '250 mm', Teherbírás: '5.0 kN/m2' },
    },
    {
      ifcClass: 'IFCROOF',
      name: 'Tetőfödém és attika R-01',
      x: 0, y: 0, z: 7.0, dx: 16.6, dy: 11.6, dz: 0.28,
      color: [0.35, 0.39, 0.46], storeyIndex: 1,
      props: { Anyag: 'Hőszigetelt lapostető', U_érték: '0.16 W/m2K' },
    },
    // Ground floor exterior walls
    {
      ifcClass: 'IFCWALL',
      name: 'Északi külső fal F-01',
      x: 0, y: 5.4, z: 0.25, dx: 16.0, dy: 0.3, dz: 3.2,
      color: [0.84, 0.86, 0.89], storeyIndex: 0,
      props: { Rétegrend: 'Porotherm 30 + 15cm EPS', Tűzállóság: 'EI 90' },
    },
    {
      ifcClass: 'IFCWALL',
      name: 'Déli homlokzati fal F-02',
      x: -4.2, y: -5.4, z: 0.25, dx: 7.6, dy: 0.3, dz: 3.2,
      color: [0.84, 0.86, 0.89], storeyIndex: 0,
      props: { Rétegrend: 'Porotherm 30 + 15cm EPS', Külső_burkolat: 'Vakolt' },
    },
    {
      ifcClass: 'IFCWALL',
      name: 'Nyugati külső fal F-03',
      x: -7.85, y: 0, z: 0.25, dx: 0.3, dy: 10.5, dz: 3.2,
      color: [0.84, 0.86, 0.89], storeyIndex: 0,
      props: { Rétegrend: 'Porotherm 30 + 15cm EPS' },
    },
    {
      ifcClass: 'IFCWALL',
      name: 'Keleti külső fal F-04',
      x: 7.85, y: 0, z: 0.25, dx: 0.3, dy: 10.5, dz: 3.2,
      color: [0.84, 0.86, 0.89], storeyIndex: 0,
      props: { Rétegrend: 'Porotherm 30 + 15cm EPS' },
    },
    // Ground floor glass curtain & door
    {
      ifcClass: 'IFCWINDOW',
      name: 'Déli üvegfüggöny AB-01',
      x: 3.8, y: -5.4, z: 0.45, dx: 7.4, dy: 0.12, dz: 2.8,
      color: [0.32, 0.72, 0.92], opacity: 0.45, storeyIndex: 0,
      props: { Üvegezés: '3 rétegű Low-E', Ug: '0.6 W/m2K' },
    },
    {
      ifcClass: 'IFCDOOR',
      name: 'Főbejárati portálajtó AJ-01',
      x: -1.5, y: -5.42, z: 0.25, dx: 1.6, dy: 0.16, dz: 2.4,
      color: [0.76, 0.46, 0.18], storeyIndex: 0,
      props: { Szélesség: '1600 mm', Magasság: '2400 mm', Nyitásirány: 'Kifelé' },
    },
    // Interior partition walls (Ground)
    {
      ifcClass: 'IFCWALL',
      name: 'Belső válaszfal VF-01 (Tárgyaló)',
      x: -1.5, y: 1.2, z: 0.25, dx: 0.15, dy: 8.1, dz: 3.2,
      color: [0.76, 0.79, 0.83], storeyIndex: 0,
      props: { Típus: 'Gipszkarton 150 mm', Hangszigetelés: 'Rw 52 dB' },
    },
    {
      ifcClass: 'IFCWALL',
      name: 'Belső válaszfal VF-02 (Gépészeti mag)',
      x: 3.2, y: 2.8, z: 0.25, dx: 8.8, dy: 0.15, dz: 3.2,
      color: [0.76, 0.79, 0.83], storeyIndex: 0,
      props: { Típus: 'Gipszkarton 150 mm', Tűzgátló: 'EI 60' },
    },
    {
      ifcClass: 'IFCDOOR',
      name: 'Tárgyaló belső ajtó AJ-02',
      x: -1.5, y: -1.2, z: 0.25, dx: 0.18, dy: 1.0, dz: 2.1,
      color: [0.76, 0.46, 0.18], storeyIndex: 0,
      props: { Szélesség: '1000 mm', Magasság: '2100 mm' },
    },
    // First floor walls & panoramic glazing
    {
      ifcClass: 'IFCWALL',
      name: 'Emeleti északi fal F-11',
      x: 0, y: 5.4, z: 3.7, dx: 16.0, dy: 0.28, dz: 3.3,
      color: [0.84, 0.86, 0.89], storeyIndex: 1,
      props: { Rétegrend: 'Szendvicspanel + burkolat' },
    },
    {
      ifcClass: 'IFCWALL',
      name: 'Emeleti nyugati fal F-12',
      x: -7.85, y: 0, z: 3.7, dx: 0.28, dy: 10.5, dz: 3.3,
      color: [0.84, 0.86, 0.89], storeyIndex: 1,
      props: { Rétegrend: 'Szendvicspanel + burkolat' },
    },
    {
      ifcClass: 'IFCWINDOW',
      name: 'Emeleti panoráma üvegfal AB-11',
      x: 0, y: -5.4, z: 3.85, dx: 15.4, dy: 0.12, dz: 2.9,
      color: [0.32, 0.72, 0.92], opacity: 0.42, storeyIndex: 1,
      props: { Üvegezés: 'Alumínium függönyfal', Ug: '0.55 W/m2K' },
    },
    {
      ifcClass: 'IFCWINDOW',
      name: 'Keleti üvegfal AB-12',
      x: 7.85, y: 0, z: 3.85, dx: 0.12, dy: 10.4, dz: 2.9,
      color: [0.32, 0.72, 0.92], opacity: 0.42, storeyIndex: 1,
      props: { Üvegezés: 'Alumínium függönyfal' },
    },
    // Interior stairs
    ...Array.from({ length: 8 }, (_, s) => ({
      ifcClass: 'IFCSTAIRFLIGHT' as const,
      name: `Lépcsőfok L-${s + 1}`,
      x: 5.8,
      y: -3.2 + s * 0.42,
      z: 0.25 + s * 0.4,
      dx: 1.5,
      dy: 0.4,
      dz: 0.2,
      color: [0.58, 0.60, 0.65] as [number, number, number],
      storeyIndex: 0 as const,
      props: { Típus: 'Acél-fa lépcsőkar', Szélesség: '1500 mm' },
    })),
  ];

  // 2. Structural Model (Columns + Steel/Concrete Beams)
  const structElements: BoxElementSpec[] = [];
  const colXs = [-7.2, -2.4, 2.4, 7.2];
  const colYs = [-4.8, 0, 4.8];

  colXs.forEach((cx, ix) => {
    colYs.forEach((cy, iy) => {
      structElements.push({
        ifcClass: 'IFCFOOTING',
        name: `Pontalap PA-${ix + 1}${iy + 1}`,
        x: cx, y: cy, z: -0.45, dx: 1.1, dy: 1.1, dz: 0.45,
        color: [0.36, 0.40, 0.47], storeyIndex: 0,
        props: { Osztály: 'C25/30', Méret: '1100x1100x450 mm' },
      });
      structElements.push({
        ifcClass: 'IFCCOLUMN',
        name: `Acél pillér O-${ix + 1}${iy + 1} (Fsz)`,
        x: cx, y: cy, z: 0.25, dx: 0.34, dy: 0.34, dz: 3.2,
        color: [0.24, 0.52, 0.92], storeyIndex: 0,
        props: { Szelvény: 'HEB 340', Acélminőség: 'S355' },
      });
      structElements.push({
        ifcClass: 'IFCCOLUMN',
        name: `Acél pillér O-${ix + 1}${iy + 1} (Em)`,
        x: cx, y: cy, z: 3.7, dx: 0.32, dy: 0.32, dz: 3.3,
        color: [0.24, 0.52, 0.92], storeyIndex: 1,
        props: { Szelvény: 'HEB 320', Acélminőség: 'S355' },
      });
    });
  });

  // Main longitudinal beams (along X) at ground ceiling z=3.05 & upper ceiling z=6.6
  colYs.forEach((cy, iy) => {
    structElements.push({
      ifcClass: 'IFCBEAM',
      name: `Főtartó gerenda G-X${iy + 1} (Fsz)`,
      x: 0, y: cy, z: 3.05, dx: 14.8, dy: 0.3, dz: 0.4,
      color: [0.35, 0.64, 0.96], storeyIndex: 0,
      props: { Szelvény: 'IPE 400', Acélminőség: 'S355', Fesztáv: '14.8 m' },
    });
    structElements.push({
      ifcClass: 'IFCBEAM',
      name: `Tető főtartó gerenda G-TX${iy + 1}`,
      x: 0, y: cy, z: 6.6, dx: 14.8, dy: 0.28, dz: 0.4,
      color: [0.35, 0.64, 0.96], storeyIndex: 1,
      props: { Szelvény: 'IPE 400', Acélminőség: 'S355' },
    });
  });

  // Transverse secondary beams (along Y)
  colXs.forEach((cx, ix) => {
    structElements.push({
      ifcClass: 'IFCBEAM',
      name: `Kereszttartó gerenda G-Y${ix + 1} (Fsz)`,
      x: cx, y: 0, z: 3.1, dx: 0.24, dy: 9.8, dz: 0.35,
      color: [0.22, 0.55, 0.88], storeyIndex: 0,
      props: { Szelvény: 'IPE 360', Acélminőség: 'S355' },
    });
    structElements.push({
      ifcClass: 'IFCBEAM',
      name: `Tető kereszttartó G-TY${ix + 1}`,
      x: cx, y: 0, z: 6.65, dx: 0.24, dy: 9.8, dz: 0.35,
      color: [0.22, 0.55, 0.88], storeyIndex: 1,
      props: { Szelvény: 'IPE 360', Acélminőség: 'S355' },
    });
  });

  // 3. MEP Model (HVAC Ducts, Chilled Water Pipes, Cable Trays)
  // Engineered with both clean runs AND 4 realistic clashes!
  const mepElements: BoxElementSpec[] = [
    // Main HVAC supply duct running along X at z=2.85 (passes cleanly under most beams? Wait: z=2.85+0.45=3.30 > 3.05! It CLASHES with G-Y beams at x=-7.2, -2.4, 2.4, 7.2!)
    {
      ifcClass: 'IFCDUCTSEGMENT',
      name: 'Fő befúvó légcsatorna L-01 (CLASH)',
      x: -0.5, y: -2.2, z: 2.95, dx: 12.5, dy: 0.65, dz: 0.38,
      axis: 'X', color: [0.06, 0.72, 0.50], storeyIndex: 0,
      props: { Rendszer: 'Befúvó szellőzés', Méret: '650x380 mm', Térfogatáram: '4200 m3/h' },
    },
    // Clean branch duct lower at z=2.55 (no clash with beams at z=3.05)
    {
      ifcClass: 'IFCDUCTSEGMENT',
      name: 'Elágazó légcsatorna L-02',
      x: -4.8, y: 0.5, z: 2.45, dx: 0.45, dy: 5.8, dz: 0.32,
      axis: 'Y', color: [0.06, 0.72, 0.50], storeyIndex: 0,
      props: { Rendszer: 'Befúvó szellőzés', Méret: '450x320 mm' },
    },
    // Chilled water pipe running through interior partition wall VF-01 (x=-1.5) & intersecting G-X2 beam!
    {
      ifcClass: 'IFCPIPESEGMENT',
      name: 'Hűtöttvíz fővezeték DN150 HV-01',
      x: 0.5, y: 0.0, z: 2.85, dx: 11.2, dy: 0.18, dz: 0.18,
      axis: 'X', radius: 0.09, color: [0.96, 0.45, 0.09], storeyIndex: 0,
      props: { Rendszer: 'Hűtési előremenő', Átmérő: 'DN150', Közeg: 'Víz-glikol 7/12°C' },
    },
    // Vertical MEP riser piercing through 1st floor slab & colliding with upper duct!
    {
      ifcClass: 'IFCPIPESEGMENT',
      name: 'Függőleges strang vezeték DN200 ST-01',
      x: 4.5, y: 2.8, z: 0.25, dx: 0.22, dy: 0.22, dz: 6.4,
      axis: 'Z', radius: 0.11, color: [0.92, 0.35, 0.05], storeyIndex: 0,
      props: { Rendszer: 'Fő felszálló strang', Átmérő: 'DN200' },
    },
    // Upper floor HVAC main duct running along Y at z=5.85 (cleanly below beams at 6.6, but hits riser at x=4.5, y=2.8? Let's place it at x=4.5!)
    {
      ifcClass: 'IFCDUCTSEGMENT',
      name: 'Emeleti gerinc légcsatorna L-11',
      x: 4.5, y: 0.2, z: 5.85, dx: 0.6, dy: 8.6, dz: 0.36,
      axis: 'Y', color: [0.06, 0.72, 0.50], storeyIndex: 1,
      props: { Rendszer: 'Emeleti szellőzés', Méret: '600x360 mm' },
    },
    // Cable tray crossing the HVAC supply duct at y=-2.2!
    {
      ifcClass: 'IFCCABLECARRIERSEGMENT',
      name: 'Erősáramú kábeltálca KT-01',
      x: -2.4, y: -0.2, z: 3.05, dx: 0.35, dy: 8.2, dz: 0.09,
      axis: 'Y', color: [0.92, 0.70, 0.05], storeyIndex: 0,
      props: { Rendszer: '0.4 kV Erősáram', Szélesség: '350 mm' },
    },
    // Clean upper sprinkler line
    {
      ifcClass: 'IFCPIPESEGMENT',
      name: 'Sprinkler elosztó vezeték DN80 SP-11',
      x: -1.0, y: -2.6, z: 6.15, dx: 11.5, dy: 0.1, dz: 0.1,
      axis: 'X', radius: 0.05, color: [0.88, 0.22, 0.22], storeyIndex: 1,
      props: { Rendszer: 'Tűzivíz Sprinkler', Átmérő: 'DN80' },
    },
  ];

  return [
    {
      fileName: '01_Epiteszet_Irodahaz.ifc',
      buffer: generateIfcDocument(
        '01_Epiteszet_Irodahaz.ifc',
        'Központi Pavilon - Építészet',
        archElements
      ),
    },
    {
      fileName: '02_Szerkezet_Acelszerkezet.ifc',
      buffer: generateIfcDocument(
        '02_Szerkezet_Acelszerkezet.ifc',
        'Központi Pavilon - Tartószerkezet',
        structElements
      ),
    },
    {
      fileName: '03_Gepeszet_HVAC_Csovezetek.ifc',
      buffer: generateIfcDocument(
        '03_Gepeszet_HVAC_Csovezetek.ifc',
        'Központi Pavilon - Gépészet és Villamosság',
        mepElements
      ),
    },
  ];
}
