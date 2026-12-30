// Post hoc (2026-12-30): does the verdict against 1.5-fold waves depend on what counts as a true wave? The kept-back
// series of this analysis and of ../bayes-panel are scored again with other definitions of a true wave.
// Writes true-waves.json to public/analysis/wave-panel/ and public/analysis/bayes-panel/. No other result is changed.
// Usage: node analysis/wave-panel/true-waves.mjs
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process'; // as evaluate.mjs
import { rng, quantile } from '../loess-span/lib.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { METHODS, waves, match, covered } from '../wave-characteristics/lib.mjs';
import { judge } from '../sars-cov-2-waves/world.mjs';
import { load, sims } from './make.mjs';
import { load as loadBayes, simulated, regional, STREAM } from '../bayes-panel/make.mjs';

const OUT = join(import.meta.dirname, '..', '..', 'public', 'analysis'), CHILDREN = 14, REPS = { panel: 10, bayes: 5 };
const FIT = { loess: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), reml: (x, y) => METHODS.reml.fit(x, y, 3, 0.02) }, NAMES = ['loess:2', 'loess:1.5', 'reml:2', 'reml:1.5'];
// True waves: smallest rise and fall, and the smallest one that is neutral (neither rewarded nor penalized) instead of false.
const RULES = { two: [2, null], twoNeutral: [2, 1.2], low: [1.5, null], lowNeutral: [1.5, 1.2] };
const GROUPS = { ordinary: ['O1', 'O2', 'O3'], close: ['W2', 'W3'], regional: ['R1', 'R3'] };

const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => sum(a) / a.length;
const found = (x, y) => Object.fromEntries(Object.entries(FIT).flatMap(([m, f]) => { const v = f(x, y); return [2, 1.5].map((p) => [`${m}:${p}`, waves(v, x[0], p)]); }));
// As compare() of ../wave-characteristics/lib.mjs, except that a false wave within 21 d of a neutral one is not counted. -> [cost, true, missed, false]
export function score(truth, neutral, W, ok) {
  const P = match(truth.map((w) => w.peak), W.map((w) => w.peak), 42), a = new Set(P.map((p) => p[0])), b = new Set(P.map((p) => p[1]));
  const kept = P.filter(([i]) => ok(truth[i].peak)), miss = truth.filter((w, i) => !a.has(i) && ok(w.peak)).length;
  const extra = W.filter((w, j) => !b.has(j) && ok(w.peak) && !neutral.some((g) => Math.abs(g.peak - w.peak) <= 21)).length;
  return [sum(kept.map(([i, j]) => Math.abs(truth[i].peak - W[j].peak))) + 21 * (miss + extra), kept.length + miss, miss, extra];
}
function add(rec, rule, set, name, v) { const a = (((rec.s[rule] ??= {})[set] ??= {})[name] ??= [0, 0, 0, 0]); v.forEach((u, j) => { a[j] += u; }); }
// The same series with true waves of at least 2-, 1.5- and 1.2-fold: make(fold) repeats its random numbers.
function scoreAll(rec, make, rules) {
  const T = Object.fromEntries([2, 1.5, 1.2].map((f) => [f, make(f)]));
  T[2].forEach((o, k) => {
    const W = found(o.x, o.y), ok = covered(o.x);
    for (const r of rules) { const [t, g] = RULES[r], truth = T[t][k].truth, neutral = g ? T[g][k].truth.filter((w) => !truth.some((q) => Math.abs(q.peak - w.peak) < 5)) : []; for (const n of NAMES) add(rec, r, o.set, n, score(truth, neutral, W[n], ok)); }
  });
}
function work(k) {
  const D = load(), L = loadBayes(), panel = [], bayes = [];
  D.sites.forEach((s, i) => { if (i % CHILDREN !== k) return; const rec = { site: s.id, virus: VIRUS[s.organism], s: {} }; scoreAll(rec, (f) => sims(D, i, REPS.panel, 1, f), Object.keys(RULES)); panel.push(rec); });
  L.S.forEach((s, i) => { if (i % CHILDREN !== k) return; const rec = { site: s.id, s: {} }; for (const q of ['O1', 'W2', 'W3']) scoreAll(rec, (f) => simulated(L, i, STREAM.test, REPS.bayes, [q], f), ['two', 'low']); bayes.push(rec); });
  for (let rep = 0; rep < REPS.bayes; rep++) regional(L, STREAM.test, rep, 0.1).forEach((o, i) => { // 1.2- to 2-fold (or to 1.5-fold) neutral, as published
    if (i % CHILDREN !== k) return;
    const rec = { site: o.site, s: {} }, W = found(o.x, o.y);
    for (const [r, deep] of [['two', true], ['low', false]]) for (const n of NAMES) { const j = judge(o, W[n], deep); add(rec, r, o.set, n, [j.cost, j.n, j.miss, j.extra]); }
    bayes.push(rec);
  });
  return { panel, bayes };
}

// ─── Statistics: pooled within each simulated set, mean of the sets (of a group), mean of the groups; bootstrap over sites ──
function table(S, rule, groups) {
  const sites = Object.values(Object.groupBy(S, (s) => s.site)), sets = groups.flat();
  const G = sites.map((T) => NAMES.map((n) => sets.map((q) => T.reduce((a, t) => { const v = t.s[rule]?.[q]?.[n]; if (v) v.forEach((u, j) => { a[j] += u; }); return a; }, [0, 0, 0, 0]))));
  const err = (R, n) => mean(groups.map((g) => mean(g.map((q) => { const k = sets.indexOf(q); let c = 0, m = 0; for (const t of R) { c += t[n][k][0]; m += t[n][k][1]; } return m ? c / m : NaN; }).filter(Number.isFinite))));
  const ratio = (a, b) => { const r = rng(5), v = Array.from({ length: 2000 }, () => { const R = G.map(() => G[Math.floor(r() * G.length)]); return err(R, a) / err(R, b); }); return { est: err(G, a) / err(G, b), ci: [quantile(v, 0.025), quantile(v, 0.975)] }; };
  const all = NAMES.map((_, n) => sets.reduce((a, _q, k) => { for (const t of G) t[n][k].forEach((u, j) => { a[j] += u; }); return a; }, [0, 0, 0, 0]));
  return { waves: all[0][1], setups: Object.fromEntries(NAMES.map((n, i) => [n, { error: err(G, i), sens: 1 - all[i][2] / all[i][1], ppv: (all[i][1] - all[i][2]) / (all[i][1] - all[i][2] + all[i][3]) }])), loessLow: ratio(1, 0), remlLow: ratio(3, 2), remlVsLoess: ratio(2, 0) };
}
async function main() {
  const parts = await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--true-waves-child', k]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })));
  const by = (a, b) => (a.site < b.site ? -1 : a.site > b.site ? 1 : 0), P = parts.flatMap((p) => p.panel).sort(by), B = parts.flatMap((p) => p.bayes).sort(by), C = P.filter((s) => s.virus === 'SARS-CoV-2'), S = [['S1', 'S2', 'S3']];
  const save = (id, R) => { writeFileSync(join(OUT, id, 'true-waves.json'), `${JSON.stringify({ ranAt: new Date().toISOString().slice(0, 10), ...R }, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(5)) : v))}\n`); };
  const panel = Object.fromEntries(Object.keys(RULES).map((r) => [r, { all: table(P, r, S), covid: table(C, r, S), seasonal: table(P.filter((s) => s.virus !== 'SARS-CoV-2'), r, S) }]));
  const bayes = Object.fromEntries(['two', 'low'].map((r) => [r, { all: table(B, r, Object.values(GROUPS)), ...Object.fromEntries(Object.entries(GROUPS).map(([g, q]) => [g, table(B, r, [q])])) }]));
  save('wave-panel', panel); save('bayes-panel', bayes);
  const f = (b) => `${b.est.toFixed(3)} (${b.ci.map((v) => v.toFixed(3)).join('-')})`;
  for (const [id, R] of Object.entries({ panel, bayes })) for (const [r, T] of Object.entries(R)) for (const [g, t] of Object.entries(T)) console.log(id, r, g, t.waves, '| LOESS 1.5/2', f(t.loessLow), '| REML 1.5/2', f(t.remlLow), '| REML/LOESS', f(t.remlVsLoess), '|', NAMES.map((n) => `${n} ${t.setups[n].error.toFixed(2)} ${t.setups[n].sens.toFixed(2)} ${t.setups[n].ppv.toFixed(2)}`).join('; '));
}
if (process.argv[2] === '--true-waves-child' && process.send) process.send(work(Number(process.argv[3])), () => process.disconnect());
else if (import.meta.filename === process.argv[1]) await main();
