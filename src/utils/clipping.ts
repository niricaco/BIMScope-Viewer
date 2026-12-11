import type { SectionPlaneState } from '../types/bim';

export type PlaneAxis = 'x' | 'y' | 'z';

export interface ClipPlaneSpec {
  /** Plane normal; points towards the part that is cut away. */
  normal: [number, number, number];
  constant: number;
}

/** Builds the clipping plane for one section axis. Content with `normal·p + constant < 0` is clipped. */
export function buildClipPlane(axis: PlaneAxis, plane: Pick<SectionPlaneState, 'position' | 'flip'>): ClipPlaneSpec {
  const s = plane.flip ? 1 : -1;
  const normal: [number, number, number] = [0, 0, 0];
  normal[axis === 'x' ? 0 : axis === 'y' ? 1 : 2] = s;
  return { normal, constant: plane.flip ? -plane.position : plane.position };
}

/** True when the point survives all planes (same rule the GPU clipping uses). */
export function isPointVisible(point: [number, number, number], planes: ClipPlaneSpec[]): boolean {
  return planes.every(
    (pl) => pl.normal[0] * point[0] + pl.normal[1] * point[1] + pl.normal[2] * point[2] + pl.constant >= 0
  );
}
