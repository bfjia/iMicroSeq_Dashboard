// Check 85: share of waves found at base levels 1%, 10%, 40% of a wave height, by method.
// Truth: simulated waves (region-style asymmetric waves, own lag) over a constant base level, observed with lognormal
// noise (SD 0.6) at the sampling dates of data.json series (dates only; no values or truth used from data.json).
// Waves: true waves of at least 1.5-fold (world.mjs rules). Methods: CURRENT, RETUNED, SPLINE.
import { readFileSync } from 'node:fs';
import { rng, gauss } from '../../../loess-span/lib.mjs';

const A = '../../../wave-characteristics/';
const { METHODS, waves, covered, daily } = await import(A + 'lib.mjs');
const { judge } = await import(A + '../sars-cov-2-waves/world.mjs');
const { observe } = await import(A + 'sim.mjs');

const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const SERIES = 30, REPS = 2, BASES = [0.01, 0.1, 0.4], SEED = 85;
const series = worlds.flat().filter((s) => s.x.length >= 60 && s.x.at(-1) - s.x[0] >= 365).slice(0, SERIES);

const METHODSET = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};

// Region-style waves: 60-200 d apart, asymmetric, own lag (SD 5 d) and per-wave jitter (SD 5 d); base level = frac.
function makeTruth(x, frac, r) {
  const a = x[0], b = x.at(-1), u = (p, q) => p + (q - p) * r(), w = [];
  const lag = 5 * gauss(r);
  for (let c = a - u(0, 200); c < b + 100; c += u(60, 200)) {
    w.push({ c: c + lag + 5 * gauss(r), h: Math.exp(0.6 * gauss(r)), up: Math.LN2 / u(7, 28), down: Math.LN2 / u(10, 45) });
  }
  return (t) => w.reduce((v, { c, h, up, down }) => v + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), frac);
}

// Truth record as world.mjs builds it: core waves (>= 1.5-fold), grey (1.2- to 1.5-fold), deep (>= 2-fold).
function truthOf(x, truth) {
  const curve = Float64Array.from(daily(x[0], x.at(-1)), truth), ok = covered(x);
  const core = waves(curve, x[0], 1.5);
  const grey = waves(curve, x[0], 1.2).map((w) => w.peak).filter((p) => !core.some((w) => Math.abs(w.peak - p) < 5));
  const two = waves(curve, x[0], 2).map((w) => w.peak);
  return { x, grey, truth: core.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50, dur: w.dur, ok: ok(w.peak), deep: two.some((p) => Math.abs(p - w.peak) < 5) })) };
}

const out = {};
for (const frac of BASES) {
  const acc = Object.fromEntries(Object.keys(METHODSET).map((m) => [m, { cost: 0, n: 0, miss: 0, extra: 0, pairs: 0, series: 0 }]));
  let trueWaves = 0, sims = 0;
  for (let rep = 0; rep < REPS; rep++) {
    series.forEach((s, k) => {
      const r = rng(SEED + 1000 * rep + 10 * k + Math.round(frac * 1000));
      const x = [...s.x], truth = makeTruth(x, frac, r);
      const y = observe(x, truth, { sigma: 0.6, share: 0 }, r);
      const sample = { x, y, ...truthOf(x, truth) };
      sims++;
      trueWaves += sample.truth.filter((w) => w.ok).length;
      for (const [name, m] of Object.entries(METHODSET)) {
        const f = m.fit(x, y), found = waves(f, x[0], m.fold);
        const J = judge(sample, found), a = acc[name];
        a.cost += J.cost; a.n += J.n; a.miss += J.miss; a.extra += J.extra; a.pairs += J.pairs.length; a.series++;
      }
    });
  }
  out[`base_${frac}`] = {
    trueCoreWaves_ok: trueWaves, sims,
    methods: Object.fromEntries(Object.entries(acc).map(([name, a]) => [name, {
      n: a.n, share_found: Number((a.pairs / a.n).toFixed(3)), score_days_per_wave: Number((a.cost / a.n).toFixed(2)),
      false_per_series: Number((a.extra / a.series).toFixed(2)),
    }])),
  };
}
console.log(JSON.stringify(out, null, 1));
