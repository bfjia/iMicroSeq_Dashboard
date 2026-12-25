// Wave panel: tallies the 200 answers, scores every recommended setup on simulated series no agent has seen, and tests
// the minority arguments on all data. Rules: PLAN.md. Writes public/analysis/wave-panel/results.json and its index entry.
// Usage: node analysis/wave-panel/evaluate.mjs            (needs parts/, see make.mjs, and answers.json)
//        node analysis/wave-panel/evaluate.mjs --reuse    (keep the scores in parts/scores.json)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process'; // not worker threads: loess-span/run.mjs, imported by make.mjs, starts its own work in one
import { rng, quantile, median, loessPredict } from '../loess-span/lib.mjs';
import { METHODS, waves, compare, covered, daily, offset, whittaker, remlFit } from '../wave-characteristics/lib.mjs';
import { load, split, sims, noiseOnly } from './make.mjs';

const HERE = import.meta.dirname, OUT = join(HERE, '..', '..', 'public', 'analysis'), RAW = join(HERE, 'parts', 'scores.json');
const TEST_REPS = 10, NOISE_REPS = 5, CUTS = [42, 28, 84];
export const DASH = 'span:0.2::2', REF = 'logwin:196:0.003:2';
// Setups used in the tests of single arguments: references, the most frequent choice of each method, and extremes.
const KEY = [DASH, REF, 'reml:3:0.02:2', 'whit:4:0.02:2', 'whit:4.5:0.02:2', 'shared:-2.5:0.02:2', 'logwin:168:0.02:2', 'logwin:280:0.02:2', 'roblog:168:0.02:2', 'logwin1:112:0.01:2'];
const EXTRA = ['reml:1:0.02:2', 'reml:4.5:0.02:2', 'reml:3:0.02:1.5', 'reml:3:0.02:3', 'whit:5:0.02:2', 'whit:6.5:0.02:2', 'logwin:196:0.003:1.5', 'logwin:196:0.003:3', 'span:0.2::3', 'span:0.2::1.5'];
const CHAR = { peak: (w) => w.peak, onset: (w) => w.on50, mid: (w) => w.mid, duration: (w) => w.dur, height: (w) => Math.log(w.height) };

const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => (a.length ? sum(a) / a.length : NaN);
const answers = () => JSON.parse(readFileSync(join(HERE, 'answers.json'), 'utf8'));
// One name per setup, with the tool's defaults filled in; an agent's own function is named after the agent.
export function nameOf(a) {
  const [m, v, k, P] = a.answer.setup.split(':'), fold = Number(P) || 2;
  if (m === 'custom') return `custom:${a.id}::${fold}`;
  return `${m}:${Number(v)}:${METHODS[m].log ? Number(k) || 0.01 : ''}:${fold}`;
}
const H = { daily, loess: loessPredict, METHODS, whittaker, remlFit, offset, median, quantile };
function fitter(name, own) {
  const [m, v, k, P] = name.split(':'), f = m === 'custom' ? new Function(`return (${own[v].trim().replace(/;$/, '')})`)() : null;
  return (x, y) => waves(f ? f(x, y, H) : METHODS[m].fit(x, y, Number(v), Number(k) || 0.01), x[0], Number(P) || 2);
}
const gap = (x) => median(x.slice(1).map((d, i) => d - x[i]));
const thin = (x, y) => { const k = []; let next = -Infinity; x.forEach((t, i) => { if (t >= next) { k.push(i); next = x[0] + 7 * (Math.floor((t - x[0]) / 7) + 1); } }); return [k.map((i) => x[i]), k.map((i) => y[i])]; };
const halves = (x, y) => [0, 1].map((h) => x.map((_, j) => j).filter((j) => j % 2 === h)).map((j) => [j.map((q) => x[q]), j.map((q) => y[q])]);
function halfCost(f, x, y) { // disagreement between two halves of the samples: [cost, waves]
  const h = halves(x, y), [ca, cb] = h.map(([t]) => covered(t)), r = compare(f(...h[0]), f(...h[1]), (d) => ca(d) && cb(d), 42);
  const sq = (g) => sum(r.pairs.map(([a, b]) => (g(a) - g(b)) ** 2));
  return [r.cost, r.pairs.length + (r.miss + r.extra) / 2, r.pairs.length, sq((w) => w.peak), sq((w) => w.mid), sq((w) => w.on50)];
}
// Sums needed for error, sensitivity, PPV, bias and SD. Costs for the three cut-offs.
const blank = () => ({ n: 0, miss: 0, extra: 0, cost: [0, 0, 0], c: Object.fromEntries(Object.keys(CHAR).map((k) => [k, [0, 0, 0]])) });
function add(s, truth, found, ok) {
  CUTS.forEach((cut, q) => {
    const r = compare(truth, found, ok, cut);
    s.cost[q] += r.cost;
    if (q) return;
    s.n += r.n; s.miss += r.miss; s.extra += r.extra;
    for (const [k, g] of Object.entries(CHAR)) for (const [t, w] of r.pairs) { const d = g(w) - g(t); if (Number.isFinite(d)) { s.c[k][0]++; s.c[k][1] += d; s.c[k][2] += d * d; } }
  });
}

// ─── Worker: one part ────────────────────────────────────────────────────────
function work(D, idx, p, names, own) {
  const F = Object.fromEntries(names.map((n) => [n, fitter(n, own)])), P = JSON.parse(readFileSync(join(HERE, 'parts', `p${String(p + 1).padStart(2, '0')}.json`), 'utf8'));
  const series = idx.map((i, q) => {
    const s = D.sites[i], years = (s.x.at(-1) - s.x[0]) / 365.25, okS = covered(s.x), T = sims(D, i, TEST_REPS, 1).map((o) => ({ ...o, ok: covered(o.x) })), L = P.series[q].sims.map((o) => ({ ...o, ok: covered(o.x) }));
    const out = { site: s.id, years, days: gap(s.x), test: {}, train: {}, key: {} };
    for (const n of names) for (const [k, S] of [['test', T], ['train', L]]) {
      const r = (out[k][n] = {});
      for (const o of S) add(r[o.set] ??= blank(), o.truth, F[n](o.x, o.y), o.ok);
    }
    for (const n of KEY) {
      const f = F[n], k = (out.key[n] = { noise: 0, full: {}, last: {}, dense: {}, week: {}, simHalf: [0, 0] });
      for (let r = 1; r <= NOISE_REPS; r++) k.noise += f(s.x, noiseOnly(D, i, r)).filter((w) => okS(w.peak)).length / NOISE_REPS;
      for (const [j, o] of T.entries()) {
        if (o.x.at(-1) - o.x[0] >= 730) { const c = o.x.findIndex((t) => t > o.x.at(-1) - 365), x = o.x.slice(c); if (x.length >= 20) { const ok = covered(x); add(k.last[o.set] ??= blank(), o.truth, f(x, o.y.slice(c)), ok); add(k.full[o.set] ??= blank(), o.truth, f(o.x, o.y), ok); } }
        if (gap(o.x) <= 3.5) { const [x, y] = thin(o.x, o.y), ok = covered(x); add(k.week[o.set] ??= blank(), o.truth, f(x, y), ok); add(k.dense[o.set] ??= blank(), o.truth, f(o.x, o.y).filter((w) => w.peak >= x[0] && w.peak <= x.at(-1)), ok); }
        if (j % 3 === 0) { const [c, m] = halfCost(f, o.x, o.y); k.simHalf[0] += c; k.simHalf[1] += m; }
      }
      k.half = halfCost(f, s.x, s.y);
      k.found = f(s.x, s.y).filter((w) => okS(w.peak)).map((w) => [w.peak, Math.round(w.dur), w.mid]);
    }
    out.jan22 = okS(Date.parse('2022-01-15') / 864e5); // is the winter wave of 2021-22 inside the record?
    const z = s.y.map((v) => Math.log(v + offset(s.y, 0.02)));
    out.lambda = Math.log10(remlFit(s.x, z, s.x[0], s.x.at(-1) - s.x[0] + 1, 10).lambda);
    return out;
  });
  for (const n of KEY) { // lag of a site behind the others of its part, wave by wave, as in tool.mjs
    for (const [name, c] of [['lag', 0], ['lagMid', 2]]) {
      const W = series.map((o) => o.key[n].found.map((w) => w[c]));
      series.forEach((o, i) => {
        const l = W[i].map((d) => { const v = W.flatMap((w, j) => (series[j].site === o.site || !w.length ? [] : [w.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a)) - d])).filter((t) => Math.abs(t) <= 42); return v.length >= 2 ? -median(v) : null; }).filter((v) => v != null);
        let xy = 0, xx = 0, m = 0;
        for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { xy += l[a] * l[b]; xx += (l[a] ** 2 + l[b] ** 2) / 2; m++; }
        o.key[n][name] = [xy, xx, m];
      });
    }
  }  return series;
}

// ─── Statistics ──────────────────────────────────────────────────────────────
// S: [{ sets }] one entry per series. Pooled within each simulated set, then the mean of the sets.
function err(S, q = 0) {
  const by = {};
  for (const r of S) for (const [k, s] of Object.entries(r)) { const b = (by[k] ??= [0, 0]); b[0] += s.cost[q]; b[1] += s.n; }
  return mean(Object.values(by).filter((b) => b[1]).map((b) => b[0] / b[1]));
}
function detail(S) {
  const t = blank();
  for (const r of S) for (const s of Object.values(r)) { t.n += s.n; t.miss += s.miss; t.extra += s.extra; for (const k of Object.keys(CHAR)) for (let j = 0; j < 3; j++) t.c[k][j] += s.c[k][j]; }
  const f = t.n - t.miss;
  return { error: err(S), sens: f / t.n, ppv: f / (f + t.extra), ...Object.fromEntries(Object.entries(t.c).map(([k, [n, a, b]]) => [k, { bias: a / n, sd: Math.sqrt(b / n - (a / n) ** 2) }])) };
}
// Bootstrap over sites: all series of a site are drawn together. stat(list of series) -> number.
function boot(S, stat, B = 2000, seed = 5) {
  const g = Object.values(Object.groupBy(S, (s) => s.site)), r = rng(seed), v = [];
  for (let b = 0; b < B; b++) { const t = stat(Array.from({ length: g.length }, () => g[Math.floor(r() * g.length)]).flat()); if (Number.isFinite(t)) v.push(t); }
  return { est: stat(S), ci: [quantile(v, 0.025), quantile(v, 0.975)] };
}
const ratio = (S, a, b, k = 'test', q = 0, B = 2000) => boot(S, (T) => err(T.map((s) => s[k][a]), q) / err(T.map((s) => s[k][b]), q), B);

async function main() {
  const A = answers(), done = A.filter((a) => a.status === 'finished'), D = load(), parts = split(D.sites);
  const own = Object.fromEntries(done.filter((a) => /^custom/.test(a.answer.setup)).map((a) => [a.id, a.own])), names = [...new Set([...done.map(nameOf), ...KEY, ...EXTRA])];
  let raw;
  if (process.argv.includes('--reuse') && existsSync(RAW)) raw = JSON.parse(readFileSync(RAW, 'utf8'));
  else {
    raw = [];
    const todo = parts.map((_, p) => p).sort((a, b) => sum(parts[b].idx.map((i) => D.sites[i].x.length)) - sum(parts[a].idx.map((i) => D.sites[i].x.length)));
    await Promise.all(Array.from({ length: 12 }, () => new Promise((ok, no) => {
      const w = fork(import.meta.filename, ['--part']), next = () => { const p = todo.shift(); if (p == null) { w.disconnect(); ok(); } else w.send({ p, names, own }); };
      w.on('message', (m) => { if (m.ready) return next(); raw[m.p] = m.series; process.stdout.write('.'); next(); });
      w.on('exit', (c) => { if (c) no(new Error('a child process failed')); });
    })));
    writeFileSync(RAW, JSON.stringify(raw));
  }
  const S = raw.flatMap((list, p) => list.map((s) => ({ ...s, part: p, virus: parts[p].virus }))), viruses = [...new Set(parts.map((p) => p.virus))], ofVirus = (v) => S.filter((s) => s.virus === v);
  const kind = (n) => (/^(reml|whit|whitd|shared)/.test(n) ? 'spline' : /^custom/.test(n) ? 'blend' : 'loess');

  // 1. Tallies
  const virusOf = (a) => parts[Number(a.part.slice(1)) - 1].virus, count = (L, f) => Object.fromEntries(Object.entries(Object.groupBy(L, f)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]));
  const Q = { kind: (a) => kind(nameOf(a)), method: (a) => nameOf(a).split(':')[0], dashboard: (a) => a.answer.dashboard, family: (a) => a.answer.family, outcome: (a) => a.answer.outcome, scope: (a) => a.answer.scope, compare: (a) => a.answer.compare, fold: (a) => nameOf(a).split(':')[3] };
  const tally = Object.fromEntries(Object.entries(Q).map(([k, f]) => [k, { all: count(done, f), group: Object.fromEntries(Object.entries(Object.groupBy(done, (a) => a.group)).map(([g, L]) => [g, count(L, f)])), virus: Object.fromEntries(viruses.map((v) => [v, count(done.filter((a) => virusOf(a) === v), f)])) }]));

  // 2. Setups on kept-back series
  const users = Object.groupBy(done, nameOf), sc = (L, n, k = 'test') => err(L.map((s) => s[k][n]));
  const setups = names.map((n) => ({ name: n, kind: kind(n), votes: users[n]?.length || 0, ...detail(S.map((s) => s.test[n])), vsRef: ratio(S, n, REF), vsDash: ratio(S, n, DASH), virus: Object.fromEntries(viruses.map((v) => [v, sc(ofVirus(v), n)])) })).sort((a, b) => a.error - b.error);
  const agents = done.map((a) => {
    const n = nameOf(a), p = Number(a.part.slice(1)) - 1, mine = S.filter((s) => s.part === p), rest = S.filter((s) => s.part !== p), same = rest.filter((s) => s.virus === virusOf(a)), z = a.answer, r2 = (v) => Number(v.toFixed(3));
    return { id: a.id, group: a.group, role: a.role, part: a.part, virus: virusOf(a), setup: n, runs: a.runs, said: z.error, dashSaid: z.dashError, train: r2(sc(mine, n, 'train')), dashTrain: r2(sc(mine, DASH, 'train')), own: r2(sc(mine, n) / sc(mine, DASH)), ownRef: r2(sc(mine, n) / sc(mine, REF)), rest: r2(sc(rest, n) / sc(rest, DASH)), restRef: r2(sc(rest, n) / sc(rest, REF)), sameRef: r2(sc(same, n) / sc(same, REF)), family: z.family, outcome: z.outcome, scope: z.scope, compare: z.compare, confidence: z.confidence, why: z.why, against: z.against, unusual: z.unusual };
  });
  // One setup for all against one per virus: chosen on the agents' series, scored on the kept-back ones.
  const pool = Object.keys(users), pick = (L) => pool.reduce((a, b) => (sc(L, b, 'train') < sc(L, a, 'train') ? b : a)), one = pick(S), per = Object.fromEntries(viruses.map((v) => [v, pick(ofVirus(v))]));
  const scope = { one, per, ratio: boot(S, (T) => err(T.map((s) => s.test[per[s.virus]])) / err(T.map((s) => s.test[one]))), oneVsRef: ratio(S, one, REF), byVirus: Object.fromEntries(viruses.map((v) => [v, ratio(ofVirus(v), per[v], one)])) };

  // 3. Data or background: share of pairs with the same answer
  const pairs = done.flatMap((a, i) => done.slice(i + 1).map((b, j) => [i, i + 1 + j])), isPart = pairs.filter(([i, j]) => done[i].part === done[j].part), isGroup = pairs.filter(([i, j]) => done[i].group === done[j].group), isVirus = pairs.filter(([i, j]) => done[i].part !== done[j].part && virusOf(done[i]) === virusOf(done[j]));
  const r = rng(9), agreement = Object.fromEntries(Object.entries(Q).filter(([k]) => k !== 'dashboard').map(([k, f]) => {
    const v = done.map(f), share = (P, w) => P.reduce((n, [i, j]) => n + (w[i] === w[j]), 0) / P.length, obs = { part: share(isPart, v), group: share(isGroup, v), virus: share(isVirus, v), all: share(pairs, v) }, over = { part: 0, group: 0, inVirus: 0 }, B = 5000;
    const byV = viruses.map((u) => done.map((_, i) => i).filter((i) => virusOf(done[i]) === u));
    const mix = (idx, w) => { const t = idx.map((i) => w[i]); for (let i = t.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [t[i], t[j]] = [t[j], t[i]]; } const u = [...w]; idx.forEach((i, q) => { u[i] = t[q]; }); return u; };
    for (let b = 0; b < B; b++) {
      const w = mix(done.map((_, i) => i), v), u = byV.reduce((t, idx) => mix(idx, t), v);
      over.part += share(isPart, w) >= obs.part; over.group += share(isGroup, w) >= obs.group; over.inVirus += share(isPart, u) >= obs.part;
    }
    return [k, { ...obs, p: Object.fromEntries(Object.entries(over).map(([q, n]) => [q, (n + 1) / (B + 1)])) }];
  }));

  // 4. Tests of single arguments
  const tests = {};
  const shift = (T, n, a, b, c) => detail(T.map((s) => s.key[n][a]))[c].bias - detail(T.map((s) => s.key[n][b]))[c].bias, col = (f) => Object.fromEntries(KEY.map((n) => [n, f(n)])), has = (k) => S.filter((s) => Object.keys(s.key[DASH][k]).length);
  const L = has('last'), W = has('week');
  tests.record = { series: L.length, ...col((n) => ({ duration: boot(L, (T) => shift(T, n, 'last', 'full', 'duration'), 500), full: err(L.map((s) => s.key[n].full)), last: err(L.map((s) => s.key[n].last)) })) };
  tests.weekly = { series: W.length, ...col((n) => ({ onset: boot(W, (T) => shift(T, n, 'week', 'dense', 'onset'), 500), dense: err(W.map((s) => s.key[n].dense)), week: err(W.map((s) => s.key[n].week)) })) };
  tests.noise = col((n) => boot(S, (T) => sum(T.map((s) => s.key[n].noise)) / sum(T.map((s) => s.years)), 500));
  const half = (T, n, k = 'half') => sum(T.map((s) => s.key[n][k][0])) / sum(T.map((s) => s.key[n][k][1]));
  tests.half = Object.fromEntries([['all', S], ...viruses.map((v) => [v, ofVirus(v)])].map(([v, T]) => [v, col((n) => ({ observed: half(T, n), waves: sum(T.map((s) => s.key[n].half[1])), vsDash: boot(T, (U) => half(U, n) / half(U, DASH), 1000), simulated: half(T, n, 'simHalf'), error: sc(T, n) }))]));
  tests.lagMid = Object.fromEntries([['seasonal', S.filter((s) => s.virus !== 'SARS-CoV-2')], ['SARS-CoV-2', ofVirus('SARS-CoV-2')]].map(([v, T]) => [v, col((n) => boot(T, (U) => sum(U.map((s) => s.key[n].lagMid[0])) / sum(U.map((s) => s.key[n].lagMid[1])), 1000))]));
  tests.lag = Object.fromEntries([['all', S], ['seasonal', S.filter((s) => s.virus !== 'SARS-CoV-2')], ['SARS-CoV-2', ofVirus('SARS-CoV-2')]].map(([v, T]) => [v, col((n) => ({ ...boot(T, (U) => sum(U.map((s) => s.key[n].lag[0])) / sum(U.map((s) => s.key[n].lag[1])), 1000), pairs: sum(T.map((s) => s.key[n].lag[2])) }))]));
  const C = ofVirus('SARS-CoV-2'), J = C.filter((s) => s.jan22), a22 = Date.parse('2021-12-15') / 864e5, b22 = Date.parse('2022-02-28') / 864e5;
  tests.merge = { series: C.length, winter: J.length, ...col((n) => { const w = C.flatMap((s) => s.key[n].found); return { waves: w.length, perYear: w.length / sum(C.map((s) => s.years)), long: w.filter((o) => o[1] > 180).length / w.length, winter: J.filter((s) => s.key[n].found.some(([d]) => d >= a22 && d <= b22)).length / J.length }; }) };
  const inWinter = (n) => (s) => s.key[n].found.some(([d]) => d >= a22 && d <= b22), share22 = (T, n) => T.filter(inWinter(n)).length / T.length;
  tests.merge.vsRef = col((n) => boot(J, (T) => share22(T, n) - share22(T, REF), 1000));
  tests.merge.days = b22 - a22 + 1;
  tests.siteNoise = Object.fromEntries([DASH, REF, 'reml:3:0.02:2', 'whit:4:0.02:2'].map((n) => { const d = detail(C.map((s) => (s.test[n].S3 ? { S3: s.test[n].S3 } : {}))); return [n, { sens: d.sens, ppv: d.ppv, error: d.error }]; })); // SARS-CoV-2, noise measured at the site
  tests.floor = Object.fromEntries([3, 4, 4.5].map((f) => [f, S.filter((s) => s.lambda < f).length / S.length]));
  tests.floorRatio = { none: ratio(S, 'reml:1:0.02:2', 'reml:3:0.02:2'), fixed: ratio(S, 'whit:4:0.02:2', 'reml:3:0.02:2') };
  const silent = ['whit:6.5:0.02:2', 'whit:5:0.02:2', 'reml:3:0.02:3', ...KEY];
  tests.silence = Object.fromEntries(silent.map((n) => [n, { ...Object.fromEntries(CUTS.map((c, q) => [c, err(S.map((s) => s.test[n]), q)])), sens: detail(S.map((s) => s.test[n])).sens, cov: detail(C.map((s) => s.test[n])).sens, covError: sc(C, n) }]));
  tests.cutRatio = Object.fromEntries(CUTS.map((c, q) => [c, { ref: ratio(S, REF, DASH, 'test', q), spline: ratio(S, 'reml:3:0.02:2', REF, 'test', q) }]));
  tests.fold = Object.fromEntries([['reml:3:0.02:1.5', 'reml:3:0.02:2'], ['reml:3:0.02:3', 'reml:3:0.02:2'], ['logwin:196:0.003:1.5', REF], ['logwin:196:0.003:3', REF]].map(([a, b]) => [a, ratio(S, a, b)]));
  tests.dash3 = ratio(S, REF, 'span:0.2::3'); // 3-fold, as tuned in the published analysis
  // Midpoint against peak date: SD of the error among detected waves, per virus.
  const sdRatio = (n) => (T) => { const d = detail(T.map((s) => s.test[n])); return d.mid.sd / d.peak.sd; };
  tests.mid = Object.fromEntries(['all', 'seasonal', ...viruses].map((v) => { const T = v === 'all' ? S : v === 'seasonal' ? S.filter((s) => s.virus !== 'SARS-CoV-2') : ofVirus(v); return [v, Object.fromEntries([DASH, REF, 'reml:3:0.02:2'].map((n) => { const d = detail(T.map((s) => s.test[n])); return [n, { ratio: boot(T, sdRatio(n), 1000), ...Object.fromEntries(Object.keys(CHAR).map((k) => [k, d[k]])) }]; }))]; }));

  // The same in each simulated set, and between two halves of the observed samples (no simulation involved).
  const seasonal = S.filter((s) => s.virus !== 'SARS-CoV-2'), only = (T, q) => T.map((s) => ({ ...s, test: Object.fromEntries([DASH, REF, 'reml:3:0.02:2'].map((n) => [n, s.test[n][q] ? { [q]: s.test[n][q] } : {}])) }));
  tests.midSet = Object.fromEntries([['seasonal', seasonal, ['S1', 'S2']], ['SARS-CoV-2', C, ['S1', 'S2', 'S3']]].map(([v, T, sets]) => [v, Object.fromEntries(sets.map((q) => { const d = detail(only(T, q).map((s) => s.test[REF])); return [q, { peak: d.peak.sd, mid: d.mid.sd }]; }))]));
  const hsd = (T, n, j) => Math.sqrt(sum(T.map((s) => s.key[n].half[j])) / sum(T.map((s) => s.key[n].half[2])));
  tests.midHalf = Object.fromEntries([['seasonal', seasonal], ['SARS-CoV-2', C]].map(([v, T]) => [v, col((n) => ({ waves: sum(T.map((s) => s.key[n].half[2])), peak: hsd(T, n, 3), mid: hsd(T, n, 4), onset: hsd(T, n, 5), ratio: boot(T, (U) => hsd(U, n, 4) / hsd(U, n, 3), 1000) }))]));

  // 5. Quoted numbers, and how often an argument was used (matched by words, so approximate)
  const near = (a, b) => Math.abs(a - b) <= 0.0151, said = { error: agents.filter((a) => near(a.said, a.train)).length, dash: agents.filter((a) => near(a.dashSaid, a.dashTrain)).length, off: agents.filter((a) => !near(a.said, a.train) || !near(a.dashSaid, a.dashTrain)).map((a) => [a.id, a.setup, a.said, a.train, a.dashSaid, a.dashTrain]) };
  const WORDS = { record: /last[- ](year|365)|record length|share of (the )?samples|share-of/i, silence: /detecting nothing|silence|rewards|barely (beats|below)|only \d+% of (true |simulated )?waves|finds (just|only)/i, half: /hal(f|ves)/i, lag: /lag|early or late/i, tie: /\bti(e|es|ed)\b|within chance|indistinguishable/i, noise: /false waves|false noise|noise waves/i, merge: /merge|fuse|oversmooth|single waves? of|one wave lasting|erases|hides real|vanishes|disappears/i, weekly: /weekly[^.;]*onset|onset[^.;]*weekly/i, floor: /floor/i, halfDash: /hal(f|ves)[^.;]*dashboard|dashboard[^.;]*hal(f|ves)/i, flip: /(correlation|repeatab|consistency|pattern|lags?)[^.;]*(depends|flips|swings|swung)|depends on the smoother/i };
  const words = Object.fromEntries(Object.entries(WORDS).map(([k, re]) => [k, done.filter((a) => re.test(`${a.answer.why} ${a.answer.against} ${a.answer.unusual}`)).length]));
  const T = A.filter((o) => o.from).flatMap((o) => [[o.from, 1], [o.to, -1]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let now = 0, most = 0;
  for (const [, d] of T) most = Math.max(most, now += d);

  const R = { title: 'Recovery of epidemic wave characteristics: majority and minority findings of 200 AI analysts', dataAsOf: D.snap.generatedAt, ranAt: new Date().toISOString(), counts: { started: A.length, finished: done.length, odd: A.filter((a) => a.odd?.length).length, over: done.filter((a) => a.runs > 20).length, runs: median(done.map((a) => a.runs)), most, minutes: (Date.parse(T.at(-1)[0]) - Date.parse(T[0][0])) / 6e4, parts: parts.length, series: S.length, sites: new Set(S.map((s) => s.site)).size, perPart: [Math.min(...raw.map((l) => l.length)), Math.max(...raw.map((l) => l.length))], tested: sum(S.map((s) => sum(Object.values(s.test[REF]).map(() => TEST_REPS)))), setups: pool.length, confidence: median(done.map((a) => a.answer.confidence)) }, tally, setups, scope, agreement, tests, said, words, agents };
  const text = JSON.stringify(R, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(5)) : v));
  mkdirSync(join(OUT, 'wave-panel'), { recursive: true });
  writeFileSync(join(OUT, 'wave-panel', 'results.json'), `${text}\n`);
  const file = join(OUT, 'index.json'), list = JSON.parse(readFileSync(file, 'utf8')), at = list.findIndex((a) => a.id === 'wave-panel');
  const entry = { id: 'wave-panel', title: R.title, summary: 'Repeat of the wave characteristics analysis by 200 automated analysts, each with a different background and only part of the data. Majority and minority conclusions were counted and tested on all data.', dataAsOf: R.dataAsOf, ranAt: R.ranAt };
  if (at < 0) list.unshift(entry); else list[at] = entry;
  writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  console.log(`\n${text.length} bytes`);
}

if (process.argv[2] === '--part' && process.send) {
  const D = load(), P = split(D.sites);
  process.on('message', ({ p, names, own }) => process.send({ p, series: work(D, P[p].idx, p, names, own) }));
  process.send({ ready: true });
} else if (import.meta.filename === process.argv[1]) await main();
