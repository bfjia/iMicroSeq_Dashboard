// Assignment 27: prominence threshold plus a minimum time between peaks.
// Smooth: spline on log scale (best single-site spline, lambda tau -2.5, kappa 0.1).
// Candidates: every local maximum of the smooth. Prominence = log of peak over the higher of the two
// troughs that bound it (same definition as lib.mjs waves()). Keep candidates with prominence >= LOG_PROM,
// then keep the most prominent of any pair closer than SEP days (greedy). Edges (50% on and off) are
// measured down to the neighbouring kept peaks.
import { METHODS, waves } from '../../wave-characteristics/lib.mjs';

const LOG_PROM = Math.log(1.75);
const SEP = 60;

export function detect(x, y, peers) {
  const f = METHODS.shared.fit(x, y, -2.5, 0.1);
  const x0 = x[0], n = f.length;
  let top = 0;
  for (const v of f) if (v > top) top = v;
  if (!(top > 0)) return [];
  const eps = 0.01 * top;

  // All local maxima (fold 1, no height floor); only used as candidates.
  const cand = waves(f, x0, 1, 0).map((w) => w.peak - x0);

  const prom = (p) => {
    let lo = f[p], hi = f[p];
    for (let k = p - 1; k >= 0 && f[k] <= f[p]; k--) if (f[k] < lo) lo = f[k];
    for (let k = p + 1; k < n && f[k] <= f[p]; k++) if (f[k] < hi) hi = f[k];
    return Math.log((f[p] + eps) / (Math.max(lo, hi) + eps));
  };

  let c = cand.map((p) => ({ p, pr: prom(p) })).filter((q) => q.pr >= LOG_PROM);

  // Minimum separation: most prominent first, drop any peak within SEP days of a kept one.
  c.sort((a, b) => b.pr - a.pr);
  const kept = [];
  for (const q of c) if (kept.every((k) => Math.abs(k.p - q.p) >= SEP)) kept.push(q);
  kept.sort((a, b) => a.p - b.p);
  const idx = kept.map((q) => q.p);

  // 50% on and off edges, bounded by neighbouring kept peaks (copy of lib.mjs waves() logic).
  return idx.map((p, k) => {
    const a = k ? idx[k - 1] : 0, b = k + 1 < idx.length ? idx[k + 1] : n - 1;
    let l = p, r = p;
    for (let i = p; i >= a; i--) if (f[i] < f[l]) l = i;
    for (let i = p; i <= b; i++) if (f[i] < f[r]) r = i;
    const cross = (q, side) => {
      const t = side < 0 ? l : r, level = f[t] + q * (f[p] - f[t]);
      let i = p;
      while (i !== t && f[i] > level) i += side;
      const g = f[i - side] - f[i];
      return x0 + i - side * (g > 0 ? (level - f[i]) / g : 0);
    };
    const on50 = cross(0.5, -1), off50 = cross(0.5, 1);
    return { peak: x0 + p, on50, off50 };
  });
}

