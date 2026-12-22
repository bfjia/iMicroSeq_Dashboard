// m65: peers weighted by correlation with the site's own smooth.
// Own 168-day LOESS on log scale gives the reference curve. Each peer is standardised to the site's log scale,
// smoothed the same way, and weighted by its correlation with the site's smooth (only above R0).
// Peer samples are then pooled into one LOESS with the site's samples, with a total weight of ALPHA x site samples.
import { loessPredict } from '../../loess-span/lib.mjs';
import { offset, daily } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.03, WIN = 168, ALPHA = 0.55, R0 = 0.0, MIN_OVERLAP = 90;

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v) => {
  const m = mean(v);
  return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)) || 1;
};

function logSeries(x, y) {
  const c = offset(y, KAPPA);
  return { z: y.map((v) => Math.log(v + c)), c };
}

// LOESS on log scale, daily grid from the first to the last date of x.
function dailySmooth(x, z) {
  return loessPredict(x, z, daily(x[0], x[x.length - 1]), { window: WIN, clamp: false }).fit;
}

function pearson(a, b) {
  const ma = mean(a), mb = mean(b);
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - ma, db = b[i] - mb;
    sab += da * db; saa += da * da; sbb += db * db;
  }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
}

export function fit(x, y, peers) {
  const site = logSeries(x, y);
  const m0 = mean(site.z), s0 = sdOf(site.z);
  const grid = daily(x[0], x[x.length - 1]);
  const own = dailySmooth(x, site.z);

  // Peers: standardise to the site's log scale, smooth, weight by correlation with the site's smooth.
  const P = [];
  for (const p of peers) {
    if (p.x.length < 20) continue;
    const pl = logSeries(p.x, p.y);
    const mp = mean(pl.z), sp = sdOf(pl.z);
    const zs = pl.z.map((v) => m0 + (s0 * (v - mp)) / sp);
    const ps = dailySmooth(p.x, zs);
    const a = [], b = [];
    for (let d = 0; d < grid.length; d++) {
      const t = grid[d] - p.x[0];
      if (t >= 0 && t < ps.length) { a.push(own[d]); b.push(ps[t]); }
    }
    if (a.length < MIN_OVERLAP) continue;
    const r = pearson(a, b);
    const w = Math.max(0, (r - R0) / (1 - R0));
    if (w > 0) P.push({ x: p.x, z: zs, w });
  }

  // Pool: site samples at weight 1, peer samples at weights summing to ALPHA x site count (scaled down when weak).
  const sumW = P.reduce((s, q) => s + q.w, 0);
  const xs = [...x], zs = [...site.z], rw = x.map(() => 1);
  const scale = Math.min(1, sumW);
  for (const q of P) {
    const each = (ALPHA * x.length * scale * q.w) / sumW / q.x.length;
    for (let i = 0; i < q.x.length; i++) { xs.push(q.x[i]); zs.push(q.z[i]); rw.push(each); }
  }
  const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b] || a - b);
  const X = idx.map((i) => xs[i]), Z = idx.map((i) => zs[i]), R = idx.map((i) => rw[i]);
  const v = loessPredict(X, Z, grid, { window: WIN, rw: R, clamp: false }).fit;
  return Array.from(v, (u) => Math.max(0, Math.exp(Math.min(u, 700)) - site.c));
}







