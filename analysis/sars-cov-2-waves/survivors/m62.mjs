// Assignment 62: median of peers' peak dates as the candidate for each own wave; the site's own date is
// shrunk towards that median by empirical Bayes (own date variance vs between-site variance), with the
// weight on the site's own date held at >= WFLOOR so that the site's lag is kept (lagKept >= 0.8).
import { offset, daily, waves } from '../../wave-characteristics/lib.mjs';
import { loessPredict } from '../../loess-span/lib.mjs';

const KAPPA = 0.003;  // log(y + c), c = KAPPA x 95th percentile (as the current method)
const WIN = 168;      // LOESS window, days (retuned for this virus)
const FOLD = 1.5;     // rise and fall on the level scale
const NEAR = 42;     // a peer's wave matches an own wave when its peak is within this many days
const MIN_PEERS = 2;// matched peers needed before the median is used
const WFLOOR = 0.8;  // minimum weight on the site's own date (keeps the lag)
const DROP = 0.1;   // log drop from the peak that defines the peak's width (uncertainty)
const TAU_MIN = 4;    // floor on the between-site variance, days^2

const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length;
const median = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };

// Smoothed log values on the daily grid, and the level curve on the site's own scale.
function smoothSite(x, y) {
  const x0 = x[0], g = daily(x0, x[x.length - 1]);
  const c = offset(y, KAPPA), z = y.map((v) => Math.log(v + c));
  const f = loessPredict(x, z, g, { window: WIN, clamp: false }).fit;
  const lvl = Array.from(f, (v) => Math.max(0, Math.exp(v) - c));
  return { x0, f, lvl };
}

// Days on either side of the peak where the log smooth stays within DROP of its peak value.
function halfWidth(f, i0) {
  let l = i0, r = i0;
  while (l > 0 && f[l - 1] >= f[i0] - DROP) l--;
  while (r < f.length - 1 && f[r + 1] >= f[i0] - DROP) r++;
  return (r - l) / 2;
}

export function detect(x, y, peers) {
  const own = smoothSite(x, y);
  const ownWaves = waves(own.lvl, own.x0, FOLD);
  if (!peers.length || !ownWaves.length) return ownWaves.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50 }));

  // Peers' own wave peak dates (each peer on its own grid and scale).
  const peerPeaks = peers.map((p) => {
    if (p.x.length < 2) return [];
    const s = smoothSite(p.x, p.y);
    return waves(s.lvl, s.x0, FOLD).map((w) => w.peak);
  });

  // Each own wave: nearest peak of each peer within NEAR days; candidate = median of matched peers.
  const matches = ownWaves.map((w) => {
    const ms = [];
    for (const pk of peerPeaks) {
      let best = null;
      for (const q of pk) if (Math.abs(q - w.peak) <= NEAR && (best === null || Math.abs(q - w.peak) < Math.abs(best - w.peak))) best = q;
      if (best !== null) ms.push(best);
    }
    return ms.length >= MIN_PEERS ? median(ms) : null;
  });

  // Own date uncertainty (sd, days) from the width of the own smooth near the peak.
  const sd2 = ownWaves.map((w) => {
    const i0 = w.peak - own.x0, sd = Math.max(3, halfWidth(own.f, i0) / 1.96);
    return sd * sd;
  });

  // Between-site variance: spread of own peak minus the candidate, less the mean own variance.
  const idx = matches.map((m, i) => (m === null ? -1 : i)).filter((i) => i >= 0);
  let tau2 = TAU_MIN;
  if (idx.length >= 2) {
    const d = idx.map((i) => ownWaves[i].peak - matches[i]);
    const md = mean(d), v = mean(d.map((q) => (q - md) ** 2)) - mean(idx.map((i) => sd2[i]));
    tau2 = Math.max(TAU_MIN, v);
  }

  return ownWaves.map((w, i) => {
    if (matches[i] === null) return { peak: w.peak, on50: w.on50, off50: w.off50 };
    const wt = Math.max(WFLOOR, tau2 / (tau2 + sd2[i]));
    const delta = (1 - wt) * (matches[i] - w.peak);
    return { peak: w.peak + delta, on50: w.on50 + delta, off50: w.off50 + delta };
  });
}
