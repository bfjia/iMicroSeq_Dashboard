// Do simulated series look like observed ones? Waves found per year by five methods, spread of the trend and of the samples around it, in observed
// series and in every simulated set. Usage: node analysis/review-2026-12-26/realism.mjs
import { fork } from 'node:child_process';
import { load, simulated, regional } from '../bayes-panel/make.mjs';
import { METHODS, waves, covered, offset } from '../wave-characteristics/lib.mjs';
import { epidemic, residuals, sample, variants, EPIDEMICS } from './independent.mjs';
import { random, quant } from './own.mjs';

const CHILDREN = 14, M = { loess: ['logwin', 196, 0.003], reml: ['reml', 3, 0.02], span: ['span', 0.2], loess112: ['logwin', 112, 0.02], fixed: ['whit', 4.5, 0.01] };
const sd = (v) => { const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
function look(set, site, x, y) {
  const ok = covered(x), o = { set, site, years: 0, n: {} };
  for (let d = x[0]; d <= x.at(-1); d++) o.years += ok(d) / 365.25; // time in which a wave could be counted
  for (const [k, [m, v, c]] of Object.entries(M)) {
    const f = METHODS[m].fit(x, y, v, c);
    o.n[k] = waves(f, x[0], 2).filter((w) => ok(w.peak)).length;
    if (k === 'reml') { const c0 = offset(y, 0.02), g = Array.from(f, (q) => Math.log(q + c0)); o.trend = sd(g); o.noise = sd(y.map((q, i) => Math.log(q + c0) - g[x[i] - x[0]])); }
  }
  return o;
}
if (process.argv[2] === '--realism-child' && process.send) {
  const k = Number(process.argv[3]), L = load(), out = [], ids = [...new Set(L.S.map((s) => s.id))], mine = new Set(ids.filter((_, i) => i % CHILDREN === k));
  L.S.forEach((s, i) => {
    if (!mine.has(s.id)) return;
    out.push(look('observed', s.id, s.x, s.y));
    for (const o of simulated(L, i, 21, 1, ['O1', 'W1', 'W2', 'W3'])) if (o.set !== 'W0') out.push(look(o.set, s.id, o.x, o.y));
    const z = residuals(s);
    for (const [q, { gap, wane }] of Object.entries(EPIDEMICS)) { const e = epidemic(variants(random(i + 5), 18000, 20900, gap), s.x[0], s.x.at(-1), random(i + 900), 0.1, wane), pm = L.D.pm.get(s.id); out.push(look(`epidemic ${q}, residual`, s.id, s.x, sample(s, e.f, z, random(i + 77)))); if (pm) { const g = epidemic(variants(random(i + 5), 18000, 20900, gap), pm.x[0], pm.x.at(-1), random(i + 900), 0.1, wane).f, m = quant(pm.y, 0.5); out.push(look(`epidemic ${q}, PMMoV`, s.id, pm.x, pm.y.map((v, j) => (v / m) * g[pm.x[j] - pm.x[0]]))); } }
  });
  for (const s of regional(L, 21, 0)) if (mine.has(s.site)) out.push(look(s.set, s.site, s.x, s.y));
  process.send(out, () => process.disconnect());
} else if (import.meta.filename === process.argv[1]) {
  const R = (await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--realism-child', k]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })))).flat();
  const G = Object.entries(Object.groupBy(R, (o) => o.set)).sort((a, b) => (a[0] === 'observed' ? -1 : b[0] === 'observed' ? 1 : a[0] < b[0] ? -1 : 1));
  console.table(Object.fromEntries(G.map(([k, v]) => {
    const y = v.reduce((a, o) => a + o.years, 0), per = (m) => Number((v.reduce((a, o) => a + o.n[m], 0) / y).toFixed(2));
    return [k, { series: v.length, ...Object.fromEntries(Object.keys(M).map((m) => [`${m} / year`, per(m)])), 'trend SD': Number(quant(v.map((o) => o.trend), 0.5).toFixed(2)), 'noise SD': Number(quant(v.map((o) => o.noise), 0.5).toFixed(2)) }];
  })));
}
