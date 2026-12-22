// Check 89: does a 2-fold height difference between sites shift detected peak dates or wave counts?
// Each series is fitted twice per method: as observed, and with y multiplied by 2 (a seeded random half of
// the sites is doubled, the rest kept). Same truth, same sampling dates. Methods: CURRENT, RETUNED, SPLINE.
// Usage: node checks/c89.mjs [maxWorlds]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const A = '../../../wave-characteristics/';
const { METHODS, waves, match } = await import(A + 'lib.mjs');
const here = dirname(fileURLToPath(import.meta.url)), root = join(here, '..');
const worlds = JSON.parse(readFileSync(join(root, 'data.json'), 'utf8'));
const maxW = Number(process.argv[2] || 1);

const M = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};

// seeded LCG so the doubling pattern is reproducible
let seed = 89;
const coin = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 2 ** 32) < 0.5;

const t0 = Date.now();
const out = Object.fromEntries(Object.keys(M).map((k) => [k, { sites: 0, doubled: 0, nBase: 0, nScaled: 0, countChanged: 0, matchedPairs: 0, maxShift: 0, sumShift: 0, unmatched: 0 }]));
let series = 0;
for (const W of worlds.slice(0, maxW)) for (const s of W) {
  series++;
  const double = coin();
  const ys = double ? s.y.map((v) => 2 * v) : s.y;
  for (const [name, m] of Object.entries(M)) {
    const a = out[name];
    const fA = m.fit([...s.x], [...s.y]), fB = m.fit([...s.x], [...ys]);
    const x0 = s.x[0];
    const wA = waves(fA, x0, m.fold), wB = waves(fB, x0, m.fold);
    a.sites++; if (double) a.doubled++;
    a.nBase += wA.length; a.nScaled += wB.length;
    if (wA.length !== wB.length) a.countChanged++;
    const pa = wA.map((w) => w.peak), pb = wB.map((w) => w.peak);
    for (const [i, j] of match(pa, pb, 42)) {
      const d = Math.abs(pa[i] - pb[j]);
      a.matchedPairs++; a.sumShift += d; a.maxShift = Math.max(a.maxShift, d);
    }
    a.unmatched += (pa.length - match(pa, pb, 42).length) + (pb.length - match(pa, pb, 42).length);
  }
}
for (const [k, a] of Object.entries(out)) {
  console.log(JSON.stringify({ method: k, series, doubledSites: a.doubled, wavesBase: a.nBase, wavesScaled: a.nScaled,
    seriesWithCountChange: a.countChanged, matchedPeakPairs: a.matchedPairs,
    meanAbsPeakShiftDays: a.matchedPairs ? +(a.sumShift / a.matchedPairs).toFixed(4) : null,
    maxAbsPeakShiftDays: +a.maxShift.toFixed(4), unmatchedWaves: a.unmatched }));
}
console.log(JSON.stringify({ seconds: +((Date.now() - t0) / 1000).toFixed(1), worldsUsed: Math.min(maxW, worlds.length), worldsTotal: worlds.length }));
