export interface EdgeCaps {
  maxTris: number;
  maxFloats: number;
}

/** Edge-building limits: lower on touch devices (memory). Edges are cheap, so the desktop cap is high. */
export function edgeCaps(coarsePointer: boolean): EdgeCaps {
  return coarsePointer
    ? { maxTris: 1_500_000, maxFloats: 6_000_000 }
    : { maxTris: 12_000_000, maxFloats: 24_000_000 };
}

/** Largest elements first, so a cap only drops small details (bolts, fittings). Does not mutate the input. */
export function sortLargestFirst<T extends { size: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => b.size - a.size);
}

/**
 * Running budget for the edge build.
 * - `check(tris)` → 'stop' when the float budget is spent, 'skip' when this one mesh would exceed the
 *   triangle budget (smaller ones after it are still processed), otherwise 'take' (and counts it).
 * - `limited` becomes true as soon as anything was skipped or the build stopped.
 */
export class EdgeBudget {
  processedTris = 0;
  totalFloats = 0;
  limited = false;
  constructor(private caps: EdgeCaps) {}

  check(tris: number): 'take' | 'skip' | 'stop' {
    if (this.totalFloats > this.caps.maxFloats) {
      this.limited = true;
      return 'stop';
    }
    if (this.processedTris + tris > this.caps.maxTris) {
      this.limited = true;
      return 'skip';
    }
    this.processedTris += tris;
    return 'take';
  }

  addFloats(n: number): void {
    this.totalFloats += n;
  }
}

/** On touch devices, single meshes above this triangle count get no edges, so the UI never stalls. */
export const TOUCH_MESH_TRIS_LIMIT = 200_000;

/** Whether one mesh gets its edges built at all. Desktop builds every mesh (within the budget). */
export function shouldBuildMeshEdges(tris: number, coarsePointer: boolean): boolean {
  return !(coarsePointer && tris > TOUCH_MESH_TRIS_LIMIT);
}
