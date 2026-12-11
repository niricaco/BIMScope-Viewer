// Broad phase for clash detection: sweep-and-prune over axis-aligned boxes.
// Instead of testing all N²/2 pairs it only visits pairs whose boxes can overlap on the sort axis
// (~N log N + real overlaps), and then checks the other two axes.

export interface BoxLike {
  min: { x: number; y: number; z: number };
  max: { x: number; y: number; z: number };
}

export class SweepAndPrune {
  /** Fraction (0..1) of the sweep that has been processed. */
  progress = 0;
  private readonly order: Int32Array;
  private readonly lo: [Float64Array, Float64Array, Float64Array];
  private readonly hi: [Float64Array, Float64Array, Float64Array];
  private readonly axis: 0 | 1 | 2;

  /** `tol` widens every box on all axes (clearance distance). Empty boxes must be filtered out by the caller. */
  constructor(boxes: BoxLike[], private readonly tol = 0) {
    const n = boxes.length;
    const mk = () => [new Float64Array(n), new Float64Array(n), new Float64Array(n)] as [Float64Array, Float64Array, Float64Array];
    this.lo = mk();
    this.hi = mk();
    for (let i = 0; i < n; i++) {
      const b = boxes[i];
      this.lo[0][i] = b.min.x; this.lo[1][i] = b.min.y; this.lo[2][i] = b.min.z;
      this.hi[0][i] = b.max.x; this.hi[1][i] = b.max.y; this.hi[2][i] = b.max.z;
    }
    // sort on the axis with the widest spread of box centres (fewest false candidates)
    let best: 0 | 1 | 2 = 0;
    let bestSpread = -1;
    for (const a of [0, 1, 2] as const) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < n; i++) {
        const c = (this.lo[a][i] + this.hi[a][i]) / 2;
        if (c < mn) mn = c;
        if (c > mx) mx = c;
      }
      if (mx - mn > bestSpread) { bestSpread = mx - mn; best = a; }
    }
    this.axis = best;
    this.order = Int32Array.from({ length: n }, (_, i) => i).sort(
      (p, q) => this.lo[best][p] - this.lo[best][q]
    );
  }

  /** Yields index pairs (i, j) of boxes that overlap (within `tol`) on all three axes; each pair once. */
  *pairs(): Generator<[number, number]> {
    const { order, lo, hi, axis, tol } = this;
    const n = order.length;
    const a1 = (axis + 1) % 3;
    const a2 = (axis + 2) % 3;
    for (let k = 0; k < n; k++) {
      this.progress = n === 0 ? 1 : k / n;
      const i = order[k];
      const limit = hi[axis][i] + tol;
      for (let m = k + 1; m < n; m++) {
        const j = order[m];
        if (lo[axis][j] > limit) break;
        if (lo[a1][j] - hi[a1][i] > tol || lo[a1][i] - hi[a1][j] > tol) continue;
        if (lo[a2][j] - hi[a2][i] > tol || lo[a2][i] - hi[a2][j] > tol) continue;
        yield [i, j];
      }
    }
    this.progress = 1;
  }
}
