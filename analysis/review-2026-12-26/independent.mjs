// Do the conclusions hold when the simulated data are made in another way? Epidemics come from a transmission model instead of drawn wave
// shapes, and the noise is taken from the observed series instead of a formula. Writes independent.json. Usage: node analysis/review-2026-12-26/independent.mjs
//
// Epidemics (one list of variants per province): people move from susceptible to exposed (2 d) to infectious (5 d) to immune, and lose immunity with time. A new
// variant raises the number infected by one case to 1.3-2.1; transmission is 10% higher in winter. A site has a lasting lag (SD 6 d), a further lag per variant
// (SD 6 d), its own transmission (SD 6%), a slowly changing level, and does not follow a variant of its province in `own` of cases (it then arrives 40 to 100 d
// earlier or later). Viral load = infections spread over the days after infection (gamma, mean 8 d, SD 5 d).
// Scenarios: "usual" (variants 70 to 300 d apart), set so that five methods find about as many waves per year as in observed series and the trend and the noise vary as
// much (realism.mjs); "dense" (70 to 170 d apart). Noise: "residual", the differences between the samples of an observed series and its own trend (LOESS, 112 d),
// in their order but started at another sample; "PMMoV", the site's own series of that virus, which has no epidemics. No drawn wave shape and no noise formula of the
// published simulations is used.
import { readFileSync, writeFileSync } from 'node:fs';
import { fork } from 'node:child_process';
import { join } from 'node:path';
import { load, observed, withNeighbours } from '../bayes-panel/make.mjs';
import { loessPredict } from '../loess-span/lib.mjs';
import { waves, match, covered, daily, offset } from '../wave-characteristics/lib.mjs';
import { floorShare } from '../wave-characteristics/sim.mjs';
import { find } from '../bayes-panel/setups.mjs';
import { build, waveList, copyOf, H } from '../evolution/arena.mjs';
import { fit as m59 } from '../sars-cov-2-waves/survivors/m59.mjs';
import { random, normal, quant } from './own.mjs';

const HERE = import.meta.dirname, REPS = 3, CHILDREN = 14, CUT = 42, DEPTH = 0.8, DRIFT = 1, FIRST = Number(process.env.FIRST || 0); // FIRST=3: a second set of epidemics, written to independent-3.json
export const EPIDEMICS = { usual: { gap: [70, 300], wane: 500 }, dense: { gap: [70, 170], wane: 200 } };
const SCENES = [['usual', 'residual', 0.1], ['usual', 'PMMoV', 0.1], ['dense', 'residual', 0.1], ['dense', 'PMMoV', 0.1], ['usual', 'residual', 0.4]];
export const SETUPS = { loess: 'logwin:196:0.003:2', reml: 'reml:3:0.02:2', span: 'span:0.2::2', fixed: 'whit:4.5:0.01:2', loess112: 'logwin:112:0.02:2', average: 'avg:0.5:30:2', near: 'near:0.6:0.8:2' };
export const NAMES = [...Object.keys(SETUPS), 'aligned', 'winner', 'winnerAlone', 'nothing'];
const champion = JSON.parse(readFileSync(join(HERE, '..', 'evolution', 'rounds', 'champion.json'), 'utf8')).code, u = (r, a, b) => a + (b - a) * r(), text = (t) => [...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

const SHED = (() => { const k = (8 / 5) ** 2, th = 25 / 8, v = Array.from({ length: 40 }, (_, d) => (d + 0.5) ** (k - 1) * Math.exp(-(d + 0.5) / th)), s = v.reduce((a, b) => a + b); return v.map((q) => q / s); })();
export const variants = (r, a, b, gap) => { const v = []; for (let t = a - 250; t < b + 100; t += u(r, ...gap)) v.push({ t, re: u(r, 1.3, 2.1) }); return v; };
// Daily viral load of one site from day a to day b.
export function epidemic(V, a, b, r, own, wane, depth = DEPTH) {
  const lag = 6 * normal(r), mine = V.map((v) => ({ t: Math.round(v.t + lag + 6 * normal(r) + (r() < own ? (r() < 0.5 ? -1 : 1) * u(r, 40, 100) : 0)), re: v.re })), R0 = 4 * Math.exp(0.06 * normal(r)), from = a - 250, n = b - from + 1, inc = new Float64Array(n);
  let S = 0.3, E = 1e-4, I = 2e-4;
  for (let d = 0; d < n; d++) {
    const day = from + d;
    for (const v of mine) if (v.t === day) S = Math.max(S, v.re / 4);
    const beta = (R0 / 5) * (1 + 0.1 * Math.cos((2 * Math.PI * (day - 10)) / 365.25));
    for (let h = 0; h < 4; h++) { const x = (beta * S * I + 2e-6) / 4, y = E / 8, z = I / 20; S += (1 - S - E - I) / (4 * wane) - x; E += x - y; I += y - z; inc[d] += x; }
  }
  const f = Float64Array.from({ length: b - a + 1 }, (_, i) => { const d = i + a - from; let s = 0; for (let k = 0; k < 40 && k <= d; k++) s += SHED[k] * inc[d - k]; return s; }), m = quant([...f], 0.5);
  const g = [0]; // slow change of the level, a random walk with one step per year
  while (g.length < f.length / 365 + 2) g.push(g.at(-1) + DRIFT * normal(r));
  return { lag, f: f.map((v, i) => { const q = i / 365, j = Math.floor(q); return (v / m) ** depth * Math.exp(g[j] + (q - j) * (g[j + 1] - g[j])); }) };
}
// Noise of an observed series, as differences on the log scale from its own trend.
export function residuals(s) {
  const { floor, share } = floorShare(s.y), low = Math.min(...s.y.filter((v) => v > 0)), z = s.y.map((v) => Math.log(Math.max(v, floor, low))), { fit, lev } = loessPredict(s.x, z, s.x, { window: 112, clamp: false });
  const e = z.map((v, i) => (s.y[i] <= floor ? null : (v - fit[i]) / Math.sqrt(Math.max(0.3, 1 - lev[i])))), ok = e.filter((v) => v != null), m = ok.reduce((a, b) => a + b, 0) / ok.length;
  return { e: e.map((v) => (v == null ? null : v - m)), share };
}
export function sample(s, f, noise, r) {
  const n = s.x.length, all = noise.e.filter((v) => v != null), k = Math.floor(r() * all.length), e = s.x.map((_, i) => all[(i + k) % all.length]); // the whole sequence, started at another sample
  const y = s.x.map((t, i) => f[t - s.x[0]] * Math.exp(e[i]));
  if (noise.share <= 0.02) return y;
  const lod = quant(y, Math.min(0.9, noise.share));
  return y.map((v) => (v <= lod ? lod / 2 : v));
}
// True waves at least double; waves of 1.2 to 2-fold are neither rewarded nor penalized (rule of ../sars-cov-2-waves).
export function judge(o, peaks) {
  const ok = covered(o.x), P = match(o.truth, peaks, CUT), a = new Set(P.map((p) => p[0])), b = new Set(P.map((p) => p[1])), pairs = P.filter(([i]) => ok(o.truth[i])).map(([i, j]) => [o.truth[i], peaks[j]]);
  const miss = o.truth.filter((t, i) => ok(t) && !a.has(i)), extra = peaks.filter((p, j) => ok(p) && !b.has(j) && !o.grey.some((g) => Math.abs(g - p) <= 21)).length;
  return { cost: pairs.reduce((c, [t, p]) => c + Math.abs(t - p), 0) + (CUT / 2) * (miss.length + extra), n: pairs.length + miss.length, hit: pairs.length, extra, d: pairs.map(([t, p]) => p - t), found: pairs.map(([t]) => t) };
}
function work(k) {
  const L = load(), F = build(champion), out = [], group = (S) => { const ids = [...new Set([...S].sort((a, b) => (a.province < b.province ? -1 : a.province > b.province ? 1 : 0)).map((s) => s.id))]; return new Set(ids.filter((_, i) => Math.floor((i * CHILDREN) / ids.length) === k)); };
  const lists = { residual: L.S, PMMoV: [...new Set(L.S.map((s) => s.id))].filter((id) => L.D.pm.has(id)).map((id) => ({ ...L.D.pm.get(id), province: L.S.find((s) => s.id === id).province })) };
  SCENES.forEach(([kind, noise, own], q) => {
    const S = lists[noise], O = observed({ S }), mine = group(S), Z = noise === 'residual' ? S.map(residuals) : null, { gap, wane } = EPIDEMICS[kind];
    for (let rep = FIRST; rep < FIRST + REPS; rep++) {
      const V = {}, E = {}, key = 7919 * rep + 104729 * q;
      const W = S.map((s, i) => {
        const same = S.filter((o) => o.id === s.id), a = Math.min(...same.map((o) => o.x[0])), b = Math.max(...same.map((o) => o.x.at(-1)));
        V[s.province] ??= variants(random(text(s.province) + key), 18000, 20900, gap);
        E[s.id] ??= epidemic(V[s.province], a, b, random(text(s.id) + key + 13), own, wane);
        const f = E[s.id].f.slice(s.x[0] - a, s.x.at(-1) - a + 1), two = waves(f, s.x[0], 2).map((w) => w.peak), m = Z ? 0 : quant(s.y, 0.5);
        const y = Z ? sample(s, f, Z[i], random(31 * i + key + 99)) : s.y.map((v, j) => (v / m) * f[s.x[j] - s.x[0]]);
        return { site: s.id, x: s.x, y: y.map((v) => Number(v.toPrecision(5))), peers: O[i].peers, lag: E[s.id].lag, truth: two, grey: waves(f, s.x[0], 1.2).map((w) => w.peak).filter((p) => !two.includes(p)) };
      });
      for (const o of withNeighbours(W, (s) => mine.has(s.site))) {
        const near = { ...o, peers: o.peers.map((p) => ({ x: W[p].x, y: W[p].y })) }, alone = { ...o, peers: [], slopes: null }, days = (w) => w.map((v) => v.peak).sort((a, b) => a - b), r = {};
        for (const [id, name] of Object.entries(SETUPS)) r[id] = days(find(name, o, { seed: 1 }));
        r.aligned = days(waves(Float64Array.from(m59(o.x, o.y, near.peers)), o.x[0], 1.75));
        r.winner = days(waveList(F()(...copyOf(near), H), o.x));
        r.winnerAlone = days(waveList(F()(...copyOf(alone), H), o.x));
        r.nothing = [];
        const ok = covered(o.x), gap = new Map(o.truth.filter(ok).map((d) => [d, Math.min(...o.truth.filter((v) => v !== d).map((v) => Math.abs(v - d)))]));
        out.push({ scene: SCENES[q].join(', '), rep, i: o.i, site: o.site, lag: o.lag, years: (o.x.at(-1) - o.x[0]) / 365.25, gaps: [...gap.values()], r: Object.fromEntries(Object.entries(r).map(([id, w]) => { const j = judge(o, w); return [id, { ...j, close: j.found.filter((d) => gap.get(d) < 100).length, found: undefined, all: w.filter(ok).length }]; })) });
      }
    }
  });
  return out;
}
const sum = (a) => a.reduce((p, q) => p + q, 0), g3 = (v) => Number(v.toPrecision(4));
function main(rows) {
  const err = (R, id) => sum(R.map((o) => o.r[id].cost)) / sum(R.map((o) => o.r[id].n));
  const boot = (R, stat) => { const G = Object.values(Object.groupBy(R, (o) => o.site)), r = random(5), v = Array.from({ length: 600 }, () => stat(Array.from(G, () => G[Math.floor(r() * G.length)]).flat())); return { est: g3(stat(R)), ci: [g3(quant(v, 0.025)), g3(quant(v, 0.975))] }; };
  // Share of a site's lasting lag kept in the dates: slope of the mean date error on the lag, plus 1.
  const kept = (R, id) => { const P = R.flatMap((o) => o.r[id].d.map((d) => [o.lag, d])), mx = sum(P.map((p) => p[0])) / P.length, my = sum(P.map((p) => p[1])) / P.length; return 1 + sum(P.map(([a, b]) => (a - mx) * (b - my))) / sum(P.map(([a]) => (a - mx) ** 2)); };
  const table = (R) => Object.fromEntries(NAMES.map((id) => {
    const n = sum(R.map((o) => o.r[id].n)), hit = sum(R.map((o) => o.r[id].hit)), extra = sum(R.map((o) => o.r[id].extra));
    return [id, { error: g3(err(R, id)), vsReml: boot(R, (T) => err(T, id) / err(T, 'reml')), vsLoess: boot(R, (T) => err(T, id) / err(T, 'loess')), sens: g3(hit / n), ppv: g3(hit / (hit + extra)), closeSens: g3(sum(R.map((o) => o.r[id].close)) / sum(R.map((o) => o.gaps.filter((v) => v < 100).length))), perYear: g3(sum(R.map((o) => o.r[id].all)) / sum(R.map((o) => o.years))), ...(hit ? { kept: boot(R, (T) => kept(T, id)) } : {}) }];
  }));
  const out = { ranAt: new Date().toISOString(), reps: REPS, scenes: Object.fromEntries(SCENES.map((v) => { const q = v.join(', '), R = rows.filter((o) => o.scene === q); return [q, { series: R.length, waves: sum(R.map((o) => o.r.reml.n)), wavesPerYear: g3(sum(R.map((o) => o.r.reml.n)) / sum(R.map((o) => o.years))), gap: [0.1, 0.5, 0.9].map((p) => quant(R.flatMap((o) => o.gaps.filter(Number.isFinite)), p)), methods: table(R) }]; })) };
  writeFileSync(join(HERE, FIRST ? `independent-${FIRST}.json` : 'independent.json'), `${JSON.stringify(out, null, 1)}\n`);
  for (const [q, o] of Object.entries(out.scenes)) { console.log(`${q} not shared: ${o.series} series, ${o.waves} waves, ${o.wavesPerYear} per year, days to the nearest wave (10th, 50th, 90th percentile) ${o.gap}`); console.table(Object.fromEntries(Object.entries(o.methods).map(([id, m]) => [id, { error: m.error, vsReml: `${m.vsReml.est} (${m.vsReml.ci})`, vsLoess: `${m.vsLoess.est} (${m.vsLoess.ci})`, sens: m.sens, ppv: m.ppv, close: m.closeSens, perYear: m.perYear, kept: m.kept && `${m.kept.est} (${m.kept.ci})` }]))); }
}
if (process.argv[2] === '--independent-child' && process.send) process.send(work(Number(process.argv[3])), () => process.disconnect());
else if (import.meta.filename === process.argv[1]) main((await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => { const c = fork(import.meta.filename, ['--independent-child', k]); c.on('message', ok); c.on('exit', (e) => e && no(new Error('a child process failed'))); })))).flat());
