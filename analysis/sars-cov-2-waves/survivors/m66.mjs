// Assignment 66: the site's own spline everywhere it has enough samples; peers' regional shape only where
// the site is sparse (gaps, weekly sampling). Weight of peers falls linearly with the site's sample count
// within +-28 days.
import { METHODS } from '../../wave-characteristics/lib.mjs';

const HALF = 28; // days either side for counting local samples
const N0 = 60; // samples within +-28 d at which peers stop counting (daily sampling gives about 57)
const W_MAX = 0.3; // largest share of peer shape in a sparse stretch (keeps the site's own lag)

const SPL = (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1);

// Log scale with offset 1% of the curve's maximum (keeps zeros finite).
function logCurve(v) {
  let m = 0;
  for (const q of v) if (q > m) m = q;
  const e = 0.01 * m || 1e-9;
  return { l: Float64Array.from(v, (q) => Math.log(q + e)), e };
}

export function fit(x, y, peers = []) {
  const x0 = x[0], n = x[x.length - 1] - x0 + 1;
  const own = SPL(x, y);
  const { l: lo, e } = logCurve(own);

  // Regional shape: each peer's log smooth standardised by its own mean and SD, averaged day by day.
  const zsum = new Float64Array(n), zn = new Float64Array(n);
  for (const p of peers) {
    if (!p || p.x.length < 10) continue;
    const { l } = logCurve(SPL(p.x, p.y));
    let m = 0;
    for (const v of l) m += v;
    m /= l.length;
    let s = 0;
    for (const v of l) s += (v - m) ** 2;
    s = Math.sqrt(s / l.length) || 1;
    const off = p.x[0] - x0;
    for (let i = 0; i < l.length; i++) {
      const k = off + i;
      if (k >= 0 && k < n) { zsum[k] += (l[i] - m) / s; zn[k]++; }
    }
  }

  // Site's log curve expressed in its own mean and SD, so the regional shape lives in its units.
  let mu = 0;
  for (const v of lo) mu += v;
  mu /= lo.length;
  let sd = 0;
  for (const v of lo) sd += (v - mu) ** 2;
  sd = Math.sqrt(sd / lo.length) || 1;

  // Samples per day, then running counts within +-HALF days.
  const cnt = new Float64Array(n + 1);
  for (const t of x) cnt[t - x0 + 1]++;
  for (let k = 1; k <= n; k++) cnt[k] += cnt[k - 1];

  const out = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - HALF), b = Math.min(n - 1, k + HALF);
    const c = cnt[b + 1] - cnt[a];
    const w = zn[k] ? W_MAX * Math.min(1, Math.max(0, 1 - c / N0)) : 0;
    const reg = zn[k] ? mu + sd * (zsum[k] / zn[k]) : lo[k];
    out[k] = Math.max(0, Math.exp((1 - w) * lo[k] + w * reg) - e);
  }
  return out;
}








