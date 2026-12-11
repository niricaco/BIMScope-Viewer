import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { IfcElementRecord, LoadedIfcModel } from '../types/bim';
import { MODEL_TINT_PALETTE } from '../utils/ifcCategories';
import { Language } from '../i18n/LanguageContext';

export async function parseMeshFile(
  buffer: Uint8Array,
  fileName: string,
  modelIndex: number,
  sharedOffset: THREE.Vector3 | null,
  alignToSharedOrigin: boolean,
  lang: Language = 'en'
): Promise<{ model: LoadedIfcModel; modelOffset: THREE.Vector3 }> {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';
  const tintColor = MODEL_TINT_PALETTE[modelIndex % MODEL_TINT_PALETTE.length];
  const modelId = `mesh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const group = new THREE.Group();
  group.name = fileName;

  let loadedObject: THREE.Object3D | null = null;
  const arrayBuffer = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;

  if (ext === 'gltf' || ext === 'glb') {
    const loader = new GLTFLoader();
    const gltf = await loader.parseAsync(arrayBuffer, '');
    loadedObject = gltf.scene;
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
    throw new Error(`Failed to parse mesh file: ${fileName}`);
  }

  group.add(loadedObject);

  const meshes: THREE.Mesh[] = [];
  loadedObject.traverse((node) => {
    if ((node as THREE.Mesh).isMesh) {
      const m = node as THREE.Mesh;
      if (m.material) {
        if (Array.isArray(m.material)) {
          m.material.forEach((mat) => {
            mat.side = THREE.DoubleSide;
          });
        } else {
          m.material.side = THREE.DoubleSide;
        }
      }
      meshes.push(m);
    }
  });

  const worldBox = new THREE.Box3();
  let totalTriangles = 0;
  const elements = new Map<number, IfcElementRecord>();
  let expressCounter = 1;

  for (const m of meshes) {
    m.updateMatrixWorld(true);
    const geom = m.geometry;
    if (geom) {
      const pos = geom.getAttribute('position');
      const idx = geom.getIndex();
      const tris = idx ? Math.floor(idx.count / 3) : pos ? Math.floor(pos.count / 3) : 0;
      totalTriangles += tris;
      const b = new THREE.Box3().setFromObject(m);
      if (!b.isEmpty()) worldBox.union(b);

      const expressID = expressCounter++;
      const elemName = m.name || `${ext.toUpperCase()} Mesh #${expressID}`;
      const typeName = ext.toUpperCase() === 'GLTF' || ext.toUpperCase() === 'GLB' ? 'IfcMesh' : `Ifc${ext.toUpperCase()}`;

      elements.set(expressID, {
        id: `${modelId}:${expressID}`,
        modelId,
        expressID,
        ifcType: typeName,
        name: elemName,
        globalId: `mesh_${Math.random().toString(36).slice(2, 10)}`,
        storeyId: null,
        storeyName: lang === 'hu' ? '3D Modell' : '3D Model',
        meshes: [m],
        renderInstances: [],
        worldBox: b,
        propertySets: [
          {
            name: lang === 'hu' ? 'Mesh tulajdonságok' : 'Mesh Properties',
            properties: [
              { name: lang === 'hu' ? 'Fájlnév' : 'File Name', value: fileName },
              { name: lang === 'hu' ? 'Formátum' : 'Format', value: ext.toUpperCase() },
              { name: lang === 'hu' ? 'Háromszögek' : 'Triangles', value: String(tris) },
            ],
          },
        ],
      });
    }
  }

  const modelOffset = new THREE.Vector3(0, 0, 0);
  if (!worldBox.isEmpty() && alignToSharedOrigin && sharedOffset) {
    const center = new THREE.Vector3();
    worldBox.getCenter(center);
    modelOffset.copy(sharedOffset).sub(center);
    group.position.copy(modelOffset);
    group.updateMatrixWorld(true);
    worldBox.makeEmpty();
    loadedObject.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const b = new THREE.Box3().setFromObject(node);
        if (!b.isEmpty()) worldBox.union(b);
      }
    });
  } else if (!worldBox.isEmpty()) {
    const center = new THREE.Vector3();
    worldBox.getCenter(center);
    modelOffset.set(-center.x, -worldBox.min.y, -center.z);
    group.position.copy(modelOffset);
    group.updateMatrixWorld(true);
    worldBox.makeEmpty();
    loadedObject.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const b = new THREE.Box3().setFromObject(node);
        if (!b.isEmpty()) worldBox.union(b);
      }
    });
  }

  const primaryType = ext.toUpperCase() === 'GLTF' || ext.toUpperCase() === 'GLB' ? 'IfcMesh' : `Ifc${ext.toUpperCase()}`;

  const model: LoadedIfcModel = {
    id: modelId,
    fileName,
    fileSize: buffer.byteLength,
    schema: ext.toUpperCase(),
    visible: true,
    opacity: 1,
    tintColor,
    useTintColor: false,
    elementCount: elements.size,
    triangleCount: totalTriangles,
    group,
    worldBox,
    batches: [],
    elements,
    types: [primaryType],
    storeys: [{ name: lang === 'hu' ? '3D Modell' : '3D Model', elevation: 0, count: elements.size }],
    rawBuffer: buffer.byteLength <= 64 * 1024 * 1024 ? buffer : undefined,
  };

  return { model, modelOffset };
}
