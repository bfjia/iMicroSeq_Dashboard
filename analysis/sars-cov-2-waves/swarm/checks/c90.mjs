// Check 90: which date best locates a wave: peak, 50% onset, midpoint (of the 50% crossings), or centre of mass above half height.
// Method: reference fit METHODS.logwin.fit(x, y, 168, 0.03) on data.json (never gate.json), waves at FOLD, matched with judge() from world.mjs.
// Usage: node checks/c90.mjs [fold]
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { waves, METHODS } = await import(A + 'lib.mjs');
const { judge } = await import(A + '../sars-cov-2-waves/world.mjs');
const FOLD = Number(process.argv[2] || 1.5);
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));

// Centre of mass of the fitted curve above the half-height level, between the two 50% crossings.
const cmOf = (f, x0, w) => {
  const n = f.length, a = Math.max(0, Math.round(w.on50 - x0)), b = Math.min(n - 1, Math.round(w.off50 - x0));
  const H = (f[a] + f[b]) / 2;
  let sw = 0, st = 0;
  for (let i = a; i <= b; i++) { const v = Math.max(0, f[i] - H); sw += v; st += v * (x0 + i); }
  return sw > 0 ? st / sw : w.peak;
};

// Each series: list of { vsPeak: {peak, onset, mid, cm}, own: {peak, onset, mid} } for matched waves.
const series = [];
let nSeries = 0, nWaves = 0, nTruth = 0;
for (const W of worlds) for (const s of W) {
  nSeries++;
  const x = [...s.x], y = [...s.y];
  const f = METHODS.logwin.fit(x, y, 168, 0.03);
  const found = waves(f, x[0], FOLD);
  const R = judge(s, found);
  nTruth += R.n;
  const rows = [];
  for (const [t, w] of R.pairs) {
    nWaves++;
    const tMid = (t.on50 + t.off50) / 2;
    rows.push({
      vs: { peak: w.peak - t.peak, onset: w.on50 - t.peak, mid: w.mid - t.peak, cm: cmOf(f, x[0], w) - t.peak },
      own: { peak: w.peak - t.peak, onset: w.on50 - t.on50, mid: w.mid - tMid },
    });
  }
  series.push(rows);
}

const EST = ['peak', 'onset', 'mid', 'cm'];
const stat = (v) => {
  const a = v.map(Math.abs).sort((p, q) => p - q), n = v.length;
  const mean = (u) => u.reduce((p, q) => p + q, 0) / u.length;
  return {
    n, mae: +mean(a).toFixed(2), medAE: +a[Math.floor(n / 2)].toFixed(2), bias: +mean(v).toFixed(2),
    sd: +Math.sqrt(mean(v.map((q) => (q - mean(v)) ** 2))).toFixed(2), within7: +(a.filter((q) => q <= 7).length / n).toFixed(3),
  };
};
const pool = (idx, key, which) => idx.flatMap((k) => series[k].map((r) => r[key][which]).filter((v) => v !== undefined));

// Bootstrap over series (seeded LCG), 1000 resamples: 95% CI of MAE difference of each estimator minus peak.
let seed = 90;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const all = series.map((_, i) => i).filter((i) => series[i].length);
const maeOf = (idx, key, which) => { const v = pool(idx, key, which).map(Math.abs); return v.reduce((p, q) => p + q, 0) / v.length; };
const diffs = { onset: [], mid: [], cm: [] };
for (let b = 0; b < 1000; b++) {
  const idx = Array.from({ length: all.length }, () => all[Math.floor(rnd() * all.length)]);
  const base = maeOf(idx, 'vs', 'peak');
  for (const e of ['onset', 'mid', 'cm']) diffs[e].push(maeOf(idx, 'vs', e) - base);
}
const ci = (d) => { const s = [...d].sort((p, q) => p - q); return [+s[25].toFixed(2), +s[974].toFixed(2)]; };

const out = { fold: FOLD, series: nSeries, seriesWithPairs: all.length, truthWaves: nTruth, matchedWaves: nWaves, vsTruePeak: {}, ownTruth: {}, maeMinusPeakCI95: {} };
for (const e of EST) out.vsTruePeak[e] = stat(pool(all, 'vs', e));
for (const e of ['peak', 'onset', 'mid']) out.ownTruth[e] = stat(pool(all, 'own', e));
for (const e of ['onset', 'mid', 'cm']) out.maeMinusPeakCI95[e] = ci(diffs[e]);
console.log(JSON.stringify(out, null, 1));
