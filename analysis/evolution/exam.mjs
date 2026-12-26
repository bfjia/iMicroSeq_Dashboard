// Evolution tournament: final exam of the champion against the REML spline on series no agent has seen, checks, and tallies.
// Rules: PLAN.md. Writes public/analysis/evolution/results.json and its index entry.
// Usage: node analysis/evolution/exam.mjs series    (simulates the series of the exam)
//        node analysis/evolution/exam.mjs run       (runs all finders; finished parts are kept in arena/)
//        node analysis/evolution/exam.mjs post      (post hoc: the champion without data from neighbouring sites)
//        node analysis/evolution/exam.mjs           (statistics)
import { readFileSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { simulated, observed, withNeighbours, noiseOnly, WINTER, DIST } from '../bayes-panel/make.mjs';
import { errors } from '../bayes-panel/setups.mjs';
import { match } from '../wave-characteristics/lib.mjs';
import { AGENTS, ROUNDS } from './brief.mjs';
import { HERE, ARENA, STREAM, REML, LOESS, BEST, GROUPS, load, half, series, shards, run, ratio, read, sum, mean, quantile, median, rng, covered } from './arena.mjs';
import { forge } from './forge.mjs';

const OUT = join(HERE, '..', '..', 'public', 'analysis'), REPS = 5, PER_FORGERY = 60, MIN_YEARS = (s) => (s.x.at(-1) - s.x[0]) / 365.25;
export const TITLE = 'Evolution of wave finders for SARS-CoV-2 in wastewater: a tournament of 200 AI agents';
const champion = () => read('rounds/champion.json'), forgers = () => AGENTS.filter((a) => a.task === 'forger').map((a) => ({ a, e: read(`entries/${a.id}/final.json`) })).filter((f) => f.e);
const blank = { peers: [], slopes: null, truth: [] };

// ─── Series ──────────────────────────────────────────────────────────────────
if (process.argv[2] === '--exam-child') {
  const [k, n, name] = [Number(process.argv[3]), Number(process.argv[4]), process.argv[5]], L = load(), mine = (i) => i % n === k;
  let S;
  if (name === 'exam') S = series(L, STREAM.exam, REPS, () => true, null, k, n);
  else if (name === 'distance') S = L.S.flatMap((s, i) => (mine(i) ? simulated(L, i, STREAM.exam, 3, ['D']).filter((o) => /^D/.test(o.set)).map((o) => ({ ...o, ...blank, truth: o.truth, site: s.id })) : []));
  else if (name === 'dense') { // the same waves, sampled daily with the smallest noise used (SD 0.2): what remains to be gained
    const S2 = L.S.map((s) => { const x = Array.from({ length: s.x.at(-1) - s.x[0] + 1 }, (_, i) => s.x[0] + i); return { ...s, x, y: x.map((t) => 2 + Math.sin(t / 50)) }; }), L2 = { ...L, S: S2, D: { ...L.D, sites: S2 } };
    S = S2.flatMap((s, i) => (mine(i) ? simulated(L2, i, STREAM.exam, 1, ['O1', 'W2']).filter((o) => /^(O1|W2)$/.test(o.set)).map((o) => ({ ...o, ...blank, truth: o.truth, site: s.id })) : []));
  } else { // observed series, their halves, and pure noise at their dates
    const O = observed(L), N = withNeighbours(O, (_, i) => mine(i));
    S = N.flatMap((o) => { const p = o.peers.map((q) => ({ x: O[q].x, y: O[q].y })), z = { site: o.site, series: o.i, truth: [], peers: p, slopes: o.slopes }, part = (h) => { const j = o.x.map((_, i) => i).filter((i) => i % 2 === h); return { x: j.map((i) => o.x[i]), y: j.map((i) => o.y[i]) }; }; return [{ ...z, set: 'REAL', x: o.x, y: o.y }, { ...z, set: 'HALF0', ...part(0) }, { ...z, set: 'HALF1', ...part(1) }, ...[0, 1, 2].map((r) => ({ ...z, ...blank, set: 'NOISE', x: o.x, y: noiseOnly(L.D, L.D.sites.indexOf(L.S[o.i]), STREAM.exam + 3 * r) }))]; });
  }
  process.send(S, () => process.disconnect());
}
async function makeSeries() {
  for (const name of ['exam', 'distance', 'dense', 'real']) if (!existsSync(join(ARENA, `${name}.json`))) console.log(name, (await shards('--exam-child', name)).length, 'series');
  if (existsSync(join(ARENA, 'forged.json'))) return;
  const F = forgers(), parts = await Promise.all(Array.from({ length: 10 }, (_, k) => forge(F.filter((_, i) => i % 10 === k).map(({ a, e }) => ({ code: e.code, stream: STREAM.forgeExam, salt: Number(a.id.slice(1)), n: PER_FORGERY, set: a.target === 'spline' ? 'FS' : 'FC', from: a.id })), 600e3)));
  writeFileSync(join(ARENA, 'forged.json'), JSON.stringify(parts.flat().flatMap((p) => p.series)));
  writeFileSync(join(ARENA, 'forged-failed.json'), JSON.stringify(parts.flat().filter((p) => !p.ok).map((p) => ({ from: p.series[0]?.from, why: p.why ?? p.checks ?? null }))));
  console.log('forged', parts.flat().flatMap((p) => p.series).length, 'series; generators that pass the checks on the new records:', parts.flat().filter((p) => p.ok).length, 'of', F.length);
}
async function runAll() {
  const c = champion(), pool = read('rounds/r4.json').table.filter((t) => t.id !== c.id && t.id !== 'T000').map((t) => t.id), key = [{ id: 'reml', name: REML }, { id: 'loess', name: LOESS }, { id: 'near', name: BEST }, { id: c.id, code: c.code }], more = pool.map((id) => ({ id, code: read(`entries/${id}/final.json`).code }));
  // Best finders of the earlier rounds, to show the course of the evolution on the exam.
  const old = [1, 2, 3].map((k) => read(`rounds/r${k}.json`).table.find((t) => t.id !== 'T000' && !t.slow).id).filter((id) => id !== c.id && !pool.includes(id)).map((id) => ({ id, code: read(`entries/${id}/final.json`).code }));
  for (const [name, jobs, keep] of [['exam', [...key, ...more, ...old], false], ['forged', [...key, ...more, ...old], false], ['distance', key, false], ['dense', key, false], ['real', key, true]]) for (let i = 0; i < jobs.length; i += 6) {
    const f = join(ARENA, `rows-${name}-${i / 6}.json`);
    if (existsSync(f)) continue;
    const R = await run(join(ARENA, `${name}.json`), jobs.slice(i, i + 6).map((j) => ({ ...j, keep: keep || name === 'exam' && key.includes(j), lag: key.includes(j) })), { children: 12, limit: 2400e3 });
    writeFileSync(f, JSON.stringify(R.map(({ ms, ...r }) => ({ ...r, ms: Math.round(10 * ms) / 10 }))));
    console.log(name, jobs.slice(i, i + 6).map((j) => j.id).join(' '));
  }
}

// ─── Statistics ──────────────────────────────────────────────────────────────
// Post hoc, chosen after the exam: the champion lost part of the true lead or lag of a site, so it is also run without neighbours.
export const OWN = 'own';
async function postHoc() {
  const c = champion(), job = { id: OWN, code: `(x, y, near, H) => (${c.code.trim().replace(/;$/, '')})(x, y, { peers: [], slopes: null }, H)`, lag: true };
  for (const name of ['exam', 'forged', 'real']) { const R = await run(join(ARENA, `${name}.json`), [{ ...job, keep: name !== 'forged' }], { children: 12, limit: 2400e3 }); writeFileSync(join(ARENA, `rows-${name}-post.json`), JSON.stringify(R.map(({ ms, ...r }) => ({ ...r, ms: Math.round(10 * ms) / 10 })))); }
}
const pooled = (R, set) => { const L = R.filter((r) => r.set === set); return sum(L.map((r) => r.cost)) / sum(L.map((r) => r.n)); };
export const four = (R) => { const e = errors(R), fs = pooled(R, 'FS'), fc = pooled(R, 'FC'), forged = mean([fs, fc]); return { ordinary: e.ordinary, close: e.close, regional: e.regional, forged, spline: fs, champion: fc, three: e.error, error: mean([e.ordinary, e.close, e.regional, forged]) }; };
const rates = (R) => { const n = sum(R.map((r) => r.n)), hit = n - sum(R.map((r) => r.miss)), m = sum(R.map((r) => r.d)) / hit; return { waves: n, sens: hit / n, ppv: hit / (hit + sum(R.map((r) => r.extra))), bias: m, sd: Math.sqrt(sum(R.map((r) => r.dd)) / hit - m * m) }; };
const count = (L, f) => Object.fromEntries(Object.entries(Object.groupBy(L, f)).map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]));

function statistics() {
  const rows = (name) => { const out = []; for (let i = 0; existsSync(join(ARENA, `rows-${name}-${i}.json`)); i++) for (const r of JSON.parse(readFileSync(join(ARENA, `rows-${name}-${i}.json`), 'utf8'))) out.push(r); const f = join(ARENA, `rows-${name}-post.json`); if (existsSync(f)) out.push(...JSON.parse(readFileSync(f, 'utf8'))); return Object.groupBy(out, (r) => r.job); };
  const c = champion(), E = rows('exam'), F = rows('forged'), D = rows('distance'), Z = rows('dense'), O = rows('real'), L = load(), practised = half(L), KEY = ['reml', 'loess', 'near', c.id, OWN], isW = (r) => /^W[01]$/.test(r.set);
  D[OWN] = D[c.id]; Z[OWN] = Z[c.id]; // these series have no neighbours
  const all = Object.fromEntries(Object.keys(E).map((j) => [j, [...E[j].filter((r) => !isW(r)), ...F[j]]])), base = all.reml, vs = (j, by, n = 2000) => ratio(all[j], base, { by, n });
  const A = ROUNDS.flatMap((_, k) => AGENTS.filter((a) => a.round === k + 1)), R4 = read('rounds/r4.json');
  const finders = Object.keys(all).map((j) => { const T = all[j], e = four(T); return { id: j, name: read(`entries/${j}/final.json`)?.answer.name, ...e, ...rates(T), ms: mean(T.map((r) => r.ms)), failed: T.filter((r) => r.error).length, vsReml: vs(j, (R) => four(R).error, KEY.includes(j) ? 2000 : 500), vsReml3: vs(j, (R) => four(R).three, KEY.includes(j) ? 2000 : 500) }; }).sort((a, b) => a.error - b.error);
  const G = ['ordinary', 'close', 'regional', 'forged', 'spline', 'champion'], groups = Object.fromEntries(KEY.filter((j) => j !== 'reml').map((j) => [j, Object.fromEntries(G.map((g) => [g, vs(j, (R) => four(R)[g])]))]));
  const main = finders.find((f) => f.id === c.id), rule = { ...main.vsReml, groups: groups[c.id], met: main.vsReml.est <= 0.9 && main.vsReml.ci[1] < 1 && ['ordinary', 'close', 'regional', 'forged'].every((g) => groups[c.id][g].est <= 1) };
  const fresh = (T) => T.filter((r) => !practised.has(r.site)), double = (T) => T.map((r) => ({ ...r, cost: r.cost + 21 * (r.miss + r.extra) }));
  const broken = read('arena/forged-failed.json', []).map((f) => f.from), sound = (T) => T.filter((r) => !broken.includes(r.from)), fair = (R) => { const e = four(R); return mean([e.ordinary, e.close, e.regional, e.champion]); };
  const secondary = Object.fromEntries(KEY.filter((j) => j !== 'reml').map((j) => [j, { sound: ratio(sound(all[j]), sound(base), { by: (R) => four(R).error, n: 1000 }), championForgeriesOnly: ratio(all[j], base, { by: fair, n: 1000 }), newSites: ratio(fresh(all[j]), fresh(base), { by: (R) => four(R).error, n: 1000 }), double: ratio(double(all[j]), double(base), { by: (R) => four(R).error, n: 1000 }), generators: Object.fromEntries(['FS', 'FC'].map((q) => { const s = (T) => T.filter((r) => r.set === q).map((r) => ({ ...r, site: r.from })); return [q, ratio(s(F[j]), s(F.reml), { by: (R) => pooled(R, q), n: 1000 })]; })) }]));
  // Per generator: error of the spline and of the champion
  const made = forgers().map(({ a, e }) => { const of = (j) => { const T = F[j].filter((r) => r.from === a.id); return sum(T.map((r) => r.cost)) / sum(T.map((r) => r.n)); }; return { id: a.id, target: a.target, role: a.role, attempts: e.attempts, ...e.answer, reml: of('reml'), best: of(c.id), near: of('near') }; });
  // Checks without simulated curves
  const mid = (WINTER[0] + WINTER[1]) / 2, winter = (r) => +(r.found ?? []).some((p) => p >= WINTER[0] && p <= WINTER[1]), okX = L.S.map((s) => covered(s.x)), examX = JSON.parse(readFileSync(join(ARENA, 'exam.json'), 'utf8')).map((o) => (/^W[01]$/.test(o.set) ? covered(o.x)(mid) : false));
  const N = L.S.map((s) => ({ years: MIN_YEARS(s) })), years = sum(N.map((n) => n.years)), realFile = JSON.parse(readFileSync(join(ARENA, 'real.json'), 'utf8')), at = (T, set) => T.filter((r) => r.set === set).sort((p, q) => p.i - q.i);
  const halves = (T) => { const X = at(T, 'HALF0'), Y = at(T, 'HALF1'); return X.map((x, k) => { const y = Y[k], P = match(x.found, y.found, 42), un = x.found.length + y.found.length - 2 * P.length; return { site: x.site, set: 'O1', cost: sum(P.map(([i, j]) => Math.abs(x.found[i] - y.found[j]))) + 21 * un, n: P.length + un / 2 }; }); };
  const halfBy = (R) => sum(R.map((r) => r.cost)) / sum(R.map((r) => r.n)), H0 = halves(O.reml);
  const lag = (T) => { const P = T.filter((r) => r.lag).flatMap((r) => r.lag.map(([a, b]) => [r.site, a, b])), g = Object.values(Object.groupBy(P, (p) => p[0])), slope = (Q) => { const m = mean(Q.map((p) => p[1])); return 1 + sum(Q.map((p) => (p[1] - m) * p[2])) / sum(Q.map((p) => (p[1] - m) ** 2)); }, r = rng(3), v = Array.from({ length: 500 }, () => slope(g.map(() => g[Math.floor(r() * g.length)]).flat())); return { est: slope(P), ci: [quantile(v, 0.025), quantile(v, 0.975)] }; };
  const checks = Object.fromEntries(KEY.map((j) => { const real = at(O[j], 'REAL'), seen = real.filter((r) => okX[realFile[r.i].series](mid)), W = (q) => { const T = E[j].filter((r) => r.set === q && examX[r.i]); return mean(T.map(winter)); }, h = halves(O[j]); return [j, { winter: { observed: mean(seen.map(winter)), n: seen.length, present: W('W1'), absent: W('W0') }, perYear: sum(real.map((r) => r.found.length)) / years, noise: sum(at(O[j], 'NOISE').map((r) => r.found.length)) / 3 / years, half: { est: halfBy(h), vsReml: ratio(h, H0, { by: halfBy, n: 1000 }) }, lag: lag(E[j]), distance: Object.fromEntries(DIST.map((d) => [d, rates(D[j].filter((r) => r.set === `D${d}`))])), dense: { ordinary: pooled(Z[j], 'O1'), close: pooled(Z[j], 'W2'), usual: { ordinary: pooled(E[j], 'O1'), close: pooled(E[j], 'W2') } } }]; }));
  // The course of the evolution
  const base0 = errors(read('arena/reml-train.json')).error;
  const rounds = [1, 2, 3, 4].map((k) => { const r = read(`rounds/r${k}.json`), T = r.table.filter((t) => t.id !== 'T000'), born = T.filter((t) => t.born === k), e = born.map((t) => { const f = read(`entries/${t.id}/final.json`); return [f.practice / base0, t.ratio]; }); return { round: k, agents: ROUNDS[k - 1].n, submitted: born.length, best: { id: T[0].id, name: T[0].name, ratio: T[0].ratio, ci: T[0].ci, born: T[0].born }, median: median(born.map((t) => t.ratio)), better: born.filter((t) => t.ratio < 1).length, sure: born.filter((t) => t.ci[1] < 1).length, practice: median(e.map((v) => v[0])), unseen: median(e.map((v) => v[1])), guest: r.guest?.ratio ?? r.table.find((t) => t.id === 'T000')?.ratio ?? null, kept: r.kept?.map((o) => o.id) ?? [] }; });
  const parent = new Map([1, 2, 3].flatMap((k) => read(`rounds/r${k}.json`).next.map((n) => [n.id, n])));
  const line = (id, seen = new Set()) => { if (seen.has(id)) return []; seen.add(id); const p = parent.get(id); return [{ id, name: read(`entries/${id}/final.json`).answer.name, a: p?.a ?? null, b: p?.b ?? null, mode: p?.mode ?? null }, ...(p ? [...line(p.a, seen), ...line(p.b, seen)] : [])]; };
  // Answers
  const T = new Map([1, 2, 3, 4].flatMap((k) => read(`rounds/r${k}.json`).table.filter((t) => t.born === k).map((t) => [t.id, t]))), log = read('answers.json', []), extra = new Map(log.map((o) => [o.id, o]));
  const agents = A.map((a) => { const e = read(`entries/${a.id}/final.json`), t = T.get(a.id), p = parent.get(a.id); return e && t && { id: a.id, round: a.round, group: a.group, role: a.role, family: t.family, idea: a.idea ?? null, a: p?.a ?? null, b: p?.b ?? null, mode: p?.mode ?? null, attempts: e.attempts, ratio: t.ratio, ci: t.ci, sens: t.sens, ppv: t.ppv, kept: rounds[a.round - 1].kept.includes(a.id), ...e.answer }; }).filter(Boolean);
  const Q = ['helped', 'switch', 'limit', 'neighbours', 'close'], tally = { ...Object.fromEntries(Q.map((k) => [k, { all: count(agents, (a) => a[k]), round: Object.fromEntries([1, 2, 3, 4].map((r) => [r, count(agents.filter((a) => a.round === r), (a) => a[k])])) }])), ...Object.fromEntries(['kind', 'trust'].map((k) => [k, { all: count(made, (f) => f[k]), target: Object.fromEntries(['spline', 'champion'].map((t) => [t, count(made.filter((f) => f.target === t), (f) => f[k])])) }])) };
  const family = Object.entries(Object.groupBy(agents.filter((a) => a.round === 1), (a) => a.family)).map(([f, V]) => ({ family: f, n: V.length, best: Math.min(...V.map((v) => v.ratio)), median: median(V.map((v) => v.ratio)), better: V.filter((v) => v.ratio < 1).length, kept: V.filter((v) => v.kept).length, late: agents.filter((a) => a.round === 4 && a.family === f).length })).sort((a, b) => a.median - b.median);
  const list = read('arena/exam.json'), result = { title: TITLE, dataAsOf: L.D.snap.generatedAt, ranAt: new Date().toISOString(), champion: { id: c.id, family: c.family, ...c.answer, code: c.code, line: line(c.id), gate: R4.table.find((t) => t.id === c.id).ratio }, counts: { finders: agents.length, forgers: made.length, attempts: sum([...agents, ...made].map((a) => a.attempts)), odd: log.filter((o) => o.odd?.length).length, most: Math.max(0, ...log.map((o) => o.most ?? 0)), series: L.S.length, sites: new Set(L.S.map((s) => s.id)).size, practised: practised.size, broken: broken.length, examSeries: list.filter((o) => !/^W[01]$/.test(o.set)).length, forgedSeries: F.reml.length, waves: sum(base.map((r) => r.n)), selection: R4.reference.waves }, rule, finders, groups, secondary, checks, rounds, family, tally, forgeries: made.sort((p, q) => q.reml - p.reml), agents };
  mkdirSync(join(OUT, 'evolution'), { recursive: true });
  const text = JSON.stringify(result, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(4)) : v));
  writeFileSync(join(OUT, 'evolution', 'results.json'), `${text}\n`);
  const file = join(OUT, 'index.json'), I = JSON.parse(readFileSync(file, 'utf8')), k = I.findIndex((a) => a.id === 'evolution'), entry = { id: 'evolution', title: TITLE, summary: 'Automated agents invented, combined and altered their own methods for finding SARS-CoV-2 waves in four rounds, while others made misleading test records. The winner was compared with the current method on unseen data.', dataAsOf: result.dataAsOf, ranAt: result.ranAt };
  if (k < 0) I.unshift(entry); else I[k] = entry;
  writeFileSync(file, `${JSON.stringify(I, null, 2)}\n`);
  console.log(text.length, 'bytes; champion', c.id, c.answer.name, JSON.stringify(rule));
}
if (import.meta.filename === process.argv[1]) {
  if (process.argv[2] === 'series') await makeSeries();
  else if (process.argv[2] === 'run') await runAll();
  else if (process.argv[2] === 'post') await postHoc();
  else if (process.argv[2] === 'reset') rmSync(join(ARENA, 'forged.json'), { force: true });
  else if (process.argv[2] !== '--exam-child') statistics();
}
