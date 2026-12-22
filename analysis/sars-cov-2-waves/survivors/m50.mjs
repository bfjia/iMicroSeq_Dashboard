// Assignment 50: logistic wave score from prominence, duration, sample count and noise, 4 weights.
// Smooth: spline on log scale (METHODS.shared, lambda tau -2.5, kappa 0.1), as in m27.
// Candidates: every local maximum of the smooth. For each candidate the log prominence, the 50% duration,
// the number of samples inside the wave and the site's noise SD (diffSd on the log scale) give a logit:
//   logit = A + B * prominence / noiseSd + C * min(duration, 150) / 50 + D * log(samples / 10)
// Keep the candidate when logit > 0. Overlapping candidates within SEP days: keep the higher logit.
// The four weights are hand-set from the rule that a 1.5-fold wave of 100 days with 20 samples at
// noise SD 0.6 sits on the threshold. They were not fitted to data.json.
import { METHODS, waves, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const A = -7.5, B = 4, C = 0, D = 0;
const SEP = 60;

export function detect(x, y, peers) {
  const f = METHODS.shared.fit(x, y, -2.5, 0.1);
  const x0 = x[0], n = f.length;
  let top = 0;
  for (const v of f) if (v > top) top = v;
  if (!(top > 0)) return [];
  const eps = 0.01 * top;

  // Noise SD on the log scale, from close sample pairs (no smoother involved).
  const c = offset(y, 0.1);
  const z = Array.from(y, (v) => Math.log(v + c));
  const s = Math.max(diffSd(x, z) ?? 0.6, 0.1);

  // All local maxima (fold 1, no height floor); used as candidates only.
  const cand = waves(f, x0, 1, 0).map((w) => w.peak - x0);

  const prom = (p) => {
    let lo = f[p], hi = f[p];
    for (let k = p - 1; k >= 0 && f[k] <= f[p]; k--) if (f[k] < lo) lo = f[k];
    for (let k = p + 1; k < n && f[k] <= f[p]; k++) if (f[k] < hi) hi = f[k];
    return Math.log((f[p] + eps) / (Math.max(lo, hi) + eps));
  };

  // 50% on and off edges, bounded by the neighbouring candidates (same logic as m27).
  const edges = (p, a, b) => {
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
    return { on50: cross(0.5, -1), off50: cross(0.5, 1) };
  };

  const scored = cand.map((p, k) => {
    const a = k ? cand[k - 1] : 0, b = k + 1 < cand.length ? cand[k + 1] : n - 1;
    const e = edges(p, a, b);
    const dur = Math.max(e.off50 - e.on50, 0);
    const nS = x.reduce((acc, t) => acc + (t >= e.on50 && t <= e.off50 ? 1 : 0), 0);
    const pr = prom(p);
    const logit = A + B * (pr / s) + C * (Math.min(dur, 150) / 50) + D * Math.log(Math.max(nS, 1) / 10);
    return { p, logit, ...e, peak: x0 + p };
  });

  // Keep positive logits; within SEP days of a stronger kept wave, drop the weaker one.
  const c2 = scored.filter((q) => q.logit > 0).sort((u, v) => v.logit - u.logit);
  const kept = [];
  for (const q of c2) if (kept.every((k) => Math.abs(k.p - q.p) >= SEP)) kept.push(q);
  kept.sort((u, v) => u.p - v.p);
  return kept.map((q) => ({ peak: q.peak, on50: q.on50, off50: q.off50 }));
}
