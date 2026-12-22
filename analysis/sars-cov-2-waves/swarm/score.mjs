// Usage: node score.mjs <candidate.mjs> [data|gate]
// Candidate exports ONE of:
//   fit(x, y, peers)    -> smoothed values, one per DAY from x[0] to x[x.length-1] (scale of y). Folds 1.2-3 are tried for you.
//   detect(x, y, peers) -> [{ peak, on50, off50 }] (day numbers), if it finds waves itself
// x: sorted day numbers, uneven gaps; y: values >= 0; peers: [{ x, y }] up to 8 other sites of the same region (own units). Lower score is better.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const A = '../../wave-characteristics/';
const { waves } = await import(A + 'lib.mjs'), { judge, SETS, peersOf } = await import(A + '../sars-cov-2-waves/world.mjs');
const c = await import(pathToFileURL(resolve(process.argv[2]))), worlds = JSON.parse(readFileSync(new URL(`./${process.argv[3] || 'data'}.json`, import.meta.url)));
const Ps = c.P ? [c.P] : c.detect ? [0] : [1.2, 1.35, 1.5, 1.75, 2, 2.5, 3], t0 = Date.now();
const acc = Ps.map(() => ({ sets: Object.fromEntries(SETS.map((s) => [s, [0, 0]])), deepSets: Object.fromEntries(SETS.map((s) => [s, [0, 0]])), n: 0, miss: 0, extra: 0, df: 0, dn: 0, d: [], o: [], u: [], lag: [] }));
for (const W of worlds) for (const s of W) {
  const x = [...s.x], y = [...s.y], peers = peersOf(W, s);
  let found;
  if (c.detect) found = [c.detect(x, y, peers)];
  else {
    const f = c.fit(x, y, peers), m = s.x.at(-1) - s.x[0] + 1;
    if (f.length !== m) throw new Error(`fit returned ${f.length} values, expected ${m}`);
    for (const v of f) if (!Number.isFinite(v)) throw new Error('non-finite fitted value');
    found = Ps.map((p) => waves(f, s.x[0], p));
  }
  for (const w of found.flat()) if (![w.peak, w.on50, w.off50].every(Number.isFinite)) throw new Error('non-finite wave');
  Ps.forEach((_, i) => {
    const a = acc[i], R = judge(s, found[i]), Q = judge(s, found[i], true), e = R.pairs.map(([t, w]) => w.peak - t.peak);
    a.sets[s.set][0] += R.cost; a.sets[s.set][1] += R.n; a.deepSets[s.set][0] += Q.cost; a.deepSets[s.set][1] += Q.n;
    a.n += R.n; a.miss += R.miss; a.extra += R.extra; a.df += R.deepFound; a.dn += R.deepN; a.d.push(...e);
    for (const [t, w] of R.pairs) { a.o.push(w.on50 - t.on50); a.u.push(w.off50 - w.on50 - t.dur); }
    if (e.length) a.lag.push([s.lag, e.reduce((p, q) => p + q, 0) / e.length, e.length]);
  });
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length, sd = (v) => Math.sqrt(mean(v.map((q) => (q - mean(v)) ** 2))), q = (v) => Number(v.toFixed(2));
const S = (a, k = 'sets') => mean(SETS.map((s) => a[k][s][0] / a[k][s][1]));
// lagKept: 1 = a site's true lag passes through in full; 0 = it is erased (pulled to the neighbours' date).
const slope = (L) => { const w = L.reduce((p, v) => p + v[2], 0), mx = L.reduce((p, v) => p + v[0] * v[2], 0) / w, my = L.reduce((p, v) => p + v[1] * v[2], 0) / w; return 1 + L.reduce((p, v) => p + v[2] * (v[0] - mx) * (v[1] - my), 0) / L.reduce((p, v) => p + v[2] * (v[0] - mx) ** 2, 0); };
const i = acc.reduce((b, a, k) => (S(a) < S(acc[b]) ? k : b), 0), a = acc[i];
console.log(JSON.stringify({ score: q(S(a)), P: Ps[i], ...Object.fromEntries(SETS.map((s) => [s, q(a.sets[s][0] / a.sets[s][1])])), deepOnly: q(S(a, 'deepSets')), sens: q(1 - a.miss / a.n), sensDeep: q(a.df / a.dn), sensShallow: q((a.n - a.miss - a.df) / (a.n - a.dn)), ppv: q((a.n - a.miss) / (a.n - a.miss + a.extra)), peakBias: q(mean(a.d)), peakSd: q(sd(a.d)), onsetSd: q(sd(a.o)), durBias: q(mean(a.u)), lagKept: q(slope(a.lag)), seconds: q((Date.now() - t0) / 1000) }));
