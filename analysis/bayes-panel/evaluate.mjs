// Bayes panel: tallies the answers, scores every recommended setup on simulated series no agent has seen, and tests the
// arguments on all data. Rules: PLAN.md. Writes public/analysis/bayes-panel/results.json and its index entry.
// Usage: node analysis/bayes-panel/evaluate.mjs            (needs answers.json; about 12 minutes)
//        node analysis/bayes-panel/evaluate.mjs --reuse    (keep the scores in parts/scores.json)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process'; // as ../wave-panel/evaluate.mjs
import { rng } from '../loess-span/lib.mjs';
import { load, split, simulated, regional, withNeighbours, observed, noiseOnly, STREAM, WINTER, DIST } from './make.mjs';
import { peaksOf } from './bayes.mjs';
import { BAYES, DASH, LOESS, REML, GROUPS, nameOf, isBayes, posterior, find, ownFunction, score, errors, predict, halves, covered, compare, sum, mean, quantile, median } from './setups.mjs';

const HERE = import.meta.dirname, OUT = join(HERE, '..', '..', 'public', 'analysis'), RAW = join(HERE, 'parts', 'scores.json'), REPS = 5, CHILDREN = 20, SHARED = [0, 0.1, 0.4];
export const MODELS = Object.keys(BAYES).map((m) => nameOf(`${m}:0.5`)), TITLE = 'Bayesian detection of SARS-CoV-2 waves in wastewater: majority and minority findings of 200 AI analysts';
const P = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8], CURVES = Object.keys(BAYES).flatMap((m) => P.map((p) => nameOf(`${m}:${p}`)));
const EXTRA = [REML, LOESS, DASH, 'logwin:140:0.02:2', 'whit:4:0.02:2', 'reml:4:0.02:2', 'reml:3:0.02:1.5', 'reml:3:0.02:3'];
const mid = (WINTER[0] + WINTER[1]) / 2, inWinter = (W) => W.some((w) => w.peak >= WINTER[0] && w.peak <= WINTER[1]);
const setupOf = (a) => (/^custom/.test(a.answer.setup) ? `custom:${a.id}::${nameOf(a.answer.setup).split(':')[3]}` : nameOf(a.answer.setup));

// ─── Child: some of the series ───────────────────────────────────────────────
function work({ names, key, own }, k) {
  const L = load(), O = observed(L), F = Object.fromEntries(Object.entries(own).map(([id, t]) => [id, ownFunction(t)])), out = [];
  const partOf = new Map(split(L.S).flatMap((idx, p) => idx.map((i) => [L.S[i].id, p])));
  // All setups on one series; setups that differ only in p share their draws. -> { name: waves }
  const all = (list, o, seed) => {
    const kept = new Map();
    return Object.fromEntries(list.map((n) => {
      const [m, v, a, fold] = n.split(':');
      if (m === 'custom') { let w; try { w = find(`custom:::${fold}`, o, { own: F[v], seed }); } catch { w = []; } return [n, w]; }
      if (!isBayes(n)) return [n, find(n, o)];
      const id = `${m}:${a}:${fold}`;
      if (!kept.has(id)) kept.set(id, peaksOf(posterior(n, o, seed), Number(fold)));
      return [n, find(n, o, { peaks: kept.get(id) })];
    }));
  };
  const row = (o, W) => { const s = score(o, W); return [s.cost, s.n, s.miss, s.extra, sum(s.pairs.map(([t, w]) => w.peak - t.peak)), sum(s.pairs.map(([t, w]) => (w.peak - t.peak) ** 2))]; };
  const trust = (o, W, half) => { // stated probability and truth of every wave with p >= 0.1; peak inside the 90% interval for those with p >= 0.5
    const s = score(o, W), T = new Map(s.pairs.map(([t, w]) => [w, t])), ok = covered(o.x);
    for (const w of W) if (T.has(w) || (ok(w.peak) && !(o.grey ?? []).some((g) => Math.abs(g - w.peak) <= 21))) { const t = T.get(w); half.push([o.set, w.p, t ? 1 : 0, t && w.p >= 0.5 ? (t.peak >= w.lo - 0.5 && t.peak <= w.hi + 0.5 ? 1 : 0) : null, w.hi - w.lo, t && w.p >= 0.5 ? Math.max((w.peak - t.peak) / Math.max(0.5, w.peak - w.lo), (t.peak - w.peak) / Math.max(0.5, w.hi - w.peak)) : null]); }
  };
  const one = (site, o, seed, rec, list = names) => { const W = all([...list, ...(rec.trust ? TRUST : [])], o, seed); for (const n of list) { const a = ((rec.s[o.set] ??= {})[n] ??= [0, 0, 0, 0, 0, 0]); row(o, W[n]).forEach((v, j) => { a[j] += v; }); } if (rec.trust) for (const n of TRUST) if (!/^[WD][01]|^D/.test(o.set)) trust(o, W[n], rec.trust[n.split(':')[0]]); return W; };
  L.S.forEach((s, i) => {
    if (i % CHILDREN !== k) return;
    const rec = { site: s.id, part: partOf.get(s.id), years: (s.x.at(-1) - s.x[0]) / 365.25, s: {}, trust: Object.fromEntries(TRUST.map((n) => [n.split(':')[0], []])), winter: {}, noise: {}, half: {}, found: {} };
    simulated(L, i, STREAM.test, REPS).forEach((o, q) => {
      const D = /^D/.test(o.set), W = one(s.id, o, q + 1, rec, D ? key : names);
      if (/^W[01]$/.test(o.set) && covered(o.x)(mid)) for (const n of key) { const a = ((rec.winter[o.set] ??= {})[n] ??= [0, 0]); a[0] += inWinter(W[n].filter((w) => covered(o.x)(w.peak))); a[1]++; }
    });
    const real = withNeighbours(O, (_, j) => j === i)[0], ok = covered(s.x), W = all(key, real, 1), h = halves(real), c = h.map((o) => covered(o.x)), A = h.map((o, q) => all(key, o, q + 1));
    rec.seen = ok(mid);
    for (const n of key) {
      const f = W[n].filter((w) => ok(w.peak)), r = compare(A[0][n], A[1][n], (d) => c[0](d) && c[1](d), 42);
      rec.found[n] = f.map((w) => [Math.round(w.peak), w.p ?? null]); rec.half[n] = [r.cost, r.pairs.length + (r.miss + r.extra) / 2];
      rec.noise[n] = 0;
    }
    for (let r = 0; r < 3; r++) { const y = noiseOnly(L.D, L.D.sites.indexOf(s), STREAM.test + 3 * r), N = all(key, { x: s.x, y }, r + 1); for (const n of key) rec.noise[n] += N[n].filter((w) => ok(w.peak)).length / 3; }
    rec.predict = Object.fromEntries(key.filter((n) => !/^custom/.test(n)).map((n) => [n, predict(n, real)]));
    out.push(rec);
  });
  for (const own of SHARED) for (let rep = 0; rep < REPS; rep++) { // regional series
    const W = regional(L, STREAM.test, rep, own), site = new Map([...new Set(W.map((s) => s.site))].map((id, j) => [id, j]));
    for (const o of withNeighbours(W, (s) => site.get(s.site) % CHILDREN === k)) {
      const rec = { site: o.site, part: partOf.get(o.site), own, set: o.set, s: {}, trust: own === 0.1 ? Object.fromEntries(TRUST.map((n) => [n.split(':')[0], []])) : null, lag: {} }, F = one(o.site, o, o.i + 1, rec, own === 0.1 ? names : key);
      for (const n of key) rec.lag[n] = score(o, F[n]).pairs.map(([t, w]) => [o.lag, w.peak - t.peak]);
      out.push(rec);
    }
  }
  return out;
}
const TRUST = Object.keys(BAYES).map((m) => nameOf(`${m}:0.1`));

// ─── Statistics ──────────────────────────────────────────────────────────────
const byGroup = (T, n) => errors(T.flatMap((r) => (r.own != null && r.own !== 0.1 ? [] : Object.entries(r.s).filter(([, v]) => v[n]).map(([set, v]) => ({ set, cost: v[n][0], n: v[n][1] })))));
const total = (T, n, sets) => T.reduce((a, r) => { if (r.own != null && r.own !== 0.1) return a; for (const [q, v] of Object.entries(r.s)) if (sets.includes(q) && v[n]) v[n].forEach((u, j) => { a[j] += u; }); return a; }, [0, 0, 0, 0, 0, 0]);
const rates = ([, n, miss, extra, d, dd]) => { const f = n - miss; return { sens: f / n, ppv: f / (f + extra), bias: d / f, sd: Math.sqrt(dd / f - (d / f) ** 2) }; };
function boot(S, stat, B = 2000, seed = 5) { // sites are drawn with all their series
  const g = Object.values(Object.groupBy(S, (s) => s.site)), r = rng(seed), v = [];
  for (let b = 0; b < B; b++) { const t = stat(Array.from({ length: g.length }, () => g[Math.floor(r() * g.length)]).flat()); if (Number.isFinite(t)) v.push(t); }
  return { est: stat(S), ci: [quantile(v, 0.025), quantile(v, 0.975)] };
}
// Ratio of the errors of two setups, for the mean of the groups or one of them; sums per site first, so that 2,000 resamples are fast.
// extra: days added to the 21 d for each missed or false wave.
function ratio(S, a, b, group = 'error', B = 2000, extra = 0) {
  const sets = Object.values(GROUPS).flat(), g = Object.values(Object.groupBy(S, (s) => s.site)).map((T) => [a, b].map((n) => sets.map((q) => { const [c, m, miss, false_] = total(T, n, [q]); return [c + extra * (miss + false_), m]; })));
  const stat = (G) => { const e = [0, 1].map((j) => errors(sets.map((set, q) => ({ set, cost: sum(G.map((t) => t[j][q][0])), n: sum(G.map((t) => t[j][q][1])) })))[group]); return e[0] / e[1]; }, r = rng(5), v = Array.from({ length: B }, () => stat(g.map(() => g[Math.floor(r() * g.length)])));
  return { est: stat(g), ci: [quantile(v, 0.025), quantile(v, 0.975)] };
}
// Post hoc: a logistic correction of the probabilities, and one factor for the width of the intervals, fitted on half of the sites and tested on the other half.
function recalibrated(T, c) {
  const sites = [...new Set(T.map((t) => t.at(-1)))].sort(), fold = (t) => sites.indexOf(t.at(-1)) % 2, logit = (p) => Math.log(Math.min(0.995, p) / (1 - Math.min(0.995, p)));
  const gap = (L, p) => sum(Array.from({ length: 10 }, (_, b) => L.filter((t) => Math.min(9, Math.floor(p(t) * 10)) === b)).filter((G) => G.length).map((G) => (G.length / L.length) * Math.abs(mean(G.map(p)) - mean(G.map((t) => t[2])))));
  const brier = (L, p) => mean(L.map((t) => (p(t) - t[2]) ** 2)), fits = [0, 1].map((k) => {
    const L = T.filter((t) => fold(t) !== k); let a = 0, b = 1;
    for (let i = 0; i < 30; i++) { let g = 0, h = 0, A = 0, C = 0, D = 0; for (const t of L) { const x = logit(t[1]), q = 1 / (1 + Math.exp(-a - b * x)), w = q * (1 - q); g += t[2] - q; h += (t[2] - q) * x; A += w; C += w * x; D += w * x * x; } const det = A * D - C * C; a += (D * g - C * h) / det; b += (A * h - C * g) / det; }
    return { a, b, wide: quantile(c.filter((t) => fold(t) !== k).map((t) => t[5]), 0.9) };
  }), now = (t) => { const { a, b } = fits[fold(t)]; return 1 / (1 + Math.exp(-a - b * logit(t[1]))); };
  return { gap: { raw: gap(T, (t) => t[1]), fixed: gap(T, now) }, brier: { raw: brier(T, (t) => t[1]), fixed: brier(T, now) }, fits, coverFixed: mean(c.map((t) => +(t[5] <= fits[fold(t)].wide))) };
}
const count = (L, f) => Object.fromEntries(Object.entries(Object.groupBy(L, f)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]));

async function main() {
  const A = JSON.parse(readFileSync(join(HERE, 'answers.json'), 'utf8')), done = A.filter((a) => a.status === 'finished'), own = Object.fromEntries(done.filter((a) => /^custom/.test(a.answer.setup)).map((a) => [a.id, a.own])), users = Object.groupBy(done, setupOf), top = Object.entries(users).sort((a, b) => b[1].length - a[1].length)[0][0];
  const topBayes = Object.entries(users).filter(([n]) => isBayes(n)).sort((a, b) => b[1].length - a[1].length)[0]?.[0], names = [...new Set([...Object.keys(users), ...CURVES, ...EXTRA])], key = [...new Set([...EXTRA, ...MODELS, nameOf('avg:0.6'), nameOf('near:0.6'), top, ...(topBayes ? [topBayes] : [])])];
  let S;
  if (process.argv.includes('--reuse') && existsSync(RAW)) S = JSON.parse(readFileSync(RAW, 'utf8'));
  else {
    S = (await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--score-child', k]); c.on('message', (m) => (m.ready ? c.send({ names, key, own }) : ok(m.out))); c.on('exit', (e) => e && no(new Error('a child process failed'))); })))).flat();
    writeFileSync(RAW, JSON.stringify(S));
  }
  const sim = S.filter((r) => r.own == null), reg = S.filter((r) => r.own != null), all = Object.values(GROUPS).flat();
  // 1. Tallies
  const Q = { method: (a) => setupOf(a).split(':')[0], kind: (a) => (isBayes(setupOf(a)) ? 'bayes' : /^custom/.test(a.answer.setup) ? 'custom' : 'other'), ...Object.fromEntries(['bayes', 'value', 'neighbours', 'close', 'counts'].map((k) => [k, (a) => a.answer[k]])), p: (a) => (isBayes(setupOf(a)) ? setupOf(a).split(':')[1] : 'none') };
  const tally = Object.fromEntries(Object.entries(Q).map(([k, f]) => [k, { all: count(done, f), group: Object.fromEntries(Object.entries(Object.groupBy(done, (a) => a.group)).map(([g, L]) => [g, count(L, f)])) }]));
  // 2. Setups
  const full = (n) => ({ ...byGroup(S, n), ...rates(total(S, n, all)), groups: Object.fromEntries(Object.entries(GROUPS).map(([g, sets]) => [g, rates(total(S, n, sets))])), sets: Object.fromEntries([...all, 'W1', 'W0'].map((q) => { const t = total(S, n, [q]); return [q, { error: t[0] / t[1], ...rates(t) }]; })), vsReml: ratio(S, n, REML), vsRemlDouble: ratio(S, n, REML, 'error', 500, 21) });
  const setups = names.map((n) => ({ name: n, votes: users[n]?.length || 0, ...full(n) })).sort((a, b) => a.error - b.error);
  const rule = [...new Set([...MODELS, top])].map((n) => { const g = Object.fromEntries(Object.keys(GROUPS).map((q) => [q, ratio(S, n, REML, q)])), t = ratio(S, n, REML); return { name: n, ...t, groups: g, vsLoess: ratio(S, n, LOESS), met: isBayes(n) && t.est <= 0.9 && t.ci[1] < 1 && Object.values(g).every((v) => v.est <= 1) }; });
  // 3. Probabilities and intervals
  const cuts = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.001];
  const trust = Object.fromEntries(Object.keys(BAYES).map((m) => { const T = S.filter((r) => r.trust).flatMap((r) => r.trust[m].map((t) => [...t, r.site])), c = T.filter((t) => t[3] != null); const cover = (L) => mean(L.map((t) => t[3])); return [m, { bins: cuts.slice(1).map((b, i) => { const L = T.filter((t) => t[1] >= cuts[i] && t[1] < b); return { from: cuts[i], to: Math.min(1, b), n: L.length, said: mean(L.map((t) => t[1])), real: mean(L.map((t) => t[2])) }; }), cover: cover(c), coverGroup: Object.fromEntries(Object.entries(GROUPS).map(([g, sets]) => [g, cover(c.filter((t) => sets.includes(t[0])))])), width: median(c.map((t) => t[4])), n: c.length, ...recalibrated(T, c) }]; }));
  // 4. Checks without simulated curves; winter wave; noise; distance; neighbours
  const J = sim.filter((r) => r.seen), wshare = (T, n, q) => sum(T.map((r) => r.winter[q]?.[n][0] ?? 0)) / sum(T.map((r) => r.winter[q]?.[n][1] ?? 0)), seen = (T, n) => mean(T.filter((r) => r.seen).map((r) => +r.found[n].some(([d]) => d >= WINTER[0] && d <= WINTER[1])));
  const halfErr = (T, n) => sum(T.map((r) => r.half[n][0])) / sum(T.map((r) => r.half[n][1]));
  const keep = (T, n) => { const L = T.flatMap((r) => r.lag[n]), m = mean(L.map((v) => v[0])), v = sum(L.map((p) => (p[0] - m) ** 2)); return 1 + sum(L.map((p) => (p[0] - m) * p[1])) / v; };
  const regErr = (T, n, o) => mean(['R1', 'R3'].map((q) => { const L = T.filter((r) => r.own === o && r.set === q); return sum(L.map((r) => r.s[q][n][0])) / sum(L.map((r) => r.s[q][n][1])); }));
  const checks = Object.fromEntries(key.map((n) => [n, {
    winter: { observed: seen(sim, n), present: wshare(sim, n, 'W1'), absent: wshare(sim, n, 'W0'), diff: boot(J, (T) => seen(T, n) - seen(T, REML), 1000), diffPresent: boot(sim, (T) => wshare(T, n, 'W1') - wshare(T, REML, 'W1'), 1000) },
    perYear: sum(sim.map((r) => r.found[n].length)) / sum(sim.map((r) => r.years)), noise: sum(sim.map((r) => r.noise[n])) / sum(sim.map((r) => r.years)),
    half: { est: halfErr(sim, n), vsReml: boot(sim, (T) => halfErr(T, n) / halfErr(T, REML), 1000) }, predict: { est: mean(sim.map((r) => r.predict[n] ?? NaN)), vsReml: boot(sim, (T) => mean(T.map((r) => r.predict[n] ?? NaN)) / mean(T.map((r) => r.predict[REML])), 1000) },
    distance: Object.fromEntries(DIST.map((d) => [d, rates(total(sim, n, [`D${d}`]))])), shared: Object.fromEntries(SHARED.map((o) => [o, { error: regErr(reg, n, o), vsReml: boot(reg, (T) => regErr(T, n, o) / regErr(T, REML, o), 300) }])), lag: boot(reg.filter((r) => r.own === 0.1), (T) => keep(T, n), 500),
  }]));
  const seenP = sim.flatMap((r) => r.found[nameOf('avg:0.5')].map((f) => f[1])), certain = { waves: seenP.length, over90: mean(seenP.map((p) => +(p >= 0.9))), under70: mean(seenP.map((p) => +(p < 0.7))) };
  // 5. Agents: own part against all others; numbers quoted
  const part = (a) => Number(a.part.slice(1)) - 1, r3 = (v) => Number(v.toFixed(3)), agents = done.map((a) => { const n = setupOf(a), M = S.filter((r) => r.part === part(a)), R = S.filter((r) => r.part !== part(a)), z = a.answer; return { id: a.id, group: a.group, role: a.role, part: a.part, setup: n, runs: a.runs, said: z.error, remlSaid: z.remlError, ownRef: r3(byGroup(M, n).error / byGroup(M, REML).error), restRef: r3(byGroup(R, n).error / byGroup(R, REML).error), ...Object.fromEntries(['bayes', 'value', 'neighbours', 'close', 'counts', 'confidence', 'why', 'against', 'unusual'].map((k) => [k, z[k]])) }; });
  // 6. Data or background
  const pairs = done.flatMap((a, i) => done.slice(i + 1).map((b, j) => [i, i + 1 + j])), isPart = pairs.filter(([i, j]) => done[i].part === done[j].part), isGroup = pairs.filter(([i, j]) => done[i].group === done[j].group), r = rng(9);
  const agreement = Object.fromEntries(Object.entries(Q).filter(([k]) => k !== 'p').map(([k, f]) => { const v = done.map(f), share = (L, w) => L.reduce((n, [i, j]) => n + (w[i] === w[j]), 0) / L.length, obs = { part: share(isPart, v), group: share(isGroup, v), all: share(pairs, v) }, over = { part: 0, group: 0 }, B = 5000; for (let b = 0; b < B; b++) { const w = [...v]; for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; } over.part += share(isPart, w) >= obs.part; over.group += share(isGroup, w) >= obs.group; } return [k, { ...obs, p: { part: (over.part + 1) / (B + 1), group: (over.group + 1) / (B + 1) } }]; }));
  const T = A.filter((o) => o.from).flatMap((o) => [[o.from, 1], [o.to, -1]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let now = 0, most = 0;
  for (const [, d] of T) most = Math.max(most, now += d);
  const L = load(), R = { title: TITLE, dataAsOf: L.D.snap.generatedAt, ranAt: new Date().toISOString(), top, topBayes, counts: { started: A.filter((a) => a.status !== 'not started').length, finished: done.length, odd: A.filter((a) => a.odd?.length).length, runs: median(done.map((a) => a.runs)), over: done.filter((a) => a.runs > 25).length, most, parts: 50, series: sim.length, sites: new Set(sim.map((s) => s.site)).size, winterSeries: J.length, perPart: [Math.min(...split(L.S).map((p) => p.length)), Math.max(...split(L.S).map((p) => p.length))], reps: REPS, setups: Object.keys(users).length, waves: total(S, REML, all)[1], confidence: median(done.map((a) => a.answer.confidence)) }, tally, setups, rule, trust, certain, checks, agreement, agents };
  const text = JSON.stringify(R, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(4)) : v));
  mkdirSync(join(OUT, 'bayes-panel'), { recursive: true });
  writeFileSync(join(OUT, 'bayes-panel', 'results.json'), `${text}\n`);
  const file = join(OUT, 'index.json'), list = JSON.parse(readFileSync(file, 'utf8')), at = list.findIndex((a) => a.id === 'bayes-panel'), entry = { id: 'bayes-panel', title: TITLE, summary: 'Bayesian and other methods for finding SARS-CoV-2 waves, compared by 200 automated analysts with different backgrounds, each with part of the data. Majority and minority conclusions were counted and tested on all data.', dataAsOf: R.dataAsOf, ranAt: R.ranAt };
  if (at < 0) list.unshift(entry); else list[at] = entry;
  writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  console.log(text.length, 'bytes');
}

if (process.argv[2] === '--score-child' && process.send) {
  process.on('message', (m) => process.send({ out: work(m, Number(process.argv[3])) }, () => process.disconnect()));
  process.send({ ready: true });
} else if (import.meta.filename === process.argv[1]) await main();
