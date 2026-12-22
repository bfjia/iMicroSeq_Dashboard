// Check 94: two overlapping waves 40, 55 or 70 days apart. What do CURRENT, RETUNED and SPLINE report?
// Own seeded simulation (not gate.json): asymmetric pulses on a base level, lognormal noise SD 0.6, 3% outliers,
// uneven sampling (1-7 day gaps, 5% chance of a 14-30 day gap). Only series whose noise-free curve has exactly
// two waves at fold 1.5 (both peaks within 5 d of the set) are kept. 'clean' = same curves with no noise or outliers.
import { METHODS, waves } from '../../../wave-characteristics/lib.mjs';
import { rng, gauss } from '../../../loess-span/lib.mjs';

const LN2 = Math.LN2, NKEEP = 40, TOL = 21;
const r = rng(94);
let NOISE = 1;
const pulse = (t, c, h, up, down) => (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c))));
const CANDS = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};

function trial(sep) {
  const x = [0];
  while (x.at(-1) < 540) x.push(x.at(-1) + (r() < 0.05 ? 14 + Math.floor(r() * 17) : 1 + Math.floor(r() * 7)));
  const c1 = 150 + 100 * r(), c2 = c1 + sep, h2 = 0.8 + 0.4 * r();
  const up = LN2 / (5 + 9 * r()), down = LN2 / (8 + 12 * r()), base = 0.05;
  const f = (t) => base + pulse(t, c1, 1, up, down) + pulse(t, c2, h2, up, down);
  const x0 = x[0], curve = Float64Array.from({ length: x.at(-1) - x0 + 1 }, (_, i) => f(x0 + i));
  const truth = waves(curve, x0, 1.5).map((w) => w.peak);
  if (truth.length !== 2 || Math.abs(truth[0] - c1) > 5 || Math.abs(truth[1] - c2) > 5) return null;
  const y = x.map((t) => {
    let v = f(t) * Math.exp(0.6 * NOISE * gauss(r));
    if (r() < 0.03 * NOISE) v *= Math.exp((r() < 0.5 ? -1 : 1) * 2);
    return v;
  });
  return { x, y, truth: [c1, c2], x0 };
}

const SEPS = [40, 55, 70];
const acc = {};
let rejects = 0;
for (const [nz, lab] of [[1, 'noisy'], [0, 'clean']]) {
  NOISE = nz;
  for (const sep of SEPS) {
    const trials = [];
    let tries = 0;
    while (trials.length < NKEEP && tries < 4000) {
      tries++;
      const t = trial(sep);
      if (t) trials.push(t); else rejects++;
    }
    for (const [name, c] of Object.entries(CANDS)) {
      const s = { n: 0, both: 0, one: 0, none: 0, extra: 0, err: [], tries };
      for (const t of trials) {
        const f = c.fit(t.x, t.y);
        if (f.length !== t.x.at(-1) - t.x0 + 1) throw new Error('length');
        const found = waves(f, t.x0, c.fold).map((w) => w.peak);
        const used = new Set();
        const match = t.truth.map((p) => {
          let best = -1;
          found.forEach((q, j) => { if (!used.has(j) && Math.abs(q - p) <= TOL && (best < 0 || Math.abs(q - p) < Math.abs(found[best] - p))) best = j; });
          if (best >= 0) used.add(best);
          return best;
        });
        const m = match.filter((j) => j >= 0).length;
        s.n++;
        if (m === 2) s.both++; else if (m === 1) s.one++; else s.none++;
        match.forEach((j, i) => { if (j >= 0) s.err.push(Math.abs(found[j] - t.truth[i])); });
        s.extra += found.filter((q, j) => !used.has(j) && t.truth.every((p) => Math.abs(q - p) > TOL)).length;
      }
      acc[`${lab} ${sep}d ${name}`] = s;
    }
  }
}
const mean = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN);
const out = Object.entries(acc).map(([k, s]) => ({
  case: k, n: s.n, bothFound: +(s.both / s.n).toFixed(2), oneFound: +(s.one / s.n).toFixed(2), noneFound: +(s.none / s.n).toFixed(2),
  falsePerSeries: +(s.extra / s.n).toFixed(2), meanAbsPeakErrDays: +mean(s.err).toFixed(1),
}));
console.log(JSON.stringify({ rejectedCurves: rejects, rows: out }, null, 1));
