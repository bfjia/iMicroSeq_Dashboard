// Assignment 75: own neighbour method. Two sources of waves, one dating rule.
//  1. Regional waves: standardised log curve of site + peers (as 51), waves at fold 1.5 on the site's level scale.
//  2. Own waves: the site's own level curve at a stricter fold (2.0), kept only when no regional wave lies within
//     SHIFT days, so a wave seen by the site alone (peers silent) is not lost.
// Dating: every wave is dated at the nearest local maximum of the site's own log smooth within SHIFT days, so the
// site's own lag is kept. Regional waves with no own maximum nearby keep the regional date.
import { offset, daily, waves } from '../../wave-characteristics/lib.mjs';
import { loessPredict } from '../../loess-span/lib.mjs';

const KAPPA = 0.003;  // log(y + c), c = KAPPA x 95th percentile
const WIN = 168;      // LOESS window, days
const FOLD_REG = 1.35; // regional waves
const FOLD_OWN = 3.0; // own-only waves (stricter)
const SHIFT = 17;  // dating and matching window, days

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v, m) => Math.sqrt(mean(v.map((q) => (q - m) ** 2))) || 1;

function logOf(y) {
  const c = offset(y, KAPPA);
  return { c, z: y.map((v) => Math.log(v + c)) };
}

// Regional standardised curve on the daily grid g.
function regionalCurve(sites, g) {
  const byDay = new Map();
  for (const s of sites) {
    const { z } = logOf(s.y), m = mean(z), sd = sdOf(z, m);
    s.x.forEach((d, i) => {
      const e = byDay.get(d) ?? [0, 0];
      e[0] += (z[i] - m) / sd; e[1] += 1; byDay.set(d, e);
    });
  }
  const xs = [...byDay.keys()].sort((a, b) => a - b);
  const zs = xs.map((d) => byDay.get(d)[0] / byDay.get(d)[1]);
  return loessPredict(xs, zs, g, { window: WIN, clamp: false }).fit;
}

function localMaxima(f, x0) {
  const out = [];
  for (let i = 1; i < f.length - 1; i++) if (f[i] > f[i - 1] && f[i] >= f[i + 1]) out.push(x0 + i);
  return out;
}

export function detect(x, y, peers) {
  const x0 = x[0], g = daily(x0, x[x.length - 1]);
  const own = logOf(y), zOwn = own.z, mOwn = mean(zOwn), sdO = sdOf(zOwn, mOwn);
  const ownLog = loessPredict(x, zOwn, g, { window: WIN, clamp: false }).fit;
  const ownLvl = Array.from(ownLog, (v) => Math.max(0, Math.exp(v) - own.c));
  const ownWaves = waves(ownLvl, x0, FOLD_OWN).map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));

  let regWaves = [];
  if (peers.length) {
    const sites = [{ x, y }, ...peers.map((p) => ({ x: p.x, y: p.y }))];
    const R = regionalCurve(sites, g);
    const regLvl = Array.from(R, (r) => Math.max(0, Math.exp(r * sdO + mOwn) - own.c));
    regWaves = waves(regLvl, x0, FOLD_REG).map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50, src: 'reg' }));
  }

  const maxima = localMaxima(ownLog, x0);
  const nearestMax = (p) => {
    let best = null;
    for (const m of maxima) {
      const d = Math.abs(m - p);
      if (d <= SHIFT && (best === null || d < Math.abs(best - p))) best = m;
    }
    if (best !== null) return best;
    let bi = -1;
    for (let d = -SHIFT; d <= SHIFT; d++) {
      const i = p - x0 + d;
      if (i < 0 || i >= ownLog.length) continue;
      if (bi < 0 || ownLog[i] > ownLog[bi]) bi = i;
    }
    return bi >= 0 ? x0 + bi : p;
  };

  const out = regWaves.map((w) => {
    const best = nearestMax(w.peak), shift = best - w.peak;
    return { peak: best, on50: w.on50 + shift, off50: w.off50 + shift };
  });
  // Own-only waves: keep when no regional wave is within SHIFT days.
  for (const w of ownWaves) {
    if (out.some((r) => Math.abs(r.peak - w.peak) <= SHIFT)) continue;
    out.push(w);
  }
  return out.sort((a, b) => a.peak - b.peak);
}
