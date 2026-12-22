// Assignment 59: peers aligned to the site first (best lag -30..30 d by correlation of smooths), then one pooled
// penalized spline on the log scale. Site samples have weight 1; each aligned peer sample has weight WP x correlation.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const TAU = -2.5;    // log10 tau, as METHODS.shared
const KAPPA = 0.1;   // offset as a share of the 95th percentile, as METHODS.shared
const FLOOR = 0.15;  // lowest noise SD used
const WP = 0.5;    // weight of an aligned peer sample relative to a site sample (times its correlation)
const MAXLAG = 30;   // search range of lags, days
const MINOV = 200;   // minimum overlap of the two smooths for a lag estimate, days
const MINR = 0.2;  // peers whose best correlation is weaker are left out

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((q) => (q - m) ** 2))) || 1; };

function logOf(y) {
  const c = offset(y, KAPPA);
  return { c, z: y.map((v) => Math.log(v + c)) };
}
function lambdaOf(x, z) {
  const s = Math.max(FLOOR, diffSd(x, z) ?? 0.5);
  return (s * s) / 10 ** (2 * TAU);
}
// Penalized spline with Student-t (4 df) reweighting, three rounds; w are prior weights per sample.
function robust(x, z, w, x0, m, lambda) {
  let ww = w, r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(x, z, ww, x0, m, lambda);
    ww = z.map((v, i) => w[i] * 5 / (4 + (v - r.f[x[i] - x0]) ** 2 / r.s2));
  }
  return r;
}
// Own smooth of one series on the log scale (daily grid from its first to its last day).
function smoothSeries(x, y) {
  const { c, z } = logOf(y);
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const f = robust(x, z, z.map(() => 1), x0, m, lambdaOf(x, z)).f;
  return { x, c, z, x0, m, f };
}

export function fit(x, y, peers) {
  const S = smoothSeries(x, y);
  const { z: zs, c, x0, m, f: fs } = S;
  const ms = mean(zs), ss = sdOf(zs);
  const X = [...x], Z = [...zs], W = zs.map(() => 1);

  for (const p of peers) {
    if (p.x.length < 20) continue;
    const P = smoothSeries(p.x, p.y);
    const mp = mean(P.z), sp = sdOf(P.z);

    // Best lag: peer day = site day + L, maximising the correlation of the two smooths over the overlap.
    let best = null;
    for (let L = -MAXLAG; L <= MAXLAG; L++) {
      let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
      for (let i = 0; i < m; i++) {
        const j = x0 + i + L - P.x0;
        if (j < 0 || j >= P.m) continue;
        const a = fs[i], b = P.f[j];
        n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
      }
      if (n < MINOV) continue;
      const cov = sab / n - (sa / n) * (sb / n);
      const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
      const r = cov / Math.sqrt(va * vb + 1e-300);
      if (!best || r > best.r) best = { L, r };
    }
    if (!best || !(best.r >= MINR)) continue;

    // Aligned peer samples, mapped to the site's log scale by the two series' means and SDs.
    const wt = WP * best.r;
    P.x.forEach((d, k) => {
      const t = d - best.L;
      if (t < x0 || t >= x0 + m) return;
      X.push(t);
      Z.push(ms + (ss * (P.z[k] - mp)) / sp);
      W.push(wt);
    });
  }

  const f = robust(X, Z, W, x0, m, lambdaOf(x, zs)).f;
  return Array.from(f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
