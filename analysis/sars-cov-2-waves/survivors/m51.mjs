// Assignment 51: regional curve. Standardise the log values of the site and its peers, smooth them together,
// take the waves from the regional curve (converted to the site's own level), then date each wave in the
// site's own smooth (nearest local maximum within 28 days). Shift the site's own lag through the dating.
import { offset, daily, waves } from '../../wave-characteristics/lib.mjs';
import { loessPredict } from '../../loess-span/lib.mjs';

const KAPPA = 0.003;  // log(y + c), c = KAPPA x 95th percentile (as the current method)
const WIN = 168;      // LOESS window, days (retuned for this virus)
const FOLD = 1.5;     // rise and fall on the level scale
const SHIFT = 28;     // dating window, days either side of the regional peak

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const sdOf = (v, m) => Math.sqrt(mean(v.map((q) => (q - m) ** 2))) || 1;

// Log values of one site, with the offset used for the level conversion.
function logOf(y) {
  const c = offset(y, KAPPA);
  return { c, z: y.map((v) => Math.log(v + c)) };
}

// Regional standardised curve on the daily grid g: each site's log values standardised by its own mean and SD,
// samples on the same day averaged across sites, then one LOESS on the pooled points.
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

// Local maxima of a daily series, as day numbers.
function localMaxima(f, x0) {
  const out = [];
  for (let i = 1; i < f.length - 1; i++) if (f[i] > f[i - 1] && f[i] >= f[i + 1]) out.push(x0 + i);
  return out;
}

export function detect(x, y, peers) {
  const x0 = x[0], g = daily(x0, x[x.length - 1]);
  const own = logOf(y), zOwn = own.z, mOwn = mean(zOwn), sdO = sdOf(zOwn, mOwn);
  // The site's own smooth on the log scale (same window, same transform).
  const ownLog = loessPredict(x, zOwn, g, { window: WIN, clamp: false }).fit;

  // No peers: waves from the site's own level curve.
  if (!peers.length) {
    const lvl = Array.from(ownLog, (v) => Math.max(0, Math.exp(v) - own.c));
    return waves(lvl, x0, FOLD).map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));
  }

  // Regional curve in the site's own level units: level = exp(R sd + m) - c.
  const sites = [{ x, y }, ...peers.map((p) => ({ x: p.x, y: p.y }))];
  const R = regionalCurve(sites, g);
  const regLvl = Array.from(R, (r) => Math.max(0, Math.exp(r * sdO + mOwn) - own.c));
  const regWaves = waves(regLvl, x0, FOLD);

  // Date each regional wave in the site's own smooth: nearest local maximum within SHIFT days.
  const maxima = localMaxima(ownLog, x0);
  return regWaves.map((w) => {
    let best = null;
    for (const m of maxima) {
      const d = Math.abs(m - w.peak);
      if (d <= SHIFT && (best === null || d < Math.abs(best - w.peak))) best = m;
    }
    if (best === null) {
      // No own maximum in the window: the largest value of the own smooth within the window.
      let bi = -1;
      for (let d = -SHIFT; d <= SHIFT; d++) {
        const i = w.peak - x0 + d;
        if (i < 0 || i >= ownLog.length) continue;
        if (bi < 0 || ownLog[i] > ownLog[bi]) bi = i;
      }
      best = bi >= 0 ? x0 + bi : w.peak;
    }
    const shift = best - w.peak;
    return { peak: best, on50: w.on50 + shift, off50: w.off50 + shift };
  });
}
