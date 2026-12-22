// Check 78: score of CURRENT, RETUNED, SPLINE and the best LOESS window at noise SD 0.3, 0.6 and 0.9.
// Own seeded C1-style bench on the data part of the sites only (no gate, no test). Scoring as ../score.mjs (C1 set only).
const B = '../../../wave-characteristics/';
const { METHODS, waves, covered, daily } = await import(B + 'lib.mjs');
const { load, judge } = await import(B + '../sars-cov-2-waves/world.mjs');
const { rng, gauss } = await import('../../../loess-span/lib.mjs');
const { observe } = await import(B + 'sim.mjs');

const t0 = Date.now();
const D = load();
const sites = D.sites.filter((s) => D.part.get(s.id) === 'data');
const groups = Object.entries(Object.groupBy(sites, (s) => s.province)).sort();

// Same generator as ../sars-cov-2-waves/world.mjs (region, local) for set C1; copied because those helpers are not exported.
function region(a, b, r) {
  const u = (p, q) => p + (q - p) * r(), w = [];
  for (let c = a - u(0, 200); c < b + 100; c += u(60, 200)) w.push({ c, h: Math.exp(0.6 * gauss(r)), up: Math.LN2 / u(7, 28), down: Math.LN2 / u(10, 45) });
  return { w, base: u(0.03, 0.2) };
}
function local({ w, base }, lag, r) {
  const v = w.map((o) => ({ ...o, c: o.c + lag + 5 * gauss(r), h: o.h * Math.exp(0.3 * gauss(r)) })), b = base * Math.exp(0.3 * gauss(r));
  return (t) => v.reduce((s, { c, h, up, down }) => s + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), b);
}

// One bench per noise SD. Noise: observe() with sigma = SD, no non-detects (share 0), as in sim.mjs.
function bench(sd, seed) {
  const r = rng(seed), out = [];
  for (const [prov, list] of groups) {
    const R = region(Math.min(...list.map((s) => s.x[0])), Math.max(...list.map((s) => s.x.at(-1))), r);
    for (const s of list) {
      const lag = 5 * gauss(r), scale = Math.exp(gauss(r)), f = local(R, lag, r);
      const y = observe(s.x, f, { sigma: sd, share: 0 }, r).map((v) => v * scale);
      const curve = Float64Array.from(daily(s.x[0], s.x.at(-1)), f), ok = covered(s.x);
      const core = waves(curve, s.x[0], 1.5), two = waves(curve, s.x[0], 2).map((w) => w.peak);
      const grey = waves(curve, s.x[0], 1.2).map((w) => w.peak).filter((p) => !core.some((w) => Math.abs(w.peak - p) < 5));
      const truth = core.map((w) => ({ peak: w.peak, on50: w.on50, off50: w.off50, dur: w.dur, ok: ok(w.peak), deep: two.some((p) => Math.abs(p - w.peak) < 5) }));
      out.push({ set: 'C1', site: s.id, x: s.x, y, lag, grey, truth });
    }
  }
  return out;
}

const WINDOWS = [84, 112, 140, 168, 196, 224];
const fitsOf = (s) => {
  const x = [...s.x], y = [...s.y];
  return {
    cur: METHODS.logwin.fit(x, y, 196, 0.003),
    spl: METHODS.shared.fit(x, y, -2.5, 0.1),
    win: Object.fromEntries(WINDOWS.map((w) => [w, METHODS.logwin.fit(x, y, w, 0.03)])),
  };
};

const rows = [];
for (const sd of [0.3, 0.6, 0.9]) {
  const W = bench(sd, 78000 + Math.round(sd * 100) + 1000 * Number(process.argv[2] || 0));
  const acc = {}; // name -> {cost, n, miss, extra}
  const add = (name, f, P, s, R) => { const a = (acc[name] ??= { cost: 0, n: 0, miss: 0, extra: 0 }); a.cost += R.cost; a.n += R.n; a.miss += R.miss; a.extra += R.extra; };
  for (const s of W) {
    const F = fitsOf(s);
    const cand = [
      ['CURRENT', F.cur, 2], ['RETUNED', F.win[168], 1.5], ['SPLINE', F.spl, 1.75],
      ...WINDOWS.map((w) => [`LOESS${w}_k0.03_P1.5`, F.win[w], 1.5]),
    ];
    for (const [name, f, P] of cand) {
      const found = waves(f, s.x[0], P);
      add(name, f, P, s, judge(s, found));
    }
  }
  const score = (name) => +(acc[name].cost / acc[name].n).toFixed(2);
  const wins = WINDOWS.map((w) => [w, score(`LOESS${w}_k0.03_P1.5`)]).sort((p, q) => p[1] - q[1]);
  rows.push({
    sd, sites: W.length, waves: acc.CURRENT.n,
    CURRENT: score('CURRENT'), RETUNED: score('RETUNED'), SPLINE: score('SPLINE'),
    windows: Object.fromEntries(wins), bestWindow: wins[0][0], bestWindowScore: wins[0][1],
    sensCURRENT: +(1 - acc.CURRENT.miss / acc.CURRENT.n).toFixed(3), sensSPLINE: +(1 - acc.SPLINE.miss / acc.SPLINE.n).toFixed(3),
  });
}
for (const r of rows) console.log(JSON.stringify(r));
console.log(JSON.stringify({ seconds: +((Date.now() - t0) / 1000).toFixed(1) }));
