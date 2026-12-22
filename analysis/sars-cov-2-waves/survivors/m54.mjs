// Assignment 54: two-level penalised spline on the log scale (shared regional curve g + own deviation d),
// fitted by backfitting. Penalties are scaled by each series' own noise SD (diffSd), so the same
// settings apply to every site. Site output = g + d_site, so each site keeps its own timing.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.003; // offset for log(y + c), as the current method
const TG = 120; // shared curve: cut-off period in days
const TD = 130; // own deviation: cut-off period in days
const ITER = 6; // backfitting rounds

const medianOf = (v) => {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
};
// Penalty for a series with noise SD s and cut-off period T (days): lambda = s^2 (T / 2 pi)^4.
const lamOf = (s, T) => s * s * (T / (2 * Math.PI)) ** 4;

function series(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const mu = z.reduce((a, b) => a + b, 0) / z.length;
  const zc = z.map((v) => v - mu);
  const s = Math.max(0.15, diffSd(x, zc) ?? 0.5);
  return { x: [...x], z: zc, mu, c, s, w: zc.map(() => 1), d: null };
}

export function fit(x, y, peers) {
  const S = [series(x, y), ...peers.map((p) => series(p.x, p.y))];
  const X0 = Math.min(...S.map((s) => s.x[0])), X1 = Math.max(...S.map((s) => s.x.at(-1)));
  const M = X1 - X0 + 1;
  const lamG = lamOf(medianOf(S.map((s) => s.s)), TG);
  let g = new Float64Array(M);
  for (const s of S) s.d = new Float64Array(M);

  for (let it = 0; it < ITER; it++) {
    // Own deviation of each series from the shared curve.
    for (const s of S) {
      const tgt = s.z.map((v, i) => v - g[s.x[i] - X0]);
      s.d = whittaker(s.x, tgt, s.w, X0, M, lamOf(s.s, TD)).f;
    }
    // Shared curve from all series, after removing each series' own deviation.
    const px = [], pz = [], pw = [];
    for (const s of S) s.x.forEach((t, i) => { px.push(t); pz.push(s.z[i] - s.d[t - X0]); pw.push(s.w[i]); });
    g = whittaker(px, pz, pw, X0, M, lamG).f;
    // Student-t style robust weights from each series' residuals.
    for (const s of S) {
      s.w = s.z.map((v, i) => {
        const j = s.x[i] - X0, r = v - g[j] - s.d[j];
        return 5 / (4 + (r * r) / (s.s * s.s));
      });
    }
  }

  // Site output: shared + own, back on the original scale.
  const s0 = S[0], a = x[0] - X0, m = x.at(-1) - x[0] + 1, out = [];
  for (let k = 0; k < m; k++) {
    const j = a + k;
    out.push(Math.max(0, Math.exp(g[j] + s0.d[j] + s0.mu) - s0.c));
  }
  return out;
}
