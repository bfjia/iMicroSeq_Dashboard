// Do the stored scores of the tournament follow from its code and series? Every STEP-th series of the exam is run again with the calls and the scoring used in independent.mjs.
// Usage: node analysis/review-2026-12-26/replay.mjs [folder with exam.json, forged.json and rows-*.json]
import { readFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { find } from '../bayes-panel/setups.mjs';
import { build, waveList, copyOf, H, load, series, STREAM } from '../evolution/arena.mjs';
import { judge, SETUPS } from './independent.mjs';

const HERE = import.meta.dirname, STEP = 13, CHILDREN = 8, ARENA = process.env.ARENA_DIR ?? process.argv[2] ?? join(HERE, '..', 'evolution', 'arena');
const code = JSON.parse(readFileSync(join(HERE, '..', 'evolution', 'rounds', 'champion.json'), 'utf8')).code, days = (w) => w.map((v) => v.peak).sort((a, b) => a - b), peaks = (l) => (l ?? []).map((w) => (typeof w === 'number' ? w : w.peak));
if (process.argv[2] === '--replay-child' && process.send) {
  process.on('message', (S) => {
    const F = build(code);
    process.send(S.map(([i, o]) => { const t = { ...o, truth: peaks(o.truth.filter((w) => w.deep !== false)), grey: [...peaks(o.grey), ...peaks(o.truth.filter((w) => w.deep === false))] }, r = { reml: days(find(SETUPS.reml, o, { seed: 1 })), loess: days(find(SETUPS.loess, o, { seed: 1 })), near: days(find(SETUPS.near, o, { seed: 1 })), T148: days(waveList(F()(...copyOf(o), H), o.x)), own: days(waveList(F()(...copyOf({ ...o, peers: [], slopes: null }), H), o.x)) }; return [i, Object.fromEntries(Object.entries(r).map(([k, w]) => { const j = judge(t, w); return [k, [j.cost, j.n, j.extra]]; }))]; }), () => process.disconnect());
  });
} else if (import.meta.filename === process.argv[1]) {
  { // the first of the 20 shares of the exam series, simulated again from its seed
    const A = JSON.parse(JSON.stringify(series(load(), STREAM.exam, 5, () => true, null, 0, 20))), B = JSON.parse(readFileSync(join(ARENA, 'exam.json'), 'utf8')); let same = 0; A.forEach((o, i) => { same += JSON.stringify(o) === JSON.stringify(B[i]); });
    console.log(`series of the exam simulated again: ${same} of ${A.length} identical`);
  }
  for (const name of ['exam', 'forged']) {
    const S = JSON.parse(readFileSync(join(ARENA, `${name}.json`), 'utf8')).map((o, i) => [i, o]).filter(([i, o]) => i % STEP === 0 && !/^W[01]$/.test(o.set));
    const R = (await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--replay-child']); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); c.send(S.filter((_, q) => q % CHILDREN === k)); })))).flat();
    const P = new Map(); for (const k of [0, 'post']) for (const r of JSON.parse(readFileSync(join(ARENA, `rows-${name}-${k}.json`), 'utf8'))) P.set(`${r.job}|${r.i}`, r);
    const T = {};
    for (const [i, r] of R) for (const [k, [cost, n, extra]] of Object.entries(r)) { const p = P.get(`${k}|${i}`), t = (T[k] ??= { series: 0, 'same score': 0, 'error, replay': 0, 'error, stored': 0, n: 0 }); t.series++; t['same score'] += Math.abs(p.cost - cost) < 1e-6 && p.n === n && p.extra === extra; t['error, replay'] += cost; t['error, stored'] += p.cost; t.n += n; }
    console.log(name); console.table(Object.fromEntries(Object.entries(T).map(([k, t]) => [k, { series: t.series, 'same score': t['same score'], 'error, replay': +(t['error, replay'] / t.n).toFixed(2), 'error, stored': +(t['error, stored'] / t.n).toFixed(2) }])));
  }
}
