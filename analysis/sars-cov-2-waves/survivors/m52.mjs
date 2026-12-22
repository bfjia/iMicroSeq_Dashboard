// m52: as 51 (regional curve from standardised log values of site and peers), but each regional wave is dated in
// the site's own samples by local cross-correlation against the regional curve (shift of -28..28 days, window +-42 days).
import { METHODS, waves, offset } from '../../wave-characteristics/lib.mjs';
import { loessPredict } from '../../loess-span/lib.mjs';

const WIN = 168, FOLD = 1.65, KAPPA = 0.1, HALF = 112, SHIFT = 14, MIN_N = 5;

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;

function logStd(y) {
  const c = offset(y, KAPPA);
  const L = y.map((v) => Math.log(v + c));
  const m = mean(L);
  const sd = Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, L.length - 1)) || 1;
  return { c, m, sd, Z: L.map((v) => (v - m) / sd) };
}

// Pearson correlation of a with b (same length).
function corr(a, b) {
  const ma = mean(a), mb = mean(b);
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < a.length; i++) {
    const da = a[i] - ma, db = b[i] - mb;
    sab += da * db; saa += da * da; sbb += db * db;
  }
  return sab / Math.sqrt(saa * sbb + 1e-300);
}

// Shift (days) of the site's own samples around one regional wave, against the regional curve.
// A site wave lagging the region by s days has value at t equal to the regional value at t - s.
function shiftOf(w, x, own, Rc) {
  const ids = [];
  for (let i = 0; i < x.length; i++) if (x[i] >= w.peak - HALF && x[i] <= w.peak + HALF) ids.push(i);
  if (ids.length < MIN_N) return 0;
  const zs = ids.map((i) => own.Z[i]), zm = mean(zs);
  const e = zs.map((v) => v - zm);
  let best = 0, bestR = -Infinity;
  for (let s = -SHIFT; s <= SHIFT; s++) {
    const r = ids.map((i) => Rc(x[i] - s));
    const c = corr(e, r);
    if (c > bestR + 1e-12 || (Math.abs(c - bestR) <= 1e-12 && Math.abs(s) < Math.abs(best))) { bestR = c; best = s; }
  }
  return best;
}

export function detect(x, y, peers) {
  const x0 = x[0], n = x[x.length - 1] - x0 + 1;
  const sets = [{ x, y }, ...peers];
  const std = sets.map((s) => logStd(s.y));
  // Pool standardised values of site and peers, sorted by day, then smooth once.
  const px = [], pz = [];
  sets.forEach((s, k) => { for (let i = 0; i < s.x.length; i++) { px.push(s.x[i]); pz.push(std[k].Z[i]); } });
  const order = px.map((_, i) => i).sort((a, b) => px[a] - px[b]);
  const sx = order.map((i) => px[i]), sz = order.map((i) => pz[i]);
  const grid = Array.from({ length: n }, (_, i) => x0 + i);
  const R = loessPredict(sx, sz, grid, { window: WIN, clamp: false }).fit;
  const Rc = (t) => R[Math.min(R.length - 1, Math.max(0, Math.round(t - x0)))];

  // Regional curve on the site's own scale, then waves by the fold rule.
  const own = std[0];
  const f = Float64Array.from(R, (v) => Math.max(0, Math.exp(own.m + own.sd * v) - own.c));
  const W = waves(f, x0, FOLD);

  return W.map((w) => {
    const s = shiftOf(w, x, own, Rc);
    return { peak: w.peak + s, on50: w.on50 + s, off50: w.off50 + s };
  });
}
