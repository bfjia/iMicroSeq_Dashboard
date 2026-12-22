// Assignment 71: regional detection with peers only (the site itself is never in the regional curve),
// own dating within 35 days, own fold >= 1.15.
// 1. Regional curve from the peers alone: each peer's log values standardised by its own mean and SD,
//    pooled by day, one LOESS 168 on the pooled points. Converted to the site's level units.
// 2. Regional waves at fold 1.5 on that curve.
// 3. Own waves at fold 1.15 on the site's own LOESS 168 (log scale, same offset as the reference).
//    A regional wave is kept only if an own wave lies within 35 days of its peak; the own wave gives the dates.
import { offset, daily, waves } from '../../wave-characteristics/lib.mjs';
import { loessPredict } from '../../loess-span/lib.mjs';

const KAPPA = 0.003;   // log(y + c), c = KAPPA x 95th percentile (as the current method)
const WIN = 168;       // LOESS window, days
const REG_FOLD = 1.3;  // regional waves: rise and fall on the level scale
const OWN_FOLD = 1.15; // own check: rise and fall on the site's own level scale
const SPAN = 35;       // own wave must lie within this many days of the regional peak

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v, m) => Math.sqrt(mean(v.map((q) => (q - m) ** 2))) || 1;

function logOf(y) {
  const c = offset(y, KAPPA);
  return { c, z: y.map((v) => Math.log(v + c)) };
}

// Pooled standardised curve from the peers only, on the daily grid g.
function peerCurve(peers, g) {
  const byDay = new Map();
  for (const p of peers) {
    const { z } = logOf(p.y), m = mean(z), sd = sdOf(z, m);
    p.x.forEach((d, i) => {
      const e = byDay.get(d) ?? [0, 0];
      e[0] += (z[i] - m) / sd; e[1] += 1; byDay.set(d, e);
    });
  }
  const xs = [...byDay.keys()].sort((a, b) => a - b);
  const zs = xs.map((d) => byDay.get(d)[0] / byDay.get(d)[1]);
  return loessPredict(xs, zs, g, { window: WIN, clamp: false }).fit;
}

export function detect(x, y, peers) {
  const x0 = x[0], g = daily(x0, x[x.length - 1]);
  const own = logOf(y), mOwn = mean(own.z), sdO = sdOf(own.z, mOwn);
  const ownLog = loessPredict(x, own.z, g, { window: WIN, clamp: false }).fit;
  const ownLvl = Array.from(ownLog, (v) => Math.max(0, Math.exp(v) - own.c));

  // No peers: the site's own waves at the regional fold.
  if (!peers.length) return waves(ownLvl, x0, REG_FOLD).map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));

  const R = peerCurve(peers, g);
  const regLvl = Array.from(R, (r) => Math.max(0, Math.exp(r * sdO + mOwn) - own.c));
  const regWaves = waves(regLvl, x0, REG_FOLD);
  const ownWaves = waves(ownLvl, x0, OWN_FOLD);

  const out = [];
  for (const w of regWaves) {
    let best = null;
    for (const o of ownWaves) {
      const d = Math.abs(o.peak - w.peak);
      if (d <= SPAN && (best === null || d < Math.abs(best.peak - w.peak))) best = o;
    }
    if (best) out.push({ peak: best.peak, on50: best.on50, off50: best.off50 });
  }
  return out;
}
