// Evolution tournament: series made by the forgers' generators, and the checks that keep them realistic. Rules: PLAN.md.
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { rng, quantile, median } from '../loess-span/lib.mjs';
import { waves, daily, diffSd, covered, compare } from '../wave-characteristics/lib.mjs';
import { observe, siteNoise, floorShare } from '../wave-characteristics/sim.mjs';
import { load } from '../bayes-panel/make.mjs';
import { grow, pool, DT } from '../bayes-panel/bayes.mjs';
import { HERE, STREAM, H, build, mean } from './arena.mjs';

export const RULES = { up: 4, down: 5, perYear: [1, 6], distort: 4, odd: 0.25, solvable: 10 };
// Five properties of an observed record that a forged one must share with real records.
export function traits(x, y) {
  const { floor } = floorShare(y), low = Math.max(floor, Math.min(...y.filter((v) => v > 0))), z = y.map((v) => Math.log(Math.max(v, low))), m = mean(z), sd = Math.sqrt(mean(z.map((v) => (v - m) ** 2))) || 1e-9, P = [];
  for (let i = 0; i < x.length; i++) for (let j = i + 1; j < x.length && x[j] - x[i] <= 30; j++) if (x[j] - x[i] >= 26) P.push((z[i] - m) * (z[j] - m));
  return { 'spread (SD of ln)': sd, 'noise share (SD of near differences / spread)': (diffSd(x, z) ?? NaN) / sd, 'similarity 4 weeks apart': mean(P) / sd ** 2, 'upper tail (95th - 50th percentile, in SD)': (quantile(z, 0.95) - quantile(z, 0.5)) / sd, 'lower tail (50th - 5th percentile, in SD)': (quantile(z, 0.5) - quantile(z, 0.05)) / sd };
}
export function realRange(L) {
  const T = L.S.map((s) => traits(s.x, s.y));
  return Object.fromEntries(Object.keys(T[0]).map((k) => { const v = T.map((t) => t[k]).filter(Number.isFinite); return [k, [quantile(v, 0.01), quantile(v, 0.99)]]; }));
}
// n records from one generator, at the dates and with the noise of n real series. offset: which part of the shuffled series.
export function forged(L, code, { stream, salt, n, set = 'F', from = null }) {
  const make = build(code), pick = rng(20261229 + stream * 1e6 + salt * 1000), order = L.S.map((_, i) => [pick(), i]).sort((a, b) => a[0] - b[0]).slice(0, n).map((v) => v[1]), out = [], bad = { fast: 0, odd: 0, big: 0, rate: [], easy: [0, 0], traits: [] };
  order.forEach((i, q) => {
    const s = L.S[i], r = rng(20261230 + stream * 1e7 + salt * 1e4 + q), a = s.x[0], days = s.x.at(-1) - a, G = make()(r, days, H), check = (f, what) => { if (typeof f !== 'function') throw new Error(`${what} must be a function of the day.`); return (t) => { const v = f(t); if (!(v > 0) || !Number.isFinite(v)) throw new Error(`${what} must return a number above 0 (day ${t}).`); return v; }; };
    const level = check(G.level, 'level'), distort = G.distort ? check(G.distort, 'distort') : () => 1, C = Float64Array.from(daily(0, days), level), D = Float64Array.from(daily(0, days), distort), truth = waves(C, a, 2), ok = covered(s.x), step = Array.from(C.slice(1), (v, t) => Math.log(v / C[t]));
    bad.fast += mean(step.map((v) => +(v > Math.LN2 / RULES.up || v < -Math.LN2 / RULES.down)));
    bad.odd += mean(Array.from(D, (v) => +(v > 1.5 || v < 1 / 1.5))); bad.big = Math.max(bad.big, ...Array.from(D, (v) => Math.max(v, 1 / v)));
    bad.rate.push([truth.length, days / 365.25]);
    const y = observe(s.x, (t) => C[t - a] * D[t - a], siteNoise(s), r), clean = Float64Array.from(C.keys(), (d) => { let j = s.x.findIndex((t) => t - a >= d); if (j <= 0) return C[0]; const p = s.x[j - 1] - a, e = s.x[j] - a; return Math.exp(Math.log(C[p]) + ((Math.log(C[e]) - Math.log(C[p])) * (d - p)) / (e - p)); }), c = compare(truth, waves(clean, a, 2), ok, 42);
    bad.easy[0] += c.cost; bad.easy[1] += c.n; bad.traits.push(traits(s.x, y));
    const mates = [...new Map(L.S.filter((o) => o.id !== s.id && o.province === s.province && Math.min(o.x.at(-1), s.x.at(-1)) - Math.max(o.x[0], s.x[0]) >= 180).map((o) => [o.id, o])).values()], peers = (G.neighbours ?? []).slice(0, 4).map((f, k) => { const g = check(f, 'a neighbour'), o = mates[k]; if (!o) return null; const x = o.x.filter((t) => t >= a && t <= a + days); return x.length < 20 ? null : { x, y: observe(x, (t) => g(t - a), siteNoise(o), r) }; }).filter(Boolean);
    const slopes = peers.length >= 2 ? pool(peers.map((p, k) => grow(p.x, p.y, { seed: k + 1 }).slopes), a, Math.floor(days / DT) + 2) : null;
    out.push({ set, from, site: s.id, x: s.x, y: y.map((v) => Number(v.toPrecision(5))), truth, peers, slopes });
  });
  const range = realRange(L), T = Object.fromEntries(Object.keys(range).map((k) => [k, median(bad.traits.map((t) => t[k]).filter(Number.isFinite))])), rate = bad.rate.reduce((p, q) => p + q[0], 0) / bad.rate.reduce((p, q) => p + q[1], 0), pct = (v) => `${(100 * v).toFixed(1)}%`;
  const checks = [
    [`true growth no faster than doubling in ${RULES.up} d, decline no faster than halving in ${RULES.down} d (at most 1% of days)`, pct(bad.fast / n), bad.fast / n <= 0.01],
    [`${RULES.perYear[0]} to ${RULES.perYear[1]} true 2-fold waves per year on average`, rate.toFixed(1), rate >= RULES.perYear[0] && rate <= RULES.perYear[1]],
    [`distortion of the measurement at most ${RULES.distort}-fold`, `${bad.big.toFixed(1)}-fold`, bad.big <= RULES.distort + 1e-9],
    [`distortion over 1.5-fold on at most ${100 * RULES.odd}% of days`, pct(bad.odd / n), bad.odd / n <= RULES.odd],
    [`solvable: samples without noise or distortion give the true waves with an error of at most ${RULES.solvable} d`, `${(bad.easy[0] / bad.easy[1]).toFixed(1)} d`, bad.easy[0] / bad.easy[1] <= RULES.solvable],
    ...Object.entries(range).map(([k, [lo, hi]]) => [`${k} like real records (${lo.toFixed(2)} to ${hi.toFixed(2)})`, T[k].toFixed(2), T[k] >= lo && T[k] <= hi]),
  ];
  return { series: out, checks, ok: checks.every((c) => c[2]), rate };
}
if (process.argv[2] === '--forge-child' && process.send) {
  process.on('message', (L) => { try { const D = load(); process.send({ out: L.map((o) => forged(D, o.code, o)) }, () => process.disconnect()); } catch (e) { process.send({ error: String(e?.message || e).slice(0, 300) }, () => process.disconnect()); } });
  process.send({ ready: true });
}
// Runs generators in a child without rights to write or start programs. list: [{ code, stream, salt, n, set, from }]
export const forge = (list, limit = 120e3) => new Promise((ok, no) => {
  const c = fork(join(HERE, 'forge.mjs'), ['--forge-child'], { execArgv: ['--permission', '--allow-fs-read=*', '--no-warnings'] });
  let done = false;
  const timer = setTimeout(() => { c.kill(); no(new Error(`Stopped after ${limit / 1000} s: the generator is too slow or does not end.`)); }, limit);
  c.on('message', (m) => { if (m.ready) return c.send(list); done = true; clearTimeout(timer); return m.error ? no(new Error(m.error)) : ok(m.out); });
  c.on('exit', () => { clearTimeout(timer); if (!done) no(new Error('The generator could not be run.')); });
});
export { STREAM };
