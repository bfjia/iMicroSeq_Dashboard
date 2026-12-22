// Assignment 10: L1 trend filter on the log scale (piecewise-linear growth), then light L2 smoothing.
// Single site: peers are not used. Objective on a daily grid f:
//   sum_i t_i (z_i - f_i)^2 / s^2  +  M * sum_k |f_k - 2 f_{k+1} + f_{k+2}|
// The L1 term is solved by iteratively reweighted least squares (IRLS); t_i are Student-t robustness weights.
import { offset, diffSd, whittaker } from '../../wave-characteristics/lib.mjs';

const M = 300;      // L1 penalty on second differences (dimensionless, relative to the noise variance)
const LS = 1000;     // light L2 (Whittaker) smoothing after the L1 fit, daily grid penalty
const KAPPA = 0.003;
const EPS = 0.002;  // floor for |second difference| in the IRLS weights
const INNER = 8, OUTER = 4;

// Solves A f = b for symmetric banded A with bandwidth 2: a0 = diagonal, a1[i] = A[i][i+1], a2[i] = A[i][i+2].
function solveBanded(a0, a1, a2, b) {
  const m = b.length, l0 = new Float64Array(m), l1 = new Float64Array(m), l2 = new Float64Array(m), f = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    if (i >= 2) l2[i] = a2[i - 2] / l0[i - 2];
    if (i >= 1) l1[i] = (a1[i - 1] - (i >= 2 ? l2[i] * l1[i - 1] : 0)) / l0[i - 1];
    l0[i] = Math.sqrt(Math.max(a0[i] - l1[i] * l1[i] - l2[i] * l2[i], 1e-14 * a0[i]));
  }
  for (let i = 0; i < m; i++) f[i] = (b[i] - (i >= 1 ? l1[i] * f[i - 1] : 0) - (i >= 2 ? l2[i] * f[i - 2] : 0)) / l0[i];
  for (let i = m - 1; i >= 0; i--) f[i] = (f[i] - (i + 1 < m ? l1[i + 1] * f[i + 1] : 0) - (i + 2 < m ? l2[i + 2] * f[i + 2] : 0)) / l0[i];
  return f;
}

export function fit(x, y, peers) {
  const c = offset(y, KAPPA);
  const z = Array.from(y, (v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const idx = x.map((t) => t - x0);
  const s = diffSd(x, z) ?? 0.5;
  const s2 = Math.max(0.15, s) ** 2;
  const n = x.length;
  let t = new Float64Array(n).fill(1);
  let v = new Float64Array(Math.max(0, m - 2)).fill(1);
  let f = new Float64Array(m);

  for (let outer = 0; outer < OUTER; outer++) {
    for (let inner = 0; inner < INNER; inner++) {
      const a0 = new Float64Array(m), a1 = new Float64Array(m), a2 = new Float64Array(m), b = new Float64Array(m);
      for (let i = 0; i < n; i++) { const w = t[i] / s2; a0[idx[i]] += w; b[idx[i]] += w * z[i]; }
      for (let k = 0; k + 2 < m; k++) {
        const vk = M * v[k], c3 = [1, -2, 1];
        for (let p = 0; p < 3; p++) for (let q = p; q < 3; q++) {
          const val = vk * c3[p] * c3[q];
          if (q === p) a0[k + p] += val; else if (q - p === 1) a1[k + p] += val; else a2[k + p] += val;
        }
      }
      f = solveBanded(a0, a1, a2, b);
      for (let k = 0; k + 2 < m; k++) {
        const d = f[k] - 2 * f[k + 1] + f[k + 2];
        v[k] = 1 / (2 * Math.max(Math.abs(d), EPS));
      }
    }
    for (let i = 0; i < n; i++) { const r = z[i] - f[idx[i]]; t[i] = 5 / (4 + (r * r) / s2); }
  }

  // Light L2 smoothing on the daily grid.
  let g = f;
  if (LS > 0) g = whittaker(Float64Array.from({ length: m }, (_, i) => i), f, new Float64Array(m).fill(1), 0, m, LS).f;
  return Array.from(g, (u) => Math.max(0, Math.exp(Math.min(u, 700)) - c));
}
