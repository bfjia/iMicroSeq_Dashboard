// Is the winter 2021-22 wave of the REML spline real? The published replicas (../wave-panel/SHORT-WAVES.md) used noise drawn from a formula. Here the same pooled curve, with
// and without that wave, carries measured noise: the site's own PMMoV samples of the same dates, or the residuals of its SARS-CoV-2 series.
// Usage: node analysis/review-2026-12-26/winter.mjs
import { fork } from 'node:child_process';
import { load, WINTER } from '../bayes-panel/make.mjs';
import { covered } from '../wave-characteristics/lib.mjs';
import { siteNoise, observe } from '../wave-characteristics/sim.mjs';
import { find } from '../bayes-panel/setups.mjs';
import { residuals, sample } from './independent.mjs';
import { random, normal, quant } from './own.mjs';

const CHILDREN = 10, REPS = 6, JAN = Date.parse('2022-01-15') / 864e5;
const M = { 'LOESS 196 d': 'logwin:196:0.003:2', 'REML spline': 'reml:3:0.02:2', 'Dashboard, span 0.2': 'span:0.2::2', 'LOESS 112 d': 'logwin:112:0.02:2', 'Fixed spline, 4': 'whit:4:0.02:2' };
const line = (P) => (t) => { let i = P.findIndex((p) => p[0] >= t); i = i < 0 ? P.length - 1 : Math.max(1, i); const [a, b] = [P[i - 1], P[i]]; return Math.exp(a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))); };
const hit = (o, name) => { const ok = covered(o.x); return find(name, o).some((w) => ok(w.peak) && w.peak >= WINTER[0] && w.peak <= WINTER[1]); };
if (process.argv[2] === '--winter-child' && process.send) {
  const L = load(), k = Number(process.argv[3]), out = [], P = L.curves.W1, a = P[0][0] + 15, b = P.at(-1)[0] - 15;
  const usable = (x) => x.length >= 60 && x.at(-1) - x[0] >= 365 && covered(x)(JAN);
  L.S.forEach((s, i) => {
    if (i % CHILDREN !== k) return;
    if (covered(s.x)(JAN)) for (const [m, n] of Object.entries(M)) out.push({ site: s.id, set: 'observed', noise: 'observed', m, hit: hit(s, n) });
    const add = (noise, set, x, y) => { for (const [m, n] of Object.entries(M)) out.push({ site: s.id, set, noise, m, hit: hit({ x, y }, n) }); };
    const x = s.x.filter((t) => t >= a && t <= b), z = residuals(s), pm = L.D.pm.get(s.id), sn = siteNoise(s);
    for (let rep = 0; rep < REPS; rep++) for (const set of ['W1', 'W0']) {
      const r = random(1000 * i + rep), lag = 5 * normal(r), f = (t) => line(L.curves[set])(t - lag);
      if (usable(x)) { add('formula', set, x, observe(x, f, sn, r)); add('residuals', set, x, sample({ x }, Float64Array.from({ length: x.at(-1) - x[0] + 1 }, (_, q) => f(x[0] + q)), z, r)); }
      if (pm) { const K = pm.x.map((t, q) => q).filter((q) => pm.x[q] >= a && pm.x[q] <= b), X = K.map((q) => pm.x[q]), m = quant(pm.y, 0.5); if (X.length && usable(X)) add('PMMoV', set, X, K.map((q) => (pm.y[q] / m) * f(pm.x[q]))); }
    }
  });
  process.send(out, () => process.disconnect());
} else if (import.meta.filename === process.argv[1]) {
  const R = (await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--winter-child', k]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })))).flat();
  const share = (set, noise, m) => { const v = R.filter((o) => o.set === set && o.noise === noise && o.m === m); return `${(100 * v.filter((o) => o.hit).length / v.length).toFixed(1)}%`; }, n = (noise) => new Set(R.filter((o) => o.noise === noise).map((o) => o.site)).size;
  console.log(`Share of series with a wave between 15 December 2021 and 28 February 2022 (sites: observed ${n('observed')}, formula ${n('formula')}, residuals ${n('residuals')}, PMMoV ${n('PMMoV')})`);
  console.table(Object.fromEntries(Object.keys(M).map((m) => [m, { observed: share('observed', 'observed', m), ...Object.fromEntries(['formula', 'residuals', 'PMMoV'].flatMap((q) => [[`${q}: with the wave`, share('W1', q, m)], [`${q}: without`, share('W0', q, m)]])) }])));
}
