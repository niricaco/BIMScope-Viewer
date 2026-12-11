/**
 * SketchUp (.skp) import via OpenSKP (MIT, clean-room reverse engineering of the format).
 * The file is parsed locally and baked into a GLB in memory, which then goes through the
 * regular glTF mesh pipeline (BatchedMesh, sections, measurement, clash detection).
 */
export async function skpToGlb(buffer: Uint8Array): Promise<Uint8Array> {
  const { SkpFile, toGLB } = await import('openskp');
  const skp = SkpFile.fromBuffer(buffer);
  const scene = skp.buildScene();
  if (!scene.glbPrimitives || scene.glbPrimitives.length === 0) {
    throw new Error('No geometry found in this SketchUp file');
  }
  return toGLB(scene);
}
