// Check 91: shift between two sites, by cross-correlation of their smooths versus the difference of peak dates.
// Truth: the bench's known lag difference (site lag minus peer lag, from data.json). Uses data.json only.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { METHODS, waves, match } = await import(A + 'lib.mjs');
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));

const cache = new Map();
function smooth(s) {
  if (cache.has(s)) return cache.get(s);
  const f = Float64Array.from(METHODS.logwin.fit(s.x, s.y, 196, 0.003));
  const top = Math.max(...f);
  const v = Float64Array.from(f, (q) => Math.log(q + 1e-6 * top));
  const out = { x0: s.x[0], f, v, end: s.x[0] + f.length - 1 };
  cache.set(s, out);
  return out;
}

// Shift d such that B(t) ~ A(t - d), i.e. B lags A by d. Pearson correlation over a common window, d in -30..30.
function xcorrShift(a, b, deriv) {
  const T0 = Math.max(a.x0, b.x0) + 30, T1 = Math.min(a.end, b.end) - 30;
  if (T1 - T0 < 120) return NaN;
  const series = (q) => {
    const arr = [];
    for (let t = T0 - 30; t <= T1 + 30; t++) arr.push(t);
    return (t) => (deriv ? q.v[t - q.x0] - q.v[t - 1 - q.x0] : q.v[t - q.x0]);
  };
  const gb = series(b), ga = series(a);
  const days = []; for (let t = T0; t <= T1; t++) days.push(t);
  const bv = days.map(gb);
  const mb = bv.reduce((p, q) => p + q, 0) / bv.length;
  const sb = Math.sqrt(bv.reduce((p, q) => p + (q - mb) ** 2, 0));
  let best = NaN, bestR = -Infinity;
  for (let d = -30; d <= 30; d++) {
    const av = days.map((t) => ga(t - d));
    const ma = av.reduce((p, q) => p + q, 0) / av.length;
    let num = 0, sa = 0;
    for (let i = 0; i < av.length; i++) { num += (bv[i] - mb) * (av[i] - ma); sa += (av[i] - ma) ** 2; }
    const r = num / (sb * Math.sqrt(sa) || 1);
    if (r > bestR) { bestR = r; best = d; }
  }
  return best;
}

// Shift from peak dates: median of (B peak - A peak) over one-to-one matches within 42 d, peaks inside the common window.
function peakShift(a, b) {
  const lo = Math.max(a.x0, b.x0) + 28, hi = Math.min(a.end, b.end) - 28;
  const pk = (q) => waves(q.f, q.x0, 2).map((w) => w.peak).filter((p) => p >= lo && p <= hi);
  const pa = pk(a), pb = pk(b);
  const diffs = match(pa, pb, 42).map(([i, j]) => pb[j] - pa[i]).sort((p, q) => p - q);
  if (!diffs.length) return NaN;
  const m = diffs.length >> 1;
  return diffs.length % 2 ? diffs[m] : (diffs[m - 1] + diffs[m]) / 2;
}

const rows = [];
for (const W of worlds) for (const s of W) {
  for (const k of s.peers) {
    const p = W[k];
    const B = smooth(s), Aq = smooth(p);
    // Realized shift: median of matched true peak differences (removes the per-wave lag jitter).
    const tp = (q) => q.truth.map((w) => w.peak);
    const td = match(tp(p), tp(s), 42).map(([i, j]) => s.truth[j].peak - p.truth[i].peak).sort((u, v) => u - v);
    const realized = td.length ? td[td.length >> 1] : NaN;
    rows.push({ truth: s.lag - p.lag, realized, level: xcorrShift(Aq, B, false), deriv: xcorrShift(Aq, B, true), peak: peakShift(Aq, B) });
  }
}

const stats = (name, key, sub = () => true, tk = 'truth') => {
  const R = rows.filter((r) => sub(r) && Number.isFinite(r[key]) && Number.isFinite(r[tk]));
  const n = R.length;
  if (n < 3) return { name, n };
  const e = R.map((r) => r[key] - r[tk]), t = R.map((r) => r[tk]);
  const mean = (v) => v.reduce((p, q) => p + q, 0) / v.length;
  const mt = mean(t), me = mean(e), mx = mean(R.map((r) => r[key]));
  const cov = R.reduce((p, r) => p + (r[tk] - mt) * (r[key] - mx), 0);
  const vt = R.reduce((p, r) => p + (r[tk] - mt) ** 2, 0), ve = R.reduce((p, r) => p + (r[key] - mx) ** 2, 0);
  return {
    name, n,
    rmse: +Math.sqrt(mean(e.map((q) => q * q))).toFixed(2),
    mae: +mean(e.map(Math.abs)).toFixed(2),
    bias: +me.toFixed(2),
    corr: +(cov / Math.sqrt(vt * ve)).toFixed(3),
    slope: +(cov / vt).toFixed(3),
    exactShare: +(e.filter((q) => Math.abs(q) < 0.5).length / n).toFixed(3),
  };
};
const both = (r) => Number.isFinite(r.peak);
const out = {
  pairs: rows.length,
  truthSd: +Math.sqrt(rows.reduce((p, r) => p + r.truth ** 2, 0) / rows.length).toFixed(2),
  all: [stats('xcorr level', 'level'), stats('xcorr derivative', 'deriv'), stats('peak dates', 'peak')],
  sameSubset: [stats('xcorr level', 'level', both), stats('xcorr derivative', 'deriv', both), stats('peak dates', 'peak', both)],
  realizedTarget: [stats('xcorr level', 'level', () => true, 'realized'), stats('xcorr derivative', 'deriv', () => true, 'realized'), stats('peak dates', 'peak', () => true, 'realized')],
  realizedSd: +Math.sqrt(rows.filter((r) => Number.isFinite(r.realized)).reduce((p, r) => p + r.realized ** 2, 0) / rows.filter((r) => Number.isFinite(r.realized)).length).toFixed(2),
};
console.log(JSON.stringify(out, null, 1));
