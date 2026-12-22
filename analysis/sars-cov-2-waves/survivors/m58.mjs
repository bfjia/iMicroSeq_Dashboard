// Assignment 58: weighted LOESS on pooled standardised samples.
// Site and peers are each standardised on their own log scale (mean 0, SD 1 per series),
// pooled, and smoothed with one 168-day LOESS. Site samples have weight 1, peer samples PEER_W.
// The pooled fit is mapped back to the site's own log scale and exponentiated.
import { loessPredict } from '../../loess-span/lib.mjs';
import { offset, daily } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.03;   // log(y + c), c = KAPPA x 95th percentile (as the retuned reference)
const WINDOW = 168;   // days
const PEER_W = 0.08;   // weight of each peer sample relative to a site sample (0 = site only)

function logSeries(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const m = z.reduce((a, b) => a + b, 0) / z.length;
  const s = Math.sqrt(z.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, z.length - 1)) || 1;
  return { c, m, s, z: z.map((v) => (v - m) / s) };
}

export function fit(x, y, peers) {
  const own = logSeries(x, y);
  const rows = x.map((xi, i) => ({ x: xi, z: own.z[i], w: 1 }));
  for (const p of peers) {
    if (p.x.length < 10) continue;
    const q = logSeries(p.x, p.y);
    p.x.forEach((xi, i) => rows.push({ x: xi, z: q.z[i], w: PEER_W }));
  }
  rows.sort((a, b) => a.x - b.x);
  const px = rows.map((r) => r.x), pz = rows.map((r) => r.z), pw = rows.map((r) => r.w);
  const g = daily(x[0], x[x.length - 1]);
  const f = loessPredict(px, pz, g, { window: WINDOW, rw: pw, clamp: false }).fit;
  return Array.from(f, (v) => Math.max(0, Math.exp(Math.min(own.m + own.s * v, 700)) - own.c));
}
