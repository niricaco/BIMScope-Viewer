import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import {
  IfcElementRecord,
  IfcPropertyItem,
  LoadedIfcModel,
  ModelBatchEntry,
} from '../types/bim';
import { MODEL_TINT_PALETTE } from '../utils/ifcCategories';
import { Language } from '../i18n/LanguageContext';
import { en } from '../i18n/en';
import { hu } from '../i18n/hu';
import { buildBatchesForPlacements, PendingPlacement } from './ifcParser';

const _clashDummyMaterial = new THREE.MeshBasicMaterial();

function sanitizeGeometry(source: THREE.BufferGeometry): THREE.BufferGeometry | null {
  const pos = source.getAttribute('position');
  if (!pos || pos.count === 0) return null;

  const posArray = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    posArray[i * 3] = pos.getX(i);
    posArray[i * 3 + 1] = pos.getY(i);
    posArray[i * 3 + 2] = pos.getZ(i);
  }

  const clean = new THREE.BufferGeometry();
  clean.setAttribute('position', new THREE.BufferAttribute(posArray, 3));

  let norm = source.getAttribute('normal');
  if (norm) {
    const normArray = new Float32Array(norm.count * 3);
    for (let i = 0; i < norm.count; i++) {
      normArray[i * 3] = norm.getX(i);
      normArray[i * 3 + 1] = norm.getY(i);
      normArray[i * 3 + 2] = norm.getZ(i);
    }
    clean.setAttribute('normal', new THREE.BufferAttribute(normArray, 3));
  } else {
    clean.computeVertexNormals();
  }

  if (source.index) {
    const idx = source.index;
    const idxArray = idx.count > 65535 ? new Uint32Array(idx.count) : new Uint16Array(idx.count);
    for (let i = 0; i < idx.count; i++) {
      idxArray[i] = idx.getX(i);
    }
    clean.setIndex(new THREE.BufferAttribute(idxArray, 1));
  } else {
    const count = pos.count;
    const idxArray = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
    for (let i = 0; i < count; i++) {
      idxArray[i] = i;
    }
    clean.setIndex(new THREE.BufferAttribute(idxArray, 1));
  }

  clean.computeBoundingBox();
  clean.computeBoundingSphere();
  return clean;
}

export async function parseMeshFile(
  buffer: Uint8Array,
  fileName: string,
  modelIndex: number,
  sharedOffset: THREE.Vector3 | null,
  alignToSharedOrigin: boolean,
  lang: Language = 'en',
  options?: { loaderExt?: string }
): Promise<{ model: LoadedIfcModel; modelOffset: THREE.Vector3 }> {
  const t = lang === 'hu' ? hu : en;
  const sourceExt = fileName.split('.').pop()?.toLowerCase() || '';
  // loaderExt lets converted formats (e.g. .skp -> GLB) reuse a loader
  const ext = options?.loaderExt ?? sourceExt;
  const tintColor = MODEL_TINT_PALETTE[modelIndex % MODEL_TINT_PALETTE.length];
  const modelId = `mesh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const group = new THREE.Group();
  group.name = fileName;
  group.userData = { modelId, fileName };

  let loadedObject: THREE.Object3D | null = null;
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;

  if (ext === 'gltf' || ext === 'glb') {
    if (ext === 'gltf') {
      try {
        const text = new TextDecoder().decode(buffer);
        const json = JSON.parse(text);
        if (Array.isArray(json.buffers)) {
          for (const b of json.buffers) {
            if (b.uri && typeof b.uri === 'string' && !b.uri.startsWith('data:')) {
              throw new Error(t.error.gltfExternal);
            }
          }
        }
        if (Array.isArray(json.images)) {
          for (const img of json.images) {
            if (img.uri && typeof img.uri === 'string' && !img.uri.startsWith('data:')) {
              throw new Error(t.error.gltfExternal);
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message === t.error.gltfExternal) {
          throw err;
        }
      }
    }

    try {
      const loader = new GLTFLoader();
      const gltf = await loader.parseAsync(arrayBuffer, '');
      loadedObject = gltf.scene;
    } catch (err) {
      if (ext === 'gltf') {
        throw new Error(t.error.gltfExternal);
      }
      throw err;
    }
  } else if (ext === 'obj') {
    const text = new TextDecoder().decode(buffer);
    const loader = new OBJLoader();
    loadedObject = loader.parse(text);
  } else if (ext === 'stl') {
    const loader = new STLLoader();
    const geom = loader.parse(arrayBuffer);
    const mat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.45,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    loadedObject = mesh;
  } else if (ext === 'fbx') {
    const loader = new FBXLoader();
    loadedObject = loader.parse(arrayBuffer, '');
  } else if (ext === '3mf') {
    const loader = new ThreeMFLoader();
    const threeMime = loader.parse(arrayBuffer);
    loadedObject = threeMime;
  } else if (ext === 'dae') {
    const text = new TextDecoder().decode(buffer);
    const loader = new ColladaLoader();
    const collada = loader.parse(text, '');
    if (collada && collada.scene) {
      loadedObject = collada.scene;
    }
  }

  if (!loadedObject) {
    throw new Error(`${t.error.openIfcFailed} ${fileName}`);
  }

  const rawMeshes: THREE.Mesh[] = [];
  loadedObject.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const m = node as THREE.Mesh;
      if (
        m.geometry &&
        m.geometry.getAttribute('position') &&
        m.geometry.getAttribute('position').count > 0
      ) {
        rawMeshes.push(m);
      }
    }
  });

  if (rawMeshes.length === 0) {
    throw new Error(`${t.error.openIfcFailed} ${fileName}`);
  }

  // 1. Initial bounding box check for unit scaling (mm -> m)
  loadedObject.updateMatrixWorld(true);
  const initialBox = new THREE.Box3();
  for (const m of rawMeshes) {
    m.updateMatrixWorld(true);
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) {
      initialBox.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
    }
  }

  const initialSize = new THREE.Vector3();
  initialBox.getSize(initialSize);
  const isMillimeters =
    initialSize.x > 2000 || initialSize.y > 2000 || initialSize.z > 2000;

  if (isMillimeters) {
    loadedObject.scale.multiplyScalar(0.001);
    loadedObject.updateMatrixWorld(true);
  }

  // 2. Compute scaled bounding box & world centering offset
  const scaledBox = new THREE.Box3();
  for (const m of rawMeshes) {
    m.updateMatrixWorld(true);
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) {
      scaledBox.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld));
    }
  }

  let ownOffset = new THREE.Vector3(0, 0, 0);
  if (!scaledBox.isEmpty()) {
    const center = new THREE.Vector3();
    scaledBox.getCenter(center);
    ownOffset.set(-center.x, -scaledBox.min.y, -center.z);
  }

  let appliedOffset: THREE.Vector3;
  if (alignToSharedOrigin && sharedOffset) {
    const anchorAfterShared = ownOffset.clone().negate().add(sharedOffset);
    if (anchorAfterShared.length() <= 2500) {
      appliedOffset = sharedOffset.clone();
    } else {
      appliedOffset = ownOffset;
    }
  } else {
    appliedOffset = ownOffset;
  }

  // 3. Prepare placements, collision meshes and elements
  const elements = new Map<number, IfcElementRecord>();
  const opaquePlacements: PendingPlacement[] = [];
  const transparentPlacements: PendingPlacement[] = [];
  const modelWorldBox = new THREE.Box3();
  let totalTriangles = 0;
  let expressCounter = 1;

  const fallbackColor = new THREE.Color(0x94a3b8);
  const storeyName = lang === 'hu' ? '3D Modell' : '3D Model';
  const typeName =
    sourceExt === 'skp'
      ? 'SketchUp'
      : ext.toUpperCase() === 'GLTF' || ext.toUpperCase() === 'GLB'
        ? 'IfcMesh'
        : `Ifc${ext.toUpperCase()}`;

  for (const m of rawMeshes) {
    const cleanGeom = sanitizeGeometry(m.geometry);
    if (!cleanGeom) continue;

    const expressID = expressCounter++;
    const finalMatrix = m.matrixWorld.clone();
    finalMatrix.elements[12] += appliedOffset.x;
    finalMatrix.elements[13] += appliedOffset.y;
    finalMatrix.elements[14] += appliedOffset.z;

    let r = fallbackColor.r;
    let g = fallbackColor.g;
    let b = fallbackColor.b;
    let a = 1.0;
    let isTransparent = false;
    let hasMatColor = false;

    const mat = Array.isArray(m.material) ? m.material[0] : m.material;
    if (mat) {
      const matWithColor = mat as unknown as { color?: THREE.Color; opacity?: number; transparent?: boolean };
      if (matWithColor.color && typeof matWithColor.color.r === 'number') {
        r = matWithColor.color.r;
        g = matWithColor.color.g;
        b = matWithColor.color.b;
        // Neutral white/grey material colours count as "uncoloured" (same rule as IFC)
        hasMatColor = Math.max(r, g, b) - Math.min(r, g, b) > 0.1;
      }
      if (typeof matWithColor.opacity === 'number') {
        a = matWithColor.opacity;
      }
      if (matWithColor.transparent && a < 1.0) {
        isTransparent = true;
      }
    }

    const idx = cleanGeom.getIndex();
    const tris = idx
      ? Math.floor(idx.count / 3)
      : Math.floor(cleanGeom.getAttribute('position').count / 3);
    totalTriangles += tris;

    const elemBox = cleanGeom.boundingBox!.clone().applyMatrix4(finalMatrix);
    modelWorldBox.union(elemBox);

    const elemName = m.name || `${sourceExt.toUpperCase()} Mesh #${expressID}`;
    const globalId = `mesh_${Math.random().toString(36).slice(2, 10)}`;

    const clashMesh = new THREE.Mesh(cleanGeom, _clashDummyMaterial);
    clashMesh.matrixAutoUpdate = false;
    clashMesh.matrix.copy(finalMatrix);
    clashMesh.matrixWorld.copy(finalMatrix);
    clashMesh.userData = {
      modelId,
      expressID,
      ifcType: typeName,
      name: elemName,
      globalId,
      storeyName,
    };

    const props: IfcPropertyItem[] = [
      { name: lang === 'hu' ? 'Fájlnév' : 'File Name', value: fileName },
      { name: lang === 'hu' ? 'Formátum' : 'Format', value: sourceExt.toUpperCase() },
      { name: lang === 'hu' ? 'Háromszögek' : 'Triangles', value: String(tris) },
    ];
    if (isMillimeters) {
      props.push({
        name: lang === 'hu' ? 'Mértékegység' : 'Unit',
        value: 'mm → m (auto)',
      });
    }

    elements.set(expressID, {
      id: `${modelId}:${expressID}`,
      modelId,
      expressID,
      ifcType: typeName,
      name: elemName,
      globalId,
      storeyId: null,
      storeyName,
      meshes: [clashMesh],
      renderInstances: [],
      worldBox: elemBox,
      propertySets: [
        {
          name: lang === 'hu' ? 'Mesh tulajdonságok' : 'Mesh Properties',
          properties: props,
        },
      ],
    });

    const placement: PendingPlacement = {
      expressID,
      geometry: cleanGeom,
      matrix: finalMatrix,
      r,
      g,
      b,
      a,
      hasColor: hasMatColor,
      isTransparent,
    };

    if (isTransparent) {
      transparentPlacements.push(placement);
    } else {
      opaquePlacements.push(placement);
    }
  }

  // 4. Build BatchedMeshes into group and fill model.batches
  const batches: ModelBatchEntry[] = [];
  if (opaquePlacements.length > 0) {
    await buildBatchesForPlacements(
      opaquePlacements,
      false,
      modelId,
      elements,
      group,
      batches,
      50,
      25,
      undefined,
      lang
    );
  }
  if (transparentPlacements.length > 0) {
    await buildBatchesForPlacements(
      transparentPlacements,
      true,
      modelId,
      elements,
      group,
      batches,
      75,
      25,
      undefined,
      lang
    );
  }

  const model: LoadedIfcModel = {
    id: modelId,
    fileName,
    fileSize: buffer.byteLength,
    schema: sourceExt.toUpperCase(),
    visible: true,
    opacity: 1,
    tintColor,
    useTintColor: false,
    elementCount: elements.size,
    triangleCount: totalTriangles,
    group,
    worldBox: modelWorldBox,
    batches,
    elements,
    types: [typeName],
    storeys: [{ name: storeyName, elevation: 0, count: elements.size }],
    rawBuffer: buffer.byteLength <= 64 * 1024 * 1024 ? buffer : undefined,
  };

  return { model, modelOffset: appliedOffset };
}
