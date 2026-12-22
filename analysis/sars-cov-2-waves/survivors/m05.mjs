// Method 05: Gaussian process on the log scale, Matern 5/2 kernel, one shared length scale (ELL, days)
// and one shared signal-to-noise variance ratio (RATIO) for every series. Noise variance per series comes
// from diffSd (as in the shared spline). Optional Student-t case weights (4 df) for outliers, set by ROUNDS.
import { offset, diffSd, daily } from '../../wave-characteristics/lib.mjs';

const ELL = 80;      // days
const RATIO = 12; // signal variance / noise variance
const KAPPA = 0.003; // log(y + c) offset, as in the 196-day LOESS reference
const ROUNDS = 1; // Student-t reweighting rounds (1 = plain GP; 3 scored worse)
const SQ5 = Math.sqrt(5);

const mean = (v, w) => { let s = 0, t = 0; for (let i = 0; i < v.length; i++) { s += w[i] * v[i]; t += w[i]; } return s / t; };
const matern = (r, sf2) => { const u = SQ5 * r / ELL; return sf2 * (1 + u + u * u / 3) * Math.exp(-u); };

// In-place lower Cholesky of the n x n row-major matrix A.
function chol(A, n) {
  for (let j = 0; j < n; j++) {
    let s = A[j * n + j];
    for (let k = 0; k < j; k++) s -= A[j * n + k] * A[j * n + k];
    const d = Math.sqrt(s > 1e-12 ? s : 1e-12);
    A[j * n + j] = d;
    for (let i = j + 1; i < n; i++) {
      let t = A[i * n + j];
      for (let k = 0; k < j; k++) t -= A[i * n + k] * A[j * n + k];
      A[i * n + j] = t / d;
    }
  }
}

// Solve L L' a = b.
function solve(L, n, b) {
  const a = Float64Array.from(b);
  for (let i = 0; i < n; i++) { let s = a[i]; for (let k = 0; k < i; k++) s -= L[i * n + k] * a[k]; a[i] = s / L[i * n + i]; }
  for (let i = n - 1; i >= 0; i--) { let s = a[i]; for (let k = i + 1; k < n; k++) s -= L[k * n + i] * a[k]; a[i] = s / L[i * n + i]; }
  return a;
}

// Posterior mean of the GP at the points t, given samples x, values z, per-sample noise variance nv.
function gp(x, z, nv, mu, sf2, t) {
  const n = x.length, K = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) K[i * n + j] = matern(Math.abs(x[i] - x[j]), sf2);
    K[i * n + i] += nv[i];
  }
  chol(K, n);
  const alpha = solve(K, n, Float64Array.from(z, (v) => v - mu));
  return Float64Array.from(t, (tt) => {
    let s = mu;
    for (let i = 0; i < n; i++) s += matern(Math.abs(tt - x[i]), sf2) * alpha[i];
    return s;
  });
}

export function fit(x, y) {
  const c = offset(y, KAPPA), z = y.map((v) => Math.log(v + c));
  const s = Math.max(0.15, diffSd(x, z, (i) => y[i] > c) ?? 0.5), s2 = s * s;
  const sf2 = RATIO * s2, grid = daily(x[0], x[x.length - 1]);
  const n = x.length;
  const t = Float64Array.from([...x, ...grid]);
  let w = new Float64Array(n).fill(1), f = null;
  for (let r = 0; r < ROUNDS; r++) {
    const pred = gp(x, z, Float64Array.from(w, (wi) => s2 / wi), mean(z, w), sf2, t);
    // Student-t (4 df) case weights from the residuals at the samples.
    w = Float64Array.from(z, (v, i) => 5 / (4 + (v - pred[i]) ** 2 / s2));
    f = pred.subarray(n);
  }
  return Array.from(f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
