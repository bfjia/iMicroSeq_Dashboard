// Development of the neighbour model on simulated regions (stream "dev").
// Usage: node analysis/bayes-panel/dev-regions.mjs [replicates] [share of waves not shared with neighbours] [weights]
import { fork } from 'node:child_process';
import { METHODS, waves } from '../wave-characteristics/lib.mjs';
import { judge } from '../sars-cov-2-waves/world.mjs';
import { load, regions, STREAM } from './make.mjs';
import { grow, spline, pool, peaksOf, agree, DT } from './bayes.mjs';

const N = 20, P = [0.3, 0.4, 0.5, 0.6, 0.7];
if (process.argv[2] === '--regions-child') {
  const [reps, own, k] = process.argv.slice(3, 6).map(Number), weights = process.argv[6].split(',').map(Number), L = load(), out = {};
  const put = (n, s, W) => { const j = judge(s, W, true), a = ((out[n] ??= {})[s.set] ??= [0, 0, 0, 0]); a[0] += j.cost; a[1] += j.n; a[2] += j.miss; a[3] += j.extra; };
  for (let rep = 0; rep < reps; rep++) {
    const W = regions(L, STREAM.dev, rep, own), half = W.findIndex((s) => s.set === 'C3');
    W.forEach((s, i) => { if (s.set === 'C3') s.peers = s.peers.map((p) => p + half); }); // indexes are per set
    const g = new Map(), first = (i) => { if (!g.has(i)) g.set(i, grow(W[i].x, W[i].y, { seed: i + 1 })); return g.get(i); };
    [...Map.groupBy(W.map((s, i) => i), (i) => `${W[i].set}|${W[i].region}`).values()].flatMap((l) => l.length > 24 ? [l.slice(0, 24), l.slice(24)] : [l]).forEach((list, q) => {
      if ((q + rep) % N !== k) return;
      for (const i of list.filter((_, j) => j % 2 === 0)) {
        const s = W[i], T = Math.floor((s.x.at(-1) - s.x[0]) / DT) + 2, slopes = pool(s.peers.map((p) => first(p).slopes), s.x[0], T), sp = peaksOf(spline(s.x, s.y, { seed: i + 1 })), g0 = peaksOf(first(i));
        put('reml', s, waves(METHODS.reml.fit(s.x, s.y, 3, 0.02), s.x[0], 2)); put('loess', s, waves(METHODS.logwin.fit(s.x, s.y, 196, 0.003), s.x[0], 2));
        const h = weights.map((w) => [`hier w${w}`, peaksOf(grow(s.x, s.y, { seed: i + 1, slopes, weight: w }))]);
        for (const [n, D] of [['grow', g0], ['spline', sp], ['both', [...g0, ...sp]], ...h, ...h.map(([n, D]) => [`${n}+spline`, [...D, ...sp]])]) for (const p of P) put(`${n} p${p}`, s, agree(D, p));
      }
    });
  }
  process.send(out, () => process.disconnect());
} else {
  const [reps = 1, own = 0.1, weights = '0.5,0.8,0.95'] = process.argv.slice(2);
  const R = await Promise.all(Array.from({ length: N }, (_, k) => new Promise((ok) => fork(import.meta.filename, ['--regions-child', reps, own, k, weights]).on('message', ok)))), all = {};
  for (const r of R) for (const [n, o] of Object.entries(r)) for (const [set, v] of Object.entries(o)) { const a = ((all[n] ??= {})[set] ??= [0, 0, 0, 0]); v.forEach((u, j) => { a[j] += u; }); }
  console.table(Object.fromEntries(Object.entries(all).map(([n, o]) => [n, { mean: +((o.C1[0] / o.C1[1] + o.C3[0] / o.C3[1]) / 2).toFixed(2), ...Object.fromEntries(['C1', 'C3'].map((q) => [q, `${(o[q][0] / o[q][1]).toFixed(1)} ${Math.round(100 * (1 - o[q][2] / o[q][1]))}/${Math.round((100 * (o[q][1] - o[q][2])) / (o[q][1] - o[q][2] + o[q][3]))} n${o[q][1]}`])) }])));
}
