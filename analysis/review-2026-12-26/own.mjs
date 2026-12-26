// Second implementation of the shared methods, written from their descriptions and with other algorithms, to check the code itself.
// LOESS by QR instead of closed formulas; penalized spline as a Kalman smoother instead of a banded Cholesky factor;
// waves by scanning for the nearest higher day; matching by recursion instead of backtracking. Used by code.mjs and independent.mjs.
export function random(seed) { // sfc32
  let a = seed | 0, b = 0x9e3779b9 | 0, c = 0x243f6a88 | 0, d = 1;
  const next = () => { const t = (((a + b) | 0) + d) | 0; d = (d + 1) | 0; a = b ^ (b >>> 9); b = (c + (c << 3)) | 0; c = (((c << 21) | (c >>> 11)) + t) | 0; return (t >>> 0) / 4294967296; };
  for (let i = 0; i < 20; i++) next();
  return next;
}
export const normal = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
export const quant = (v, p) => { const a = [...v].sort((q, w) => q - w), k = (a.length - 1) * p, i = Math.floor(k); return a[i] + (k - i) * ((a[i + 1] ?? a[i]) - a[i]); };

// Least squares by modified Gram-Schmidt; returns the intercept.
function intercept(X, y) {
  const p = X[0].length, n = y.length, Q = X.map((r) => [...r]), b = [...y], R = Array.from({ length: p }, () => new Float64Array(p)), c = new Float64Array(p);
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += Q[i][j] ** 2;
    R[j][j] = Math.sqrt(s);
    for (let i = 0; i < n; i++) Q[i][j] /= R[j][j];
    for (let k = j + 1; k < p; k++) { let d = 0; for (let i = 0; i < n; i++) d += Q[i][j] * Q[i][k]; R[j][k] = d; for (let i = 0; i < n; i++) Q[i][k] -= d * Q[i][j]; }
    let d = 0;
    for (let i = 0; i < n; i++) d += Q[i][j] * b[i];
    c[j] = d;
    for (let i = 0; i < n; i++) b[i] -= d * Q[i][j];
  }
  const v = new Float64Array(p);
  for (let j = p - 1; j >= 0; j--) { let s = c[j]; for (let k = j + 1; k < p; k++) s -= R[j][k] * v[k]; v[j] = s / R[j][j]; }
  return v[0];
}
// Degree 2 LOESS on log(y + c), all samples within half the window, tricube weights. NaN where fewer than 4 samples have weight (the library widens the window there).
export function loessLog(x, y, days, kappa) {
  const c = kappa * quant(y, 0.95), z = y.map((v) => Math.log(v + c)), h = days / 2, out = [];
  for (let t = x[0]; t <= x.at(-1); t++) {
    const X = [], Y = [];
    x.forEach((d, i) => { const u = Math.abs(d - t) / h; if (u < 1) { const w = Math.sqrt((1 - u ** 3) ** 3), q = (d - t) / h; X.push([w, w * q, w * q * q]); Y.push(w * z[i]); } });
    out.push(X.length < 4 ? NaN : Math.max(0, Math.exp(intercept(X, Y)) - c));
  }
  return out;
}
// Spline with a penalty on second differences of the daily curve, as a state-space model: level and slope, the slope changes by a random step of
// variance 1 / lambda each day, samples have variance 1 / w. Kalman filter with a nearly unknown start, then the Rauch-Tung-Striebel smoother.
// -> { f, crit } (crit: -2 log restricted likelihood, up to a constant)
export function splineKalman(x, z, w, lambda) {
  const n = x.at(-1) - x[0] + 1, at = new Map(x.map((d, i) => [d - x[0], i])), big = 1e8, S = [], q = 1 / lambda;
  let m = [0, 0], P = [big, 0, big], ld = 0, ss = 0, seen = 0; // P: variance of the level, covariance, variance of the slope
  for (let t = 0; t < n; t++) {
    if (t) { m = [m[0] + m[1], m[1]]; P = [P[0] + 2 * P[1] + P[2], P[1] + P[2], P[2] + q]; }
    const prior = [m, P], i = at.get(t);
    if (i != null) {
      const F = P[0] + 1 / w[i], v = z[i] - m[0], k0 = P[0] / F, k1 = P[1] / F;
      ld += Math.log(F);
      if (seen++ >= 2) ss += (v * v) / F; // the first two samples only fix the unknown start
      m = [m[0] + k0 * v, m[1] + k1 * v];
      P = [P[0] - k0 * P[0], P[1] - k0 * P[1], P[2] - k1 * P[1]];
    }
    S.push([prior, [m, P]]);
  }
  const f = new Float64Array(n);
  let ms = S[n - 1][1][0];
  f[n - 1] = ms[0];
  for (let t = n - 2; t >= 0; t--) {
    const [mf, Pf] = S[t][1], [mp, Pp] = S[t + 1][0], a = Pf[0] + Pf[1], b = Pf[1], c = Pf[1] + Pf[2], d = Pf[2], det = Pp[0] * Pp[2] - Pp[1] * Pp[1];
    const C = [(a * Pp[2] - b * Pp[1]) / det, (b * Pp[0] - a * Pp[1]) / det, (c * Pp[2] - d * Pp[1]) / det, (d * Pp[0] - c * Pp[1]) / det], e = [ms[0] - mp[0], ms[1] - mp[1]];
    ms = [mf[0] + C[0] * e[0] + C[1] * e[1], mf[1] + C[2] * e[0] + C[3] * e[1]];
    f[t] = ms[0];
  }
  return { f, crit: ld + (x.length - 2) * Math.log(ss / (x.length - 2)) };
}
// Local maxima at least `fold` times the higher of the two lowest points between them and the next higher day (or the end of the record) on each side,
// and >= 10% of the maximum.
export function peakDays(f, x0, fold = 2) {
  let top = 0;
  for (const v of f) top = Math.max(top, v);
  const e = 0.01 * top, out = [];
  for (let i = 1; i < f.length - 1; i++) {
    if (!(f[i] > f[i - 1] && f[i] >= f[i + 1]) || f[i] < 0.1 * top) continue;
    let j = i;
    while (j < f.length - 1 && f[j + 1] === f[i]) j++;
    if (j === f.length - 1 || f[j + 1] > f[i]) continue;
    const low = (d, from) => { let m = f[i]; for (let k = from; k >= 0 && k < f.length && f[k] <= f[i]; k += d) m = Math.min(m, f[k]); return m; };
    if (f[i] + e >= fold * (Math.max(low(-1, i), low(1, j)) + e)) out.push(x0 + Math.floor((i + j) / 2));
  }
  return out;
}
// Smallest total cost of matching two lists of days: |difference| per pair, 21 per day without a partner.
export function gospa(a, b, half = 21) {
  const memo = new Map();
  const go = (i, j) => {
    if (i === a.length) return (b.length - j) * half;
    if (j === b.length) return (a.length - i) * half;
    const k = i * 1000 + j;
    if (!memo.has(k)) memo.set(k, Math.min(half + go(i + 1, j), half + go(i, j + 1), Math.abs(a[i] - b[j]) + go(i + 1, j + 1)));
    return memo.get(k);
  };
  return go(0, 0);
}
