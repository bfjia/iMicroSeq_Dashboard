// Wave panel, follow-up: are short, closely spaced SARS-CoV-2 waves missed by the published LOESS? Rules: SHORT-WAVES.md.
// Writes public/analysis/wave-panel/short-waves.json. Usage: node analysis/wave-panel/short.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fork } from 'node:child_process'; // as evaluate.mjs
import { rng, gauss, quantile, median } from '../loess-span/lib.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { METHODS, waves, compare, covered, daily, offset } from '../wave-characteristics/lib.mjs';
import { siteNoise, observe } from '../wave-characteristics/sim.mjs';
import { load, sims, noiseOnly } from './make.mjs';

const OUT = join(import.meta.dirname, '..', '..', 'public', 'analysis', 'wave-panel'), SEED = 20261226, REPS = 10, DIST = [70, 90, 110, 140, 180], CHILDREN = 12;
export const REF = 'logwin:196:0.003:2', REML = 'reml:3:0.02:2';
const SETUPS = [REF, REML, 'span:0.2::2', 'whit:4:0.02:2', 'whit:4.5:0.02:2', 'logwin:84:0.02:2', 'logwin:112:0.02:2', 'logwin:140:0.02:2', 'logwin:168:0.02:2'];
const day = (t) => Date.parse(t) / 864e5, sum = (a) => a.reduce((p, q) => p + q, 0), WINTER = [day('2021-12-15'), day('2022-02-28')], FLAT = [day('2021-11-30'), day('2022-02-22')];
const fit = (n, x, y) => { const [m, v, k, P] = n.split(':'); return waves(METHODS[m].fit(x, y, Number(v), Number(k) || 0.01), x[0], Number(P)); };

// Weekly median over all series of log(value / site median): the shared curve without any smoother. -> [[day, log level, n]]
export function pooled(S) {
  const by = new Map();
  for (const s of S) {
    const c = offset(s.y, 0.02), m = Math.log(median(s.y) + c), w = Map.groupBy(s.x.map((t, i) => [Math.floor((t - day('2021-06-01')) / 7), s.y[i]]), (o) => o[0]);
    for (const [k, v] of w) by.set(k, [...(by.get(k) || []), Math.log(sum(v.map((o) => o[1])) / v.length + c) - m]);
  }
  return [...by].filter(([, v]) => v.length >= 50).sort((a, b) => a[0] - b[0]).map(([k, v]) => [day('2021-06-01') + 7 * k + 3, median(v), v.length]);
}
const line = (P) => (t) => { let i = P.findIndex((p) => p[0] >= t); i = i < 0 ? P.length - 1 : Math.max(1, i); const [a, b] = [P[i - 1], P[i]]; return Math.exp(a[1] + ((b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))) ); };
function artificial(a, b, r, dist, up, down, base, sd) {
  const w = [];
  for (let c = a - dist() * r(); c < b + 100; c += dist()) w.push([c, Math.exp(sd * gauss(r)), Math.LN2 / up(), Math.LN2 / down()]);
  return (t) => w.reduce((v, [c, h, g, d]) => v + (h * (g + d)) / (d * Math.exp(Math.min(500, -g * (t - c))) + g * Math.exp(Math.min(500, d * (t - c)))), base);
}

function* series(D, s, i, curves) {
  for (const o of sims(D, D.sites.indexOf(s), REPS, 1)) yield { ...o, set: `O${o.set}` }; // the ordinary series of evaluate.mjs
  const noise = siteNoise(s), pm = D.pm.get(s.id), P = curves.W1;
  for (let rep = 0; rep < REPS; rep++) {
    const at = (q) => rng(SEED + 1e5 * q + 100 * i + rep), x = s.x.filter((t) => t >= P[0][0] + 15 && t <= P.at(-1)[0] - 15);
    if (x.length >= 60 && x.at(-1) - x[0] >= 365) for (const set of ['W1', 'W0']) { const r = at(1), lag = 5 * gauss(r), f0 = line(curves[set]), f = (t) => f0(t - lag); yield { set, x, y: observe(x, f, noise, r), f }; } // same noise in both
    const art = (z, r) => { const u = (p, q) => () => p + (q - p) * r(); return artificial(z.x[0], z.x.at(-1), r, u(70, 100), u(7, 11), u(10, 18), u(0.1, 0.3)(), 0.3); };
    { const r = at(2), f = art(s, r); yield { set: 'W2', x: s.x, y: observe(s.x, f, noise, r), f }; }
    if (pm) { const f = art(pm, at(3)), m = quantile(pm.y, 0.5); yield { set: 'W3', x: pm.x, y: pm.y.map((v, k) => (v / m) * f(pm.x[k])), f }; }
    if (rep < 3) for (const [q, d] of DIST.entries()) { const r = at(4 + q), f = artificial(s.x[0], s.x.at(-1), r, () => d * (0.9 + 0.2 * r()), () => 9, () => 14, 0.2, 0.3); yield { set: `D${d}`, x: s.x, y: observe(s.x, f, noise, r), f }; }
  }
}
const winter = (W) => W.some((w) => w.peak >= WINTER[0] && w.peak <= WINTER[1]);
function work(D, S, curves, k) {
  return S.flatMap((s, i) => {
    if (i % CHILDREN !== k) return [];
    const okS = covered(s.x), o = { site: s.id, seen: okS(day('2022-01-15')), years: (s.x.at(-1) - s.x[0]) / 365.25, observed: {}, noise: {}, r: {} };
    for (const n of SETUPS) { o.observed[n] = winter(fit(n, s.x, s.y).filter((w) => okS(w.peak))); o.noise[n] = sum([1, 2, 3, 4, 5].map((q) => fit(n, s.x, noiseOnly(D, D.sites.indexOf(s), q)).filter((w) => okS(w.peak)).length)) / 5; }
    for (const z of series(D, s, i, curves)) {
      const ok = covered(z.x), truth = z.truth ?? waves(Float64Array.from(daily(z.x[0], z.x.at(-1)), z.f), z.x[0], 2), jan = ok(day('2022-01-15'));
      for (const n of SETUPS) {
        const W = fit(n, z.x, z.y), c = compare(truth, W, ok, 42), a = ((o.r[z.set] ??= {})[n] ??= [0, 0, 0, 0, 0, 0]);
        a[0] += c.cost; a[1] += c.n; a[2] += c.miss; a[3] += c.extra;
        if (jan && /W[01]/.test(z.set)) { a[4] += winter(W.filter((w) => ok(w.peak))); a[5]++; }
      }
    }
    return [{ ...o, i }];
  });
}

function boot(S, stat, B = 2000) {
  const g = Object.values(Object.groupBy(S, (s) => s.site)), r = rng(5), v = [];
  for (let b = 0; b < B; b++) { const t = stat(Array.from({ length: g.length }, () => g[Math.floor(r() * g.length)]).flat()); if (Number.isFinite(t)) v.push(t); }
  return { est: stat(S), ci: [quantile(v, 0.025), quantile(v, 0.975)] };
}
const tot = (S, set, n, j) => sum(S.map((s) => s.r[set]?.[n][j] ?? 0));
const err = (S, n, sets) => sum(sets.map((q) => tot(S, q, n, 0) / tot(S, q, n, 1))) / sets.length;
const sens = (S, n, q) => 1 - tot(S, q, n, 2) / tot(S, q, n, 1), ppv = (S, n, q) => { const f = tot(S, q, n, 1) - tot(S, q, n, 2); return f / (f + tot(S, q, n, 3)); };
const seen = (S, n) => { const J = S.filter((s) => s.seen); return J.filter((s) => s.observed[n]).length / J.length; };

function inputs() {
  const D = load(), S = D.sites.filter((s) => VIRUS[s.organism] === 'SARS-CoV-2'), W1 = pooled(S), a = W1.findLast((p) => p[0] <= FLAT[0] + 3), b = W1.find((p) => p[0] >= FLAT[1]);
  return { D, S, curves: { W1, W0: W1.map((p) => (p[0] > a[0] && p[0] < b[0] ? [p[0], a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0]), p[2]] : p)) } };
}
async function main() {
  const { S: all, curves } = inputs();
  const parts = await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--child', k]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })));
  const S = parts.flat().sort((a, b) => a.i - b.i), sets = ['W1', 'W2', 'W3'], ord = ['OS1', 'OS2', 'OS3'], prim = ['W2', 'W3'];
  const setups = SETUPS.map((n) => ({ name: n, error: err(S, n, prim), vsRef: boot(S, (T) => err(T, n, prim) / err(T, REF, prim)), vsReml: boot(S, (T) => err(T, n, prim) / err(T, REML, prim)), ordinary: { error: err(S, n, ord), vsRef: boot(S, (T) => err(T, n, ord) / err(T, REF, ord)) }, noise: sum(S.map((s) => s.noise[n])) / sum(S.map((s) => s.years)), sets: Object.fromEntries(sets.map((q) => [q, { error: err(S, n, [q]), sens: sens(S, n, q), ppv: ppv(S, n, q) }])), winter: { observed: seen(S, n), present: tot(S, 'W1', n, 4) / tot(S, 'W1', n, 5), absent: tot(S, 'W0', n, 4) / tot(S, 'W0', n, 5) }, distance: Object.fromEntries(DIST.map((d) => [d, { sens: sens(S, n, `D${d}`), ppv: ppv(S, n, `D${d}`), error: err(S, n, [`D${d}`]) }])) }));
  const share = (T, n, q) => tot(T, q, n, 4) / tot(T, q, n, 5);
  const R = { ranAt: new Date().toISOString(), reps: REPS, series: all.length, winterSeries: S.filter((s) => s.seen).length, simulated: Object.fromEntries([...sets, 'W0', ...DIST.map((d) => `D${d}`)].map((q) => [q, S.filter((s) => s.r[q]).length * (/D/.test(q) ? 3 : REPS)])), pooledTruth: waves(Float64Array.from(daily(curves.W1[0][0], curves.W1.at(-1)[0]), line(curves.W1)), curves.W1[0][0], 2).map((w) => [w.peak, w.dur]), pooled: curves.W1.map(([d, v, n]) => [d, Number(v.toFixed(3)), n]), setups, winterDiff: Object.fromEntries(['W1', 'W0'].map((q) => [q, boot(S, (T) => share(T, REML, q) - share(T, REF, q))])) };
  writeFileSync(join(OUT, 'short-waves.json'), `${JSON.stringify(R, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Number(v.toPrecision(5)) : v))}\n`);
  const p = (v) => (100 * v).toFixed(0);
  console.log(R.simulated, R.winterSeries, JSON.stringify(R.winterDiff)); console.log(R.pooledTruth.map(([d, w]) => `${new Date(d * 864e5).toISOString().slice(0, 10)} ${w.toFixed(0)} d`).join('; '));
  console.table(setups.map((s) => ({ name: s.name, err: s.error.toFixed(1), ratio: `${s.vsRef.est.toFixed(2)} (${s.vsRef.ci.map((v) => v.toFixed(2)).join('-')})`, ordinary: `${s.ordinary.error.toFixed(1)}: ${s.ordinary.vsRef.est.toFixed(2)} (${s.ordinary.vsRef.ci.map((v) => v.toFixed(2)).join('-')})`, vsReml: `${s.vsReml.est.toFixed(2)} (${s.vsReml.ci.map((v) => v.toFixed(2)).join('-')})`, noise: s.noise.toFixed(2), ...Object.fromEntries(sets.map((q) => [q, `${s.sets[q].error.toFixed(1)} ${p(s.sets[q].sens)}/${p(s.sets[q].ppv)}`])), 'winter obs/true/false': `${p(s.winter.observed)}/${p(s.winter.present)}/${p(s.winter.absent)}`, dist: DIST.map((d) => p(s.distance[d].sens)).join(' ') })));
}
if (process.argv[2] === '--child' && process.send) { const { D, S, curves } = inputs(); process.send(work(D, S, curves, Number(process.argv[3])), () => process.disconnect()); } else if (import.meta.filename === process.argv[1]) await main();
