// Evolution tournament, recalculated from the scores of the single series (analysis/evolution/arena/, local only) without the published statistics code. Adds two
// comparisons that the page does not make: against the 196-day LOESS, and against a method that reports no wave (21 d by the scoring rule).
// Usage: node analysis/review-2026-12-26/evolution.mjs [folder with rows-*.json]
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { random, quant } from './own.mjs';
import { load } from '../bayes-panel/make.mjs';

const HERE = import.meta.dirname, ARENA = process.argv[2] ?? join(HERE, '..', 'evolution', 'arena'), P = JSON.parse(readFileSync(join(HERE, '..', '..', 'public', 'analysis', 'evolution', 'results.json'), 'utf8'));
const sum = (a) => a.reduce((p, q) => p + q, 0), g4 = (v) => Number(v.toPrecision(4)), WIN = P.champion.id;
const rows = (name) => { const out = []; for (const k of [0, 1, 2, 3, 4, 5, 6, 7, 'post']) { const f = join(ARENA, `rows-${name}-${k}.json`); if (existsSync(f)) out.push(...JSON.parse(readFileSync(f, 'utf8'))); } return out; };
const EX = rows('exam'), all = [...EX.filter((r) => r.set !== 'W0' && r.set !== 'W1'), ...rows('forged')], jobs = [...new Set(all.map((r) => r.job))];
console.log('sets', Object.entries(Object.groupBy(all.filter((r) => r.job === 'reml'), (r) => r.set)).map(([k, v]) => `${k} ${v.length}`).join(', '), '| methods', jobs.length, '| rows per method', [...new Set(jobs.map((j) => all.filter((r) => r.job === j).length))].join(', '));
// Group = mean over its sets of (cost per true wave). Which sets make a group: PLAN.md of the tournament.
const GROUP = { ordinary: ['O1', 'O2', 'O3'], close: ['W2', 'W3'], regional: ['R1', 'R3'], forged: ['FS', 'FC'] }, SETS = Object.values(GROUP).flat();
// Totals per site and set, so that a bootstrap draw is a sum.
const totals = (job) => { const T = new Map(); for (const r of all) if (r.job === job) { const s = T.get(r.site) ?? T.set(r.site, {}).get(r.site), c = (s[r.set] ??= [0, 0]); c[0] += r.cost; c[1] += r.n; } return T; };
const score = (T, sites, groups = Object.keys(GROUP)) => { const a = Object.fromEntries(SETS.map((k) => [k, [0, 0]])); for (const s of sites) { const o = T.get(s); if (o) for (const k in o) { a[k][0] += o[k][0]; a[k][1] += o[k][1]; } } return sum(groups.map((g) => sum(GROUP[g].map((k) => a[k][0] / a[k][1])) / GROUP[g].length)) / groups.length; };
const T = Object.fromEntries(jobs.map((j) => [j, totals(j)])), sites = [...T.reml.keys()];
const ratio = (a, b, groups, n = 2000) => { const r = random(11), v = []; for (let i = 0; i < n; i++) { const s = sites.map(() => sites[Math.floor(r() * sites.length)]); v.push(score(T[a], s, groups) / score(T[b], s, groups)); } return { est: g4(score(T[a], sites, groups) / score(T[b], sites, groups)), ci: [g4(quant(v, 0.025)), g4(quant(v, 0.975))] }; };
const three = ['ordinary', 'close', 'regional'], out = { errors: {}, ratios: {} };
for (const j of ['reml', 'loess', 'near', WIN, 'own']) out.errors[j] = { all: g4(score(T[j], sites)), three: g4(score(T[j], sites, three)), ...Object.fromEntries(Object.keys(GROUP).map((g) => [g, g4(score(T[j], sites, [g]))])) };
out.errors.nothing = Object.fromEntries(['all', 'three', ...Object.keys(GROUP)].map((k) => [k, 21]));
console.table(out.errors);
console.log('published', Object.fromEntries(['reml', 'loess', 'near', WIN, 'own'].map((j) => { const f = P.finders.find((q) => q.id === j); return [j, [f.error, f.three, f.ordinary, f.close, f.regional, f.forged].join(' ')]; })));
for (const [a, b] of [[WIN, 'reml'], ['own', 'reml'], [WIN, 'loess'], ['own', 'loess'], [WIN, 'near'], ['near', 'reml'], ['loess', 'reml']]) out.ratios[`${a} / ${b}`] = { 'four groups': ratio(a, b), 'without misleading records': ratio(a, b, three), ordinary: ratio(a, b, ['ordinary']), forged: ratio(a, b, ['forged']) };
console.table(Object.fromEntries(Object.entries(out.ratios).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([q, o]) => [q, `${o.est} (${o.ci})`]))])));
// The published intervals resample sites. Sites of a province share their simulated waves, so provinces are resampled here as a check.
const province = new Map(load().S.map((s) => [s.id, s.province])), byProvince = Object.values(Object.groupBy(sites, (s) => province.get(s)));
out.provinces = Object.fromEntries([[WIN, 'reml'], ['near', 'reml'], ['loess', 'reml']].map(([a, b]) => [`${a} / ${b}`, Object.fromEntries([['four groups', undefined], ['without misleading records', three], ['regional', ['regional']]].map(([k, g]) => { const r = random(12), v = Array.from({ length: 2000 }, () => { const s = byProvince.flatMap(() => byProvince[Math.floor(r() * byProvince.length)]); return score(T[a], s, g) / score(T[b], s, g); }).filter(Number.isFinite); /* a draw may lack every province of a set */ return [k, [g4(quant(v, 0.025)), g4(quant(v, 0.975))]]; }))]));
console.log(`95% intervals when the ${byProvince.length} provinces are resampled (${byProvince.map((v) => v.length)} sites)`); console.table(Object.fromEntries(Object.entries(out.provinces).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([q, o]) => [q, o.join(' to ')]))])));
// Weight of the misleading records: the rule asked for a ratio of 0.90 or less.
out.weight = Object.fromEntries([0, 0.05, 0.1, 0.15, 0.2, 0.25].map((w) => { const f = (j) => (1 - w) * score(T[j], sites, three) + w * score(T[j], sites, ['forged']); return [w, g4(f(WIN) / f('reml'))]; }));
console.log('ratio of the winner to the spline by weight of the misleading records', out.weight);
// Rank of every finder on the exam, and how many of the finders beat the spline without misleading records.
const rank = jobs.map((j) => ({ j, all: g4(score(T[j], sites) / score(T.reml, sites)), three: g4(score(T[j], sites, three) / score(T.reml, sites, three)) })).sort((a, b) => a.three - b.three);
console.log('by ratio without misleading records:', rank.slice(0, 8).map((o) => `${o.j} ${o.three} (${o.all})`).join(', '), '... of', rank.length);
// Generators, one by one: how often is a method worse than reporting nothing?
const by = Object.groupBy(rows('forged').filter((r) => ['reml', 'loess', 'near', WIN, 'own'].includes(r.job)), (r) => `${r.job}|${r.from}`), G = Object.entries(by).map(([k, v]) => { const [job, from] = k.split('|'); return { job, from, set: v[0].set, e: sum(v.map((r) => r.cost)) / sum(v.map((r) => r.n)) }; });
out.generators = Object.fromEntries(['reml', 'loess', 'near', WIN, 'own'].map((j) => { const L = G.filter((o) => o.job === j), med = (s) => g4(quant(L.filter((o) => o.set === s).map((o) => o.e), 0.5)); return [j, { n: L.length, 'worse than nothing': L.filter((o) => o.e > 21).length, 'median, against spline': med('FS'), 'median, against winner': med('FC') }]; }));
console.table(out.generators);
writeFileSync(join(HERE, 'evolution.json'), `${JSON.stringify(out, null, 1)}\n`);
