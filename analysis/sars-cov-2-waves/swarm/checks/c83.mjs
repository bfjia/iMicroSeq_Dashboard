// c83: score of CURRENT, RETUNED and SPLINE on records of 1, 2 and 4 years (cropped from data.json), and the best LOESS window.
// Cropping: each series is cut to the first N days from its first sample; truth waves, grey waves and coverage are recomputed for the cut.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { METHODS, waves, covered } = await import(A + 'lib.mjs');
const { judge, SETS } = await import(A + '../sars-cov-2-waves/world.mjs');
const t0 = Date.now();
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const RECORDS = [['full', null], ['1y', 365], ['2y', 730], ['4y', 1460]];
const WIN = [84, 112, 140, 168, 196, 224, 252, 280];
const FOLD_SWEEP = 1.5;
const CANDS = {
  CURRENT: { fold: 2, fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003) },
  RETUNED: { fold: 1.5, fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03) },
  SPLINE: { fold: 1.75, fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1) },
};
for (const w of WIN) CANDS[`WIN${w}`] = { fold: FOLD_SWEEP, fit: (x, y) => METHODS.logwin.fit(x, y, w, 0.03) };

// Cut one series to its first `days` days (null: keep all). Returns a series in the shape judge() expects, or null if too short.
function crop(s, days) {
  if (days === null) return s;
  const x0 = s.x[0], end = x0 + days - 1;
  if (s.x.at(-1) < end) return null;
  const idx = s.x.map((t, i) => i).filter((i) => s.x[i] <= end);
  const x = idx.map((i) => s.x[i]), y = idx.map((i) => s.y[i]);
  if (x.length < 60) return null;
  const ok = covered(x);
  const truth = s.truth.filter((w) => w.peak >= x0 && w.peak <= end).map((w) => ({ ...w, ok: ok(w.peak) }));
  const grey = s.grey.filter((p) => p >= x0 && p <= end);
  return { set: s.set, x, y, truth, grey };
}

const acc = {}; // acc[record][cand] = { sets: {C1: [cost, n]}, n, miss, extra, series }
const seriesCount = {};
for (const [rec, days] of RECORDS) {
  acc[rec] = {}; seriesCount[rec] = 0;
  for (const name of Object.keys(CANDS)) acc[rec][name] = { sets: Object.fromEntries(SETS.map((s) => [s, [0, 0]])), n: 0, miss: 0, extra: 0, series: 0 };
}

for (const W of worlds) for (const raw of W) {
  for (const [rec, days] of RECORDS) {
    const s = crop(raw, days);
    if (!s) continue;
    seriesCount[rec]++;
    const m = s.x.at(-1) - s.x[0] + 1;
    for (const [name, c] of Object.entries(CANDS)) {
      const f = c.fit(s.x, s.y);
      if (f.length !== m) throw new Error(`${name}: fit returned ${f.length} values, expected ${m}`);
      const R = judge(s, waves(f, s.x[0], c.fold));
      const a = acc[rec][name];
      a.sets[s.set][0] += R.cost; a.sets[s.set][1] += R.n;
      a.n += R.n; a.miss += R.miss; a.extra += R.extra; a.series++;
    }
  }
}

const mean = (v) => v.reduce((p, q) => p + q, 0) / v.length;
const score = (a) => {
  const per = SETS.filter((s) => a.sets[s][1] > 0).map((s) => a.sets[s][0] / a.sets[s][1]);
  return per.length ? mean(per) : NaN;
};
const q = (v) => Number(v.toFixed(2));
const out = {};
for (const [rec] of RECORDS) {
  const row = { series: seriesCount[rec] };
  for (const name of ['CURRENT', 'RETUNED', 'SPLINE']) row[name] = q(score(acc[rec][name]));
  const sweep = WIN.map((w) => ({ w, s: score(acc[rec][`WIN${w}`]) }));
  const best = sweep.reduce((b, v) => (v.s < b.s ? v : b));
  row.bestWindow = best.w;
  row.bestWindowScore = q(best.s);
  row.sweep = Object.fromEntries(sweep.map((v) => [v.w, q(v.s)]));
  row.truthWaves = Object.fromEntries(['CURRENT'].map((n) => [n, acc[rec][n].n]));
  row.miss = acc[rec].RETUNED.miss; row.extra = acc[rec].RETUNED.extra;
  out[rec] = row;
}
console.log(JSON.stringify({ folds: { CURRENT: 2, RETUNED: 1.5, SPLINE: 1.75, sweep: FOLD_SWEEP }, out, seconds: q((Date.now() - t0) / 1000) }, null, 1));
