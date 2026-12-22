// Check 77: share of true waves found, by spacing to the nearest other true wave of the same site.
// Data: ../data.json (the agents' half). Methods: CURRENT, RETUNED, SPLINE as in the assignment.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const A = '../../../wave-characteristics/';
const { METHODS, waves, match } = await import(A + 'lib.mjs');
const here = dirname(fileURLToPath(import.meta.url));
const worlds = JSON.parse(readFileSync(join(here, '..', 'data.json'), 'utf8'));
const CUT = 42;
const M = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};
const BINS = ['under75', '75to120', 'over120'];
const bin = (d) => (d < 75 ? 0 : d <= 120 ? 1 : 2);
const acc = Object.fromEntries(Object.keys(M).map((k) => [k, { hit: [0, 0, 0], n: [0, 0, 0] }]));
const nBin = [0, 0, 0], nWave = { total: 0, lone: 0, uncovered: 0 }, spAll = [];
const t0 = Date.now();
for (const W of worlds) for (const s of W) {
  const T = s.truth;
  if (!T.length) continue;
  const peaks = T.map((w) => w.peak);
  const sp = peaks.map((p, i) => Math.min(...peaks.filter((_, j) => j !== i).map((q) => Math.abs(q - p))));
  T.forEach((w, i) => {
    nWave.total++;
    if (!Number.isFinite(sp[i])) nWave.lone++; else spAll.push(sp[i]);
    if (!w.ok) { nWave.uncovered++; return; }
    nBin[bin(sp[i])]++;
  });
  for (const [k, m] of Object.entries(M)) {
    const f = m.fit(s.x, s.y);
    const found = waves(f, s.x[0], m.fold).map((w) => w.peak);
    const pairs = match(peaks, found, CUT);
    const matched = new Set(pairs.map((p) => p[0]));
    T.forEach((w, i) => {
      if (!w.ok) return;
      const b = bin(sp[i]);
      acc[k].n[b]++;
      if (matched.has(i)) acc[k].hit[b]++;
    });
  }
}
const sorted = [...spAll].sort((p, q) => p - q), qt = (p) => sorted[Math.floor(p * (sorted.length - 1))];
const out = { seconds: (Date.now() - t0) / 1000, waves: nWave, nByBin: Object.fromEntries(BINS.map((b, i) => [b, nBin[i]])), spacingQuantiles: { min: qt(0), p10: qt(0.1), p25: qt(0.25), median: qt(0.5), p75: qt(0.75), max: qt(1) } };
for (const [k, a] of Object.entries(acc)) {
  out[k] = Object.fromEntries(BINS.map((b, i) => [b, { found: a.hit[i], n: a.n[i], share: Number((a.hit[i] / a.n[i]).toFixed(3)) }]));
  out[k].all = { found: a.hit.reduce((p, q) => p + q, 0), n: a.n.reduce((p, q) => p + q, 0) };
}
console.log(JSON.stringify(out, null, 1));
