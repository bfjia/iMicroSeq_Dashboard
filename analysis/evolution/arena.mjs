// Evolution tournament: simulated series for training, selection and the final exam, and the runner for wave finders
// written by agents. Rules: PLAN.md. Output: arena/*.json (not committed; seeded, so it repeats exactly).
// Usage: node analysis/evolution/arena.mjs            (training series and the selection series of four rounds)
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { setPriority, constants } from 'node:os';
import { rng, gauss, quantile, median, loessPredict } from '../loess-span/lib.mjs';
import { waves, daily, offset, diffSd, whittaker, remlFit, match, compare, covered } from '../wave-characteristics/lib.mjs';
import { observe, siteNoise } from '../wave-characteristics/sim.mjs';
import { load, simulated, regional } from '../bayes-panel/make.mjs';
import { grow, spline, pool, peaksOf, agree, DT } from '../bayes-panel/bayes.mjs';
import { score, errors, GROUPS, REML, LOESS, find } from '../bayes-panel/setups.mjs';

export const HERE = import.meta.dirname, ARENA = join(HERE, 'arena'), SEED = 20261228, BEST = 'near:0.6:0.8:2';
// Random numbers of the bayes panel end at stream 4. One stream per use, so that no series is seen twice.
export const STREAM = { train: 11, gate1: 12, gate2: 13, gate3: 14, gate4: 15, exam: 16, forge: 17, forgeExam: 18 }, GATE_REPS = 3, TRAIN_PER_SET = 75;
export const FORGED = ['FS', 'FC']; // forged against the spline, forged against the champion
export { REML, LOESS, GROUPS };

// ─── Series ──────────────────────────────────────────────────────────────────
// Half of the sites are used for training and selection; the others appear only in the final exam.
export function half(L) {
  const ids = [...new Set(L.S.map((s) => s.id))].sort(), r = rng(SEED);
  for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
  return new Set(ids.slice(0, ids.length >> 1));
}
const r4 = (v) => Number(v.toPrecision(5)), slim = (s) => s && { from: s.from, p: s.p.map((v) => v && v.map((q) => Number(q.toFixed(3)))) };
// want(site id): which sites. -> [{ set, site, x, y, truth, grey?, lag?, peers: [{ x, y }], slopes }]
export function series(L, stream, reps, want, sets = null, k = 0, n = 1) {
  const out = [];
  L.S.forEach((s, i) => { if (i % n === k && want(s.id)) for (const o of simulated(L, i, stream, reps, sets)) if (!/^D/.test(o.set)) out.push({ ...o, y: o.y.map(r4), site: s.id, peers: [], slopes: null }); });
  for (let rep = 0; rep < reps; rep++) {
    const W = regional(L, stream, rep), site = new Map([...new Set(W.map((s) => s.site))].map((id, j) => [id, j])), g = new Map(), first = (i) => { if (!g.has(i)) g.set(i, grow(W[i].x, W[i].y, { seed: i + 1 }).slopes); return g.get(i); };
    for (const s of W) if (site.get(s.site) % n === k && want(s.site)) out.push({ set: s.set, site: s.site, x: s.x, y: s.y.map(r4), truth: s.truth, grey: s.grey, lag: s.lag, peers: s.peers.map((p) => ({ x: W[p].x, y: W[p].y.map(r4) })), slopes: slim(pool(s.peers.map(first), s.x[0], Math.floor((s.x.at(-1) - s.x[0]) / DT) + 2)) });
  }
  return out;
}

// ─── Wave finders written by agents ──────────────────────────────────────────
export const H = {
  waves, daily, offset, diffSd, whittaker, remlFit, match, median, quantile, rng, gauss, loess: loessPredict,
  spline3: (x, y) => { const c = offset(y, 0.02), f = remlFit(x, y.map((v) => Math.log(v + c)), x[0], x.at(-1) - x[0] + 1, 1000).f; return Float64Array.from(f, (v) => Math.max(0, Math.exp(v) - c)); },
  grow, spline, peaksOf, agree,
};
// Words that would give access to anything but the series, or make a result change from run to run.
const BANNED = /\b(process|require|import|globalThis|constructor|eval|Function|Date|fetch|Worker|WebAssembly|setTimeout|setInterval|queueMicrotask|__proto__|prototype|SharedArrayBuffer|Atomics)\b|Math\s*\.\s*random|Math\s*\[/;
export function build(code) {
  const t = code.replace(/^\uFEFF/, '').trim().replace(/;$/, ''), bad = BANNED.exec(t);
  if (bad) throw new Error(`"${bad[0]}" is not allowed in a function.`);
  if (t.length > 16000) throw new Error(`The function has ${t.length} characters; 16,000 are allowed.`);
  return () => new Function('console', `"use strict"; return (${t});`)(undefined); // made again for every series: nothing can be kept between them
}
// -> waves [{ peak, on50, off50 }] of one series, whatever the function returned (a daily curve, dates or waves).
export function waveList(r, x) {
  if (r == null || typeof r.length !== 'number') throw new Error('The function must return a daily curve or a list of waves.');
  if (typeof r[0] === 'number' && r.length === x.at(-1) - x[0] + 1) { for (const v of r) if (!Number.isFinite(v)) throw new Error('The curve holds a value that is not a finite number.'); return waves(r, x[0], 2); }
  const W = Array.from(r, (w) => (typeof w === 'number' ? { peak: w } : { ...w })).sort((a, b) => a.peak - b.peak);
  for (const w of W) if (!Number.isFinite(w.peak)) throw new Error('A wave has no finite peak day.');
  return W;
}
export const copyOf = (o) => [[...o.x], [...o.y], { peers: o.peers.map((p) => ({ x: [...p.x], y: [...p.y] })), slopes: o.slopes }];

// Scores one setup (name of the bayes panel) or function on series k, k + n, ... of a file. Runs in a child without rights to write or start programs.
if (process.argv[2] === '--finder-child' && process.send) {
  process.on('message', ({ file, jobs, k, n }) => {
    const L = JSON.parse(readFileSync(file, 'utf8')), F = jobs.map((j) => (j.code ? build(j.code) : null)), out = [], cpu = jobs.map(() => [0, 0]);
    L.forEach((o, i) => {
      if (i % n !== k) return;
      jobs.forEach((j, q) => {
        const t0 = process.cpuUsage();
        let W, error = null;
        try { W = j.code ? waveList(F[q]()(...copyOf(o), H), o.x) : find(j.name, o, { seed: 1 }); } catch (e) { W = []; error = String(e?.message || e).slice(0, 200); }
        const u = process.cpuUsage(t0), ok = covered(o.x), s = score(o, W), d = s.pairs.map(([t, w]) => w.peak - t.peak);
        out.push({ job: j.id, i, set: o.set, site: o.site, from: o.from ?? null, cost: s.cost, n: s.n, miss: s.miss, extra: s.extra, d: d.reduce((a, b) => a + b, 0), dd: d.reduce((a, b) => a + b * b, 0), lag: o.lag != null && j.lag ? d.map((v) => [o.lag, v]) : undefined, found: j.keep ? W.filter((w) => ok(w.peak)).map((w) => w.peak) : undefined, error });
        cpu[q][0] += (u.user + u.system) / 1000; cpu[q][1]++;
      });
    });
    // Processor time, mean of all series: clock time would depend on what else the computer does.
    const ms = Object.fromEntries(jobs.map((j, q) => [j.id, cpu[q][0] / cpu[q][1]]));
    process.send({ out: out.map((r) => ({ ...r, ms: ms[r.job] })) }, () => process.disconnect());
  });
  process.send({ ready: true });
}
// jobs: [{ id, name | code }]. A run that takes too long is stopped. -> rows
export function run(file, jobs, { children = 2, limit = 300e3 } = {}) {
  return Promise.all(Array.from({ length: children }, (_, k) => new Promise((ok, no) => {
    const c = fork(join(HERE, 'arena.mjs'), ['--finder-child'], { execArgv: ['--permission', '--allow-fs-read=*', '--no-warnings'], stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
    try { setPriority(c.pid, constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* already ended */ } // the computer stays usable
    let err = '', done = false;
    const timer = setTimeout(() => { done = true; c.kill(); no(new Error(`Stopped after ${limit / 1000} s: the function is too slow or does not end.`)); }, limit);
    c.stderr.on('data', (t) => { err += t; });
    c.on('message', (m) => (m.ready ? c.send({ file, jobs, k, n: children }) : (done = true, clearTimeout(timer), ok(m.out))));
    c.on('exit', () => { clearTimeout(timer); if (!done) no(new Error(err.split('\n').find((l) => /Error/.test(l)) || 'The function could not be run.')); });
  }))).then((p) => p.flat());
}
export const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => (a.length ? sum(a) / a.length : NaN);
// Error per group and their mean; sensitivity, share of reported waves that are real, peak date error.
export function summary(R) {
  const e = errors(R), n = sum(R.map((r) => r.n)), hit = n - sum(R.map((r) => r.miss)), extra = sum(R.map((r) => r.extra)), m = sum(R.map((r) => r.d)) / hit;
  return { ...e, waves: n, sens: hit / n, ppv: hit / (hit + extra), bias: m, sd: Math.sqrt(sum(R.map((r) => r.dd)) / hit - m * m), ms: mean(R.map((r) => r.ms)), failed: R.filter((r) => r.error).length, note: R.find((r) => r.error)?.error };
}
// Ratio of the errors of A and B (rows of the same series), bootstrap over sites.
export function ratio(A, B, { by = (R) => errors(R).error, n = 500, seed = 5 } = {}) {
  const ids = [...new Set(A.map((r) => r.site))], cell = (R) => { const m = new Map(ids.map((s) => [s, new Map()])); for (const r of R) { const c = m.get(r.site), q = c.get(r.set) ?? { set: r.set, cost: 0, n: 0 }; q.cost += r.cost; q.n += r.n; c.set(r.set, q); } return new Map([...m].map(([s, c]) => [s, [...c.values()]])); };
  const a = cell(A), b = cell(B), r = rng(seed), v = Array.from({ length: n }, () => { const k = ids.map(() => ids[Math.floor(r() * ids.length)]); return by(k.flatMap((s) => a.get(s))) / by(k.flatMap((s) => b.get(s))); }).filter(Number.isFinite);
  return { est: by(A) / by(B), ci: [quantile(v, 0.025), quantile(v, 0.975)] };
}
export const read = (f, d = null) => { try { return JSON.parse(readFileSync(join(HERE, f), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return d; throw e; } };

// ─── Build ───────────────────────────────────────────────────────────────────
const JOBS = [['train', 1], ['gate1', GATE_REPS], ['gate2', GATE_REPS], ['gate3', GATE_REPS], ['gate4', GATE_REPS]], CHILDREN = 20;
// Sharded build of any list of series; make(k, n) -> series.
export async function shards(arg, name, pick = (o) => o) {
  const parts = await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(process.argv[1], [arg, k, CHILDREN, name]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })));
  const L = pick(parts.flat());
  mkdirSync(ARENA, { recursive: true });
  writeFileSync(join(ARENA, `${name}.json`), JSON.stringify(L));
  return L;
}
if (import.meta.filename === process.argv[1]) {
  if (process.argv[2] === '--arena-child') {
    const [k, n, name] = [Number(process.argv[3]), Number(process.argv[4]), process.argv[5]], L = load(), mine = half(L);
    process.send(series(L, STREAM[name], JOBS.find((j) => j[0] === name)[1], (id) => mine.has(id), null, k, n).filter((o) => !/^W[01]/.test(o.set)), () => process.disconnect());
  } else if (process.argv[2] !== '--finder-child') {
    for (const [name] of JOBS) {
      if (existsSync(join(ARENA, `${name}.json`))) continue;
      const L = await shards('--arena-child', name, (S) => { // a fixed number per set, chosen at random
        const r = rng(SEED + 1), key = new Map(S.map((o) => [o, r()]));
        S.sort((a, b) => key.get(a) - key.get(b));
        return name === 'train' ? Object.values(Object.groupBy(S, (o) => o.set)).flatMap((q) => q.slice(0, TRAIN_PER_SET)) : S;
      });
      console.log(name, L.length, 'series', sum(L.map((o) => o.truth.length)), 'waves', JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(L, (o) => o.set)).map(([q, v]) => [q, v.length]))));
    }
  }
}
export { observe, siteNoise, load, median, quantile, rng, gauss, waves, daily, covered };
