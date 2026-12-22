// Assignment 69: dynamic time warping of each peer's smooth to the site's own smooth. The warp is a lag per day,
// bounded to +-30 days, and may drift between days at a penalty per day of change. Warped peers are averaged in the
// site's time (so the site's dates are not pulled to a regional date), then blended with the site's own smooth.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const TAU = -2.5;    // log10 tau, as METHODS.shared
const KAPPA = 0.1;   // offset as a share of the 95th percentile, as METHODS.shared
const FLOOR = 0.15;  // lowest noise SD used
const BAND = 30;     // bound on the lag of a peer relative to the site, days (+-)
const MU = 3;     // penalty per day of change of lag, per unit of squared standardised log difference
const OUT = 4;       // cost of a day where the warped peer has no data
const MAXLAG = 30;   // range of the global lag used as the warp's reference, days
const MINOV = 200;   // minimum overlap of the two smooths for the global lag, days
const MINR = 0.2;    // peers whose global-lag correlation is weaker are left out
const ALPHA = 0.5;// weight of the regional curve in the blend (0 = site's own smooth only)
const K = 2 * BAND + 1;

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v) => { const m = mean(v); return Math.sqrt(mean(v.map((q) => (q - m) ** 2))) || 1; };

// Own smooth on the log scale, Student-t reweighted, on a daily grid from the first to the last day.
function smoothSeries(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const s = Math.max(FLOOR, diffSd(x, z) ?? 0.5);
  const lambda = (s * s) / 10 ** (2 * TAU);
  let ww = z.map(() => 1), r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(x, z, ww, x0, m, lambda);
    ww = z.map((v, i) => 5 / (4 + (v - r.f[x[i] - x0]) ** 2 / r.s2));
  }
  return { c, x0, m, f: r.f };
}

// Global lag by correlation of the two smooths over the overlap: peer day = site day + L.
function globalLag(fs, x0, pz, p0) {
  let best = null;
  for (let L = -MAXLAG; L <= MAXLAG; L++) {
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let i = 0; i < fs.length; i++) {
      const j = x0 + i + L - p0;
      if (j < 0 || j >= pz.length) continue;
      const a = fs[i], b = pz[j];
      n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
    }
    if (n < MINOV) continue;
    const cov = sab / n - (sa / n) * (sb / n);
    const va = saa / n - (sa / n) ** 2, vb = sbb / n - (sb / n) ** 2;
    const r = cov / Math.sqrt(va * vb + 1e-300);
    if (!best || r > best.r) best = { L, r };
  }
  return best;
}

// Dynamic programming over days: state = lag k - BAND (days), local cost = squared difference between the site's
// smooth and the peer's smooth at that lag; moving the lag by d days costs MU x |d| (computed by two sweeps).
// Returns the lag of each site day.
function warpPath(fs, x0, pz, p0) {
  const m = fs.length, n = pz.length;
  const back = new Int16Array(m * K);
  let D = null;
  for (let i = 0; i < m; i++) {
    const cost = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      const j = x0 + i + (k - BAND) - p0;
      cost[k] = j >= 0 && j < n ? (fs[i] - pz[j]) ** 2 : OUT;
    }
    if (!D) { D = cost; continue; }
    const f = new Float64Array(K), pf = new Int16Array(K);
    f[0] = D[0]; pf[0] = 0;
    for (let k = 1; k < K; k++) {
      if (D[k] <= f[k - 1] + MU) { f[k] = D[k]; pf[k] = k; } else { f[k] = f[k - 1] + MU; pf[k] = pf[k - 1]; }
    }
    const g = new Float64Array(K), pg = new Int16Array(K);
    g[K - 1] = D[K - 1]; pg[K - 1] = K - 1;
    for (let k = K - 2; k >= 0; k--) {
      if (D[k] <= g[k + 1] + MU) { g[k] = D[k]; pg[k] = k; } else { g[k] = g[k + 1] + MU; pg[k] = pg[k + 1]; }
    }
    const Dn = new Float64Array(K);
    for (let k = 0; k < K; k++) {
      const useF = f[k] <= g[k];
      Dn[k] = cost[k] + (useF ? f[k] : g[k]);
      back[i * K + k] = useF ? pf[k] : pg[k];
    }
    D = Dn;
  }
  const lag = new Int16Array(m);
  let k = 0;
  for (let q = 1; q < K; q++) if (D[q] < D[k]) k = q;
  for (let i = m - 1; i >= 0; i--) {
    lag[i] = k - BAND;
    if (i > 0) k = back[i * K + k];
  }
  return lag;
}

export function fit(x, y, peers) {
  const S = smoothSeries(x, y);
  const { c, x0, m, f: fs } = S;
  const ms = mean(fs), ss = sdOf(fs);
  const num = new Float64Array(m), den = new Float64Array(m);

  for (const p of peers) {
    if (p.x.length < 20) continue;
    const P = smoothSeries(p.x, p.y);
    const mp = mean(P.f), sp = sdOf(P.f);
    // Peer smooth on the site's scale, indexed by peer day - P.x0.
    const pz = Float64Array.from(P.f, (v) => ms + (ss * (v - mp)) / sp);
    const g = globalLag(fs, x0, pz, P.x0);
    if (!g || !(g.r >= MINR)) continue;

    const lag = warpPath(fs, x0, pz, P.x0);
    for (let i = 0; i < m; i++) {
      const j = x0 + i + lag[i] - P.x0;
      if (j < 0 || j >= pz.length) continue;
      num[i] += g.r * pz[j];
      den[i] += g.r;
    }
  }

  const out = new Array(m);
  for (let i = 0; i < m; i++) {
    const R = den[i] > 0 ? num[i] / den[i] : fs[i];
    const z = fs[i] + ALPHA * (R - fs[i]);
    out[i] = Math.max(0, Math.exp(Math.min(z, 700)) - c);
  }
  return out;
}
