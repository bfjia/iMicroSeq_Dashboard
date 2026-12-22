// Check 84: waves twice as fast or half as fast. Which LOESS window is then best?
// Simulated single-site series at the real sampling dates of data.json (data part only, never gate.json).
// Wave rates are scaled by k (k = 2: twice as fast, k = 0.5: half as fast); wave spacing is divided by k.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { waves, METHODS, covered, daily } = await import(A + 'lib.mjs');
const { judge } = await import(A + '../sars-cov-2-waves/world.mjs');
const { observe, siteNoise } = await import(A + 'sim.mjs');
const { rng, gauss } = await import(new URL('../loess-span/lib.mjs', A).href);

const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const series = [...worlds[0], ...worlds[1]];
const WIN = [84, 112, 140, 168, 196, 224, 280];
const SPEEDS = [[1, 'control'], [2, 'twice as fast'], [0.5, 'half as fast']];

// Same generator as ../sars-cov-2-waves/world.mjs region() and local() without lags: rates times k, spacing divided by k.
function curve(a, b, k, r) {
  const u = (p, q) => p + (q - p) * r(), w = [];
  for (let c = a - u(0, 200) / k; c < b + 100; c += u(60, 200) / k) {
    w.push({ c, h: Math.exp(0.6 * gauss(r)), up: (k * Math.LN2) / u(7, 28), down: (k * Math.LN2) / u(10, 45) });
  }
  const base = u(0.03, 0.2);
  return (t) => w.reduce((s, { c, h, up, down }) => s + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), base);
}

const CONFIGS = [
  ...WIN.map((W) => ({ name: `LOESS log ${W} k0.03 fold1.5`, fit: (x, y) => METHODS.logwin.fit(x, y, W, 0.03), fold: 1.5 })),
  { name: 'CURRENT (196, 0.003, fold 2)', fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  { name: 'RETUNED (168, 0.03, fold 1.5)', fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  { name: 'SPLINE (shared -2.5, 0.1, fold 1.75)', fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
];

const t0 = Date.now();
const out = {};
for (const [si, [k, label]] of SPEEDS.entries()) {
  const acc = CONFIGS.map(() => ({ cost: 0, n: 0, miss: 0, extra: 0, deepFound: 0, deepN: 0 }));
  series.forEach((s, idx) => {
    const x = [...s.x], r = rng(84000 + 1000 * si + idx);
    const x0 = x[0], xl = x[x.length - 1];
    const f = curve(x0, xl, k, r);
    const y = observe(x, f, siteNoise({ x, y: s.y }), r);
    // Truth on the daily grid, as in ../sars-cov-2-waves/world.mjs world().
    const cur = Float64Array.from(daily(x0, xl), f), ok = covered(x);
    const core = waves(cur, x0, 1.5), two = waves(cur, x0, 2).map((w) => w.peak);
    const grey = waves(cur, x0, 1.2).map((w) => w.peak).filter((p) => !core.some((w) => Math.abs(w.peak - p) < 5));
    const truth = core.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50, dur: w.dur, ok: ok(w.peak), deep: two.some((p) => Math.abs(p - w.peak) < 5) }));
    const sc = { x, y, truth, grey, peers: [], lag: 0 };
    CONFIGS.forEach((c, i) => {
      const fh = c.fit(x, y);
      if (fh.length !== xl - x0 + 1) throw new Error('fit length');
      const found = waves(fh, x0, c.fold);
      const R = judge(sc, found), Q = judge(sc, found, true), a = acc[i];
      a.cost += R.cost; a.n += R.n; a.miss += R.miss; a.extra += R.extra; a.deepFound += R.deepFound; a.deepN += R.deepN;
      void Q;
    });
  });
  const rows = CONFIGS.map((c, i) => {
    const a = acc[i];
    return { name: c.name, score: Number((a.cost / a.n).toFixed(2)), n: a.n, miss: a.miss, extra: a.extra, sensDeep: a.deepN ? Number((a.deepFound / a.deepN).toFixed(3)) : null };
  });
  const win = rows.slice(0, WIN.length);
  const best = win.reduce((b, r) => (r.score < b.score ? r : b));
  out[label] = { series: series.length, bestWindow: best.name, bestScore: best.score, rows };
}
console.log(JSON.stringify({ seconds: Number(((Date.now() - t0) / 1000).toFixed(1)), out }, null, 1));
