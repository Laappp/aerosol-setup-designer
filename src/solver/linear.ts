export interface LinEq {
  /** [variable index, coefficient] pairs. */
  terms: [number, number][];
  rhs: number;
  /** Identifies where the equation came from, for conflict reports. */
  source: string;
}

export interface LinResult {
  /** Solved value per variable, or null when the equations do not fix it. */
  values: (number | null)[];
  /** Sources of equations that contradict the ones added before them. */
  conflicts: string[];
}

const EPS = 1e-9;
const CONFLICT_TOL = 1e-7;

/**
 * Solves a small linear system that may be under- or over-determined.
 * Equations are added one at a time to a reduced row echelon basis, so an
 * equation that contradicts the earlier ones can be attributed to its source.
 */
export function solveLinear(n: number, eqs: LinEq[]): LinResult {
  const rows: { r: number[]; pivot: number }[] = [];
  const conflicts: string[] = [];

  for (const eq of eqs) {
    const r = new Array<number>(n + 1).fill(0);
    for (const [i, c] of eq.terms) r[i] += c;
    r[n] = eq.rhs;

    for (const row of rows) {
      const f = r[row.pivot];
      if (Math.abs(f) > EPS) for (let j = 0; j <= n; j++) r[j] -= f * row.r[j];
      r[row.pivot] = 0;
    }

    let p = -1;
    let best = EPS;
    for (let j = 0; j < n; j++) {
      if (Math.abs(r[j]) > best) {
        best = Math.abs(r[j]);
        p = j;
      }
    }
    if (p < 0) {
      if (Math.abs(r[n]) > CONFLICT_TOL) conflicts.push(eq.source);
      continue;
    }

    const d = r[p];
    for (let j = 0; j <= n; j++) r[j] /= d;
    for (const row of rows) {
      const f = row.r[p];
      if (Math.abs(f) > EPS) for (let j = 0; j <= n; j++) row.r[j] -= f * r[j];
    }
    rows.push({ r, pivot: p });
  }

  const values = new Array<number | null>(n).fill(null);
  for (const row of rows) {
    let determined = true;
    for (let j = 0; j < n; j++) {
      if (j !== row.pivot && Math.abs(row.r[j]) > EPS) {
        determined = false;
        break;
      }
    }
    if (determined) values[row.pivot] = row.r[n];
  }
  return { values, conflicts };
}
