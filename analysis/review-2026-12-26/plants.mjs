// Real SARS-CoV-2 waves seen twice: treatment plants sampled by two programmes with their own samples and laboratories. A wave found in both series is unlikely to be noise.
// Methods that use neighbours are left out, because shared neighbours alone make two series agree. Usage: node analysis/review-2026-12-26/plants.mjs
import { load } from '../bayes-panel/make.mjs';
import { covered, match } from '../wave-characteristics/lib.mjs';
import { find } from '../bayes-panel/setups.mjs';
import { build, waveList, copyOf, H } from '../evolution/arena.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const PLANTS = [['toronto-ashbridges-bay', 'ashbridge-treatment-plant-ashbridge-treatment-plant'], ['toronto-humber', 'humber-wwtp-city-of-toronto-wwtp'], ['toronto-highland-creek', 'highland-creek-treatment-plant-highland-creek-treatment-plant'], ['toronto-north-toronto', 'north-toronto-treatment-plant-north-toronto-treatment-plant'], ['calgary-bonnybrook', 'bonnybrook-wwtp'], ['calgary-pine-creek', 'pine-creek-wwtp'], ['calgary-fish-creek', 'fish-creek-wwtp']];
const L = load(), longest = new Map(), iso = (d) => new Date(d * 864e5).toISOString().slice(0, 10), code = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'evolution', 'rounds', 'champion.json'), 'utf8')).code, F = build(code);
for (const s of L.S) if (!(longest.get(s.id)?.x.length >= s.x.length)) longest.set(s.id, s);
const M = { 'LOESS 196 d': 'logwin:196:0.003:2', 'REML spline': 'reml:3:0.02:2', 'LOESS 112 d': 'logwin:112:0.02:2', 'Dashboard, span 0.2': 'span:0.2::2', 'Average of Bayesian models': 'avg:0.5:30:2', 'Tournament winner, no neighbours': null };
const T = Object.fromEntries(Object.keys(M).map((m) => [m, { waves: 0, 'found in both': 0, d: [], cost: 0 }]));
let pairs = 0, days = 0;
for (const [p, q] of PLANTS) {
  const s = longest.get(p), t = longest.get(q);
  if (!s || !t) { console.log('no pair', p, !!s, !!t); continue; }
  const cs = covered(s.x), ct = covered(t.x), over = Math.min(s.x.at(-1), t.x.at(-1)) - Math.max(s.x[0], t.x[0]);
  if (over < 180) { console.log('overlap too short', p, over); continue; }
  const at = new Map(s.x.map((d, i) => [d, s.y[i]])), both = t.x.map((d, i) => [at.get(d), t.y[i]]).filter((v) => v[0] != null);
  console.log(`${p}: ${s.x.length} and ${t.x.length} dates, ${both.length} in both, equal values ${both.filter(([a, b]) => Math.abs(a - b) <= 0.01 * Math.max(a, b)).length}`);
  pairs++; days += over;
  for (const [m, n] of Object.entries(M)) {
    const w = (o) => (n ? find(n, o, { seed: 1 }) : waveList(F()(...copyOf({ ...o, peers: [], slopes: null }), H), o.x)).map((v) => v.peak).filter((d) => cs(d) && ct(d)), A = w(s), B = w(t), P = match(A, B, 42), un = A.length + B.length - 2 * P.length;
    T[m].waves += A.length + B.length; T[m]['found in both'] += 2 * P.length; T[m].d.push(...P.map(([i, j]) => Math.abs(A[i] - B[j]))); T[m].cost += P.reduce((c, [i, j]) => c + Math.abs(A[i] - B[j]), 0) + 21 * un;
    if (/196|REML/.test(m)) console.log(m, '|', p, A.map(iso).join(' '), '|', B.map(iso).join(' '));
  }
}
console.log(`${pairs} plants, ${(days / 365.25).toFixed(1)} years of overlap`);
console.table(Object.fromEntries(Object.entries(T).map(([m, o]) => [m, { 'waves per series and year': (o.waves / 2 / (days / 365.25)).toFixed(2), 'waves in both series': `${o['found in both'] / 2}`, 'share found in both': `${Math.round((100 * o['found in both']) / o.waves)}%`, 'waves in only one': o.waves - o['found in both'], 'mean difference, d': (o.d.reduce((a, b) => a + b, 0) / o.d.length).toFixed(1), 'disagreement per wave, d': (o.cost / (o.waves / 2)).toFixed(1) }])));
