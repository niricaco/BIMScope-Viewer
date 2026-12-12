import * as THREE from 'three';
// The Vite `?url` import gives the hashed address of the WASM file; the module itself is loaded on first use.
import occtWasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url';

interface OcctMesh {
  name?: string;
  color?: [number, number, number];
  attributes: { position: { array: number[] }; normal?: { array: number[] } };
  index: { array: number[] };
}
interface OcctResult {
  success: boolean;
  meshes: OcctMesh[];
}
interface OcctModule {
  ReadStepFile(content: Uint8Array, params: unknown): OcctResult;
  ReadIgesFile(content: Uint8Array, params: unknown): OcctResult;
  ReadBrepFile(content: Uint8Array, params: unknown): OcctResult;
}

let occtPromise: Promise<OcctModule> | null = null;
function loadOcct(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = import('occt-import-js').then((m) => {
      const factory = (m as unknown as { default: (o?: unknown) => Promise<OcctModule> }).default;
      return factory({ locateFile: () => occtWasmUrl });
    });
    occtPromise.catch(() => {
      occtPromise = null;
    });
  }
  return occtPromise;
}

/**
 * STEP / IGES / BREP import with OpenCascade (occt-import-js, LGPL-2.1, WebAssembly, loaded on first use).
 * Returns a three.js group (metres, Y-up) that goes through the regular mesh pipeline.
 */
export async function cadSolidsToObject(buffer: Uint8Array, ext: string): Promise<THREE.Group> {
  const occt = await loadOcct();
  const params = { linearUnit: 'meter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.001, angularDeflection: 0.5 };
  const result =
    ext === 'iges' || ext === 'igs'
      ? occt.ReadIgesFile(buffer, params)
      : ext === 'brep' || ext === 'brp'
        ? occt.ReadBrepFile(buffer, params)
        : occt.ReadStepFile(buffer, params);
  if (!result || !result.success || !result.meshes?.length) throw new Error('No solid geometry found in this file');
  const group = new THREE.Group();
  result.meshes.forEach((m, i) => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
    if (m.attributes.normal) geom.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    geom.setIndex(m.index.array);
    if (!m.attributes.normal) geom.computeVertexNormals();
    const color = m.color ? new THREE.Color(m.color[0], m.color[1], m.color[2]) : new THREE.Color(0x94a3b8);
    const mesh = new THREE.Mesh(geom, new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.1, side: THREE.DoubleSide }));
    mesh.name = m.name || `Solid ${i + 1}`;
    group.add(mesh);
  });
  // STEP/IGES are Z-up (CAD): rotate into the viewer's Y-up space
  group.rotation.x = -Math.PI / 2;
  group.updateMatrixWorld(true);
  return group;
}
