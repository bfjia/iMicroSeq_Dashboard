// m09: third-order difference penalty on the log scale, daily grid, Student-t robust weights.
// Penalty: lambda x sum (third differences of f)^2, lambda = max(0.15, noise SD)^2 / tau^2, tau = 10^V.
import { offset, diffSd } from '../../wave-characteristics/lib.mjs';

const V = -3.25; // log10 tau (scale of third differences relative to the noise SD)
const KAPPA = 0.03; // log(y + c), c = KAPPA x 95th percentile (as the shared-spline reference)
const C = [-1, 3, -3, 1]; // coefficients of one third difference
const ROUNDS = 3; // robust reweighting rounds

// Symmetric banded matrix, bandwidth 3: band[k][i] = A(i, i + k).
function buildBand(wd, lam, m) {
  const band = [0, 1, 2, 3].map(() => new Float64Array(m));
  for (let i = 0; i < m; i++) band[0][i] = wd[i] + 1e-9;
  for (let r = 0; r + 3 < m; r++)
    for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) band[b - a][r + a] += lam * C[a] * C[b];
  return band;
}

// Banded Cholesky A = L L', then forward and back substitution. L[d][i] = L(i, i - d).
function solveBanded(band, rhs, m) {
  const L = [0, 1, 2, 3].map(() => new Float64Array(m));
  for (let i = 0; i < m; i++) {
    for (let d = 3; d >= 1; d--) {
      const j = i - d;
      if (j < 0) continue;
      let s = band[d][j];
      for (let k = Math.max(0, i - 3); k < j; k++) s -= L[i - k][i] * L[j - k][j];
      L[d][i] = s / L[0][j];
    }
    let s = band[0][i];
    for (let k = Math.max(0, i - 3); k < i; k++) s -= L[i - k][i] * L[i - k][i];
    L[0][i] = Math.sqrt(Math.max(s, 1e-14 * band[0][i]));
  }
  const y = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    let s = rhs[i];
    for (let k = Math.max(0, i - 3); k < i; k++) s -= L[i - k][i] * y[k];
    y[i] = s / L[0][i];
  }
  const f = new Float64Array(m);
  for (let i = m - 1; i >= 0; i--) {
    let s = y[i];
    for (let k = i + 1; k <= Math.min(m - 1, i + 3); k++) s -= L[k - i][k] * f[k];
    f[i] = s / L[0][i];
  }
  return f;
}

export function fit(x, y, peers) {
  const c = offset(y, KAPPA), z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1, k = x.map((t) => t - x0);
  const s = diffSd(x, z, (i) => y[i] > c) ?? 0.5;
  const lam = Math.max(0.15, s) ** 2 / 10 ** (2 * V);
  let w = z.map(() => 1), f = null;
  for (let round = 0; round < ROUNDS; round++) {
    const wd = new Float64Array(m), rhs = new Float64Array(m);
    k.forEach((day, i) => { wd[day] += w[i]; rhs[day] += w[i] * z[i]; });
    f = solveBanded(buildBand(wd, lam, m), rhs, m);
    const r2 = Math.max(z.reduce((a, v, i) => a + (v - f[k[i]]) ** 2, 0) / z.length, 1e-12);
    w = z.map((v, i) => 5 / (4 + (v - f[k[i]]) ** 2 / r2));
  }
  return Float64Array.from(f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
