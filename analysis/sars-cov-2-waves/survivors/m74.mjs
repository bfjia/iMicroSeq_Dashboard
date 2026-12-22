// Assignment 74: site spline waves combined with regional waves by a tuned score threshold.
// Site: shared-penalty spline on log scale (refs/shared-2.5-0.03). Candidates: every site peak with a
// prominence >= LOW_FOLD. Score = site log-prominence + ALPHA x regional log-prominence, where the regional
// term is the prominence of the peers' mean log curve (peers' own splines, centred) at a peak within NEAR days.
// Dates always come from the site's own spline, so site lags are kept. Kept when score >= log(FOLD).
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const SITE_TAU = -2.5, KAPPA = 0.03;
const LOW_FOLD = 1.25;
const ALPHA = 0.8;
const FOLD = 2.0;
const NEAR = 28;

// Prominence of local maximum p in log units (log of peak over the higher of the two troughs; floor eps).
const promRatio = (f, p, eps) => {
  let lo = f[p], ro = f[p];
  for (let k = p - 1; k >= 0 && f[k] <= f[p]; k--) if (f[k] < lo) lo = f[k];
  for (let k = p + 1; k < f.length && f[k] <= f[p]; k++) if (f[k] < ro) ro = f[k];
  return Math.log((f[p] + eps) / (Math.max(lo, ro) + eps));
};

// Peer log curve on its own daily grid, centred on its mean and floored at 1% of its maximum.
const peerLog = (x, y) => {
  const f = METHODS.shared.fit(x, y, SITE_TAU, KAPPA);
  let top = 0;
  for (const v of f) if (v > top) top = v;
  const eps = 0.01 * top;
  const L = Array.from(f, (v) => Math.log(v + eps));
  const mu = L.reduce((a, b) => a + b, 0) / L.length;
  return { x0: x[0], L: L.map((v) => v - mu) };
};

// Mean of the peers' log curves per day (NaN where no peer covers the day).
const regional = (peers, T0, T1) => {
  const n = T1 - T0 + 1, sum = new Float64Array(n), cnt = new Float64Array(n);
  for (const p of peers) {
    if (p.x.length < 20) continue;
    const { x0, L } = peerLog(p.x, p.y);
    for (let i = 0; i < L.length; i++) {
      const k = x0 + i - T0;
      if (k >= 0 && k < n) { sum[k] += L[i]; cnt[k] += 1; }
    }
  }
  return Float64Array.from(sum, (s, k) => (cnt[k] ? s / cnt[k] : NaN));
};

// Log prominence of regional local maxima, indexed by day; 0 where none is near.
const regionalProm = (R, T0) => {
  const n = R.length, pr = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) {
    if (!(Number.isFinite(R[i - 1]) && Number.isFinite(R[i]) && Number.isFinite(R[i + 1]))) continue;
    if (!(R[i] >= R[i - 1] && R[i] > R[i + 1])) continue;
    let lo = R[i], ro = R[i];
    for (let k = i - 1; k >= 0 && Number.isFinite(R[k]) && R[k] <= R[i]; k--) if (R[k] < lo) lo = R[k];
    for (let k = i + 1; k < n && Number.isFinite(R[k]) && R[k] <= R[i]; k++) if (R[k] < ro) ro = R[k];
    const p = R[i] - Math.max(lo, ro);
    for (let d = Math.max(0, i - NEAR); d <= Math.min(n - 1, i + NEAR); d++) if (p > pr[d]) pr[d] = p;
  }
  return pr;
};

export function detect(x, y, peers) {
  const f = METHODS.shared.fit(x, y, SITE_TAU, KAPPA);
  const x0 = x[0];
  let top = 0;
  for (const v of f) if (v > top) top = v;
  const eps = 0.01 * top;
  let T0 = x0, T1 = x.at(-1);
  for (const p of peers) if (p.x.length >= 20) { T0 = Math.min(T0, p.x[0]); T1 = Math.max(T1, p.x.at(-1)); }
  const pr = regionalProm(regional(peers, T0, T1), T0);
  // Candidates: site waves at LOW_FOLD (lib waves: dates, on50, off50 from the site smooth).
  const cands = waves(f, x0, LOW_FOLD, 0.1);
  return cands.filter((w) => {
    const i = w.peak - x0;
    const score = promRatio(f, i, eps) + ALPHA * pr[w.peak - T0];
    return score >= Math.log(FOLD);
  }).map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));
}
