// m68: Poisson-like voting of growth-rate signs across the region, site-specific dating.
// 1. Each series (site and peers) gets a 168-day LOESS on the log scale.
// 2. Each series votes +1 (rising), -1 (falling) or 0 (flat) per day from the slope over +-7 days.
// 3. The regional net vote (rising minus falling, share of voting series) is smoothed over 14 days.
//    A regional wave is a sign change from rising to falling with a sustained lead on both sides.
// 4. The site dates each regional wave on its own smooth: nearest own peak within 42 days.
//    Own peaks need prominence 1.5, or 1.2 when the regional vote is strong.
import { METHODS, waves, offset } from '../../wave-characteristics/lib.mjs';

const WIN = 168, KAPPA = 0.03, HALF = 7, EPS = 0.003;
const SMOOTH_T = 7, SUST = 21, THR = 0.25, STRONG = 0.5, CUT = 42, MIN_SHARE = 1 / 3;
const FOLD_LO = 1.2, FOLD_HI = 1.5, MIN_N = 20;

function smooth(x, y) {
  const f = METHODS.logwin.fit(x, y, WIN, KAPPA), c = offset(y, KAPPA);
  const lf = Float64Array.from(f, (v) => Math.log(v + c));
  return { x0: x[0], f, lf };
}

// Adds one series' daily growth-rate votes to the regional calendar (index 0 = gmin).
function vote(s, sum, cnt, gmin) {
  const { x0, lf } = s, n = lf.length;
  for (let t = HALF; t < n - HALF; t++) {
    const g = (lf[t + HALF] - lf[t - HALF]) / (2 * HALF);
    const v = g > EPS ? 1 : g < -EPS ? -1 : 0, k = x0 + t - gmin;
    sum[k] += v; cnt[k] += 1;
  }
}

// Mean of the defined values of a calendar array between lo and hi (inclusive); NaN if none.
function avg(a, lo, hi) {
  let s = 0, n = 0;
  for (let j = Math.max(0, lo); j <= Math.min(a.length - 1, hi); j++) if (!Number.isNaN(a[j])) { s += a[j]; n++; }
  return n ? s / n : NaN;
}

export function detect(x, y, peers) {
  const series = [{ x, y }, ...peers.filter((p) => p.x.length >= MIN_N)];
  if (x.length < MIN_N) return [];
  const sm = series.map((s) => smooth(s.x, s.y));
  const gmin = Math.min(...sm.map((s) => s.x0)), gmax = Math.max(...sm.map((s) => s.x0 + s.lf.length - 1));
  const L = gmax - gmin + 1, sum = new Float64Array(L), cnt = new Int32Array(L);
  for (const s of sm) vote(s, sum, cnt, gmin);

  // Regional net vote per day, then a centred 14-day mean over the days that have votes.
  const need = Math.max(1, Math.ceil(sm.length * MIN_SHARE));
  const T = Float64Array.from({ length: L }, (_, k) => (cnt[k] >= need ? sum[k] / cnt[k] : NaN));
  const Ts = Float64Array.from({ length: L }, (_, k) => avg(T, k - SMOOTH_T, k + SMOOTH_T));

  // Regional turns: sign change from rising to falling with a sustained lead on both sides.
  let turns = [];
  for (let k = 1; k < L; k++) {
    if (!(Ts[k - 1] > 0 && Ts[k] <= 0)) continue;
    const pre = avg(Ts, k - SUST, k - 1), post = avg(Ts, k + 1, k + SUST);
    if (pre >= THR && post <= -THR) turns.push({ day: gmin + k, pre, post, score: pre - post });
  }
  const merged = [];
  for (const t of turns) {
    const last = merged.at(-1);
    if (last && t.day - last.day <= CUT) { if (t.score > last.score) merged[merged.length - 1] = t; }
    else merged.push(t);
  }

  // Site-specific dating on the site's own linear-scale smooth.
  const own = sm[0], P12 = waves(own.f, own.x0, FOLD_LO);
  const P15 = new Set(waves(own.f, own.x0, FOLD_HI).map((w) => w.peak));
  const out = new Map();
  for (const t of merged) {
    let best = null;
    for (const w of P12) if (Math.abs(w.peak - t.day) <= CUT && (!best || Math.abs(w.peak - t.day) < Math.abs(best.peak - t.day))) best = w;
    if (!best) continue;
    const strong = t.pre >= STRONG && t.post <= -STRONG;
    if (!(P15.has(best.peak) || strong)) continue;
    out.set(best.peak, { peak: best.peak, on50: best.on50, off50: best.off50 });
  }
  return [...out.values()].sort((a, b) => a.peak - b.peak);
}
