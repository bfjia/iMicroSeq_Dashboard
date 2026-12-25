// Development of the Bayesian models, on simulated series used for nothing else (stream "dev").
// Usage: node analysis/bayes-panel/dev.mjs 'grow,days=25,corr=14;spline;both,fold=2.5' [every nth series] [replicates]
import { fork } from 'node:child_process';
import { METHODS, waves, compare, covered } from '../wave-characteristics/lib.mjs';
import { load, simulated, noiseOnly, STREAM } from './make.mjs';
import { grow, spline, peaksOf, agree } from './bayes.mjs';

const N = 20, P = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7], sum = (a) => a.reduce((p, q) => p + q, 0);
const read = (t) => t.split(';').map((s) => { const [m, ...o] = s.split(','); return [s, m, Object.fromEntries(o.map((v) => { const [k, n] = v.split('='); return [k, Number(n)]; }))]; }); // options as name=number
const SETS = ['O1', 'W1', 'W2', 'W3'];
if (process.argv[2] === '--dev-child') {
  const [list, nth, reps, k] = [read(process.argv[3]), +process.argv[4], +process.argv[5], +process.argv[6]], L = load(), out = {};
  const put = (n, set, c, W) => { const a = ((out[n] ??= {})[set] ??= [0, 0, 0, 0]); a[0] += c.cost; a[1] += c.n; a[2] += c.miss; a[3] += c.extra; };
  L.S.forEach((s, i) => {
    if (i % nth || (i / nth) % N !== k) return;
    const T = [...simulated(L, i, STREAM.dev, reps, SETS), { set: 'none', x: s.x, y: noiseOnly(L.D, L.D.sites.indexOf(s), STREAM.dev), truth: [] }];
    for (const [q, o] of T.entries()) {
      const ok = covered(o.x);
      for (const [n, a] of [['reml', ['reml', 3, 0.02]], ['loess', ['logwin', 196, 0.003]]]) put(n, o.set, compare(o.truth, waves(METHODS[a[0]].fit(o.x, o.y, a[1], a[2]), o.x[0], 2), ok));
      for (const [n, m, opt] of list) { const t = performance.now(), one = (g) => peaksOf(g(o.x, o.y, { ...opt, seed: q + 1 }), opt.fold ?? 2), W = m === 'both' ? [...one(grow), ...one(spline)] : one(m === 'grow' ? grow : spline); for (const p of P) put(`${n} p${p}`, o.set, compare(o.truth, agree(W, p), ok)); (out.time ??= {})[n] = [((out.time[n]?.[0]) || 0) + performance.now() - t, (out.time[n]?.[1] || 0) + 1]; }
    }
  });
  process.send(out, () => process.disconnect());
} else {
  const R = await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok) => fork(import.meta.filename, ['--dev-child', process.argv[2], process.argv[3] || 4, process.argv[4] || 2, k]).on('message', ok))));
  const all = {}, time = {};
  for (const { time: t, ...r } of R) { for (const [n, [a, b]] of Object.entries(t || {})) { time[n] ??= [0, 0]; time[n][0] += a; time[n][1] += b; } for (const [n, o] of Object.entries(r)) for (const [set, v] of Object.entries(o)) { const a = ((all[n] ??= {})[set] ??= [0, 0, 0, 0]); v.forEach((u, j) => { a[j] += u; }); } }
  const e = (o, sets) => sum(sets.map((q) => o[q][0] / o[q][1])) / sets.length;
  console.table(Object.fromEntries(Object.entries(all).map(([n, o]) => { const O = ['O1', 'O2', 'O3'], C = ['W2', 'W3'], a = e(o, O), b = e(o, C); return [n, { mean: +((a + b) / 2).toFixed(2), ordinary: +a.toFixed(2), close: +b.toFixed(2), ...Object.fromEntries(['O1', 'O2', 'O3', 'W1', 'W2', 'W3'].map((q) => [q, `${(o[q][0] / o[q][1]).toFixed(1)} ${Math.round(100 * (1 - o[q][2] / o[q][1]))}/${Math.round((100 * (o[q][1] - o[q][2])) / (o[q][1] - o[q][2] + o[q][3]))}`])), noise: o.none[3] }]; })));
  console.log('ms per series', Object.fromEntries(Object.entries(time).map(([n, [a, b]]) => [n, Math.round(a / b)])));
}
