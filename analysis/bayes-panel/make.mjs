// Bayes panel: divides the SARS-CoV-2 series into 50 parts that share no series, and simulates series with known waves.
// Rules: PLAN.md. Output: parts/pNN.json (not committed; seeded, so it repeats exactly).
// Usage: node analysis/bayes-panel/make.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { rng, gauss, quantile } from '../loess-span/lib.mjs';
import { VIRUS } from '../loess-span/peaks.mjs';
import { waves, daily } from '../wave-characteristics/lib.mjs';
import { siteNoise, observe } from '../wave-characteristics/sim.mjs';
import { load as loadPanel, sims, noiseOnly } from '../wave-panel/make.mjs';
import { pooled } from '../wave-panel/short.mjs';
import { load as loadWorld, world } from '../sars-cov-2-waves/world.mjs';
import { grow, pool, DT } from './bayes.mjs';
import { fork } from 'node:child_process'; // as ../wave-panel/evaluate.mjs

const HERE = import.meta.dirname, SEED = 20261227, day = (t) => Date.parse(t) / 864e5;
// Random numbers never overlap: development of the models, series given to the agents, final evaluation.
export const STREAM = { dev: 2, agents: 3, test: 4 }, DIST = [70, 90, 110, 140, 180], OWN = 0.1; // OWN: share of waves not shared with neighbours that gives the sharing measured in observed series (../sars-cov-2-waves)
export const WINTER = [day('2021-12-15'), day('2022-02-28')];

export function load() {
  const D = loadPanel(), S = D.sites.filter((s) => VIRUS[s.organism] === 'SARS-CoV-2'), W1 = pooled(S), a = W1.findLast((p) => p[0] <= day('2021-11-30') + 3), b = W1.find((p) => p[0] >= day('2022-02-22'));
  const curves = { W1, W0: W1.map((p) => (p[0] > a[0] && p[0] < b[0] ? [p[0], a[1] + ((b[1] - a[1]) * (p[0] - a[0])) / (b[0] - a[0])] : p)) };
  return { D, S, curves, G: loadWorld() };
}
// 50 parts of neighbouring sites (province, city, site); all series of a site in the same part.
export function split(S, k = 50) {
  const name = (s) => `${s.province}|${s.city}|${s.id}`, L = S.map((s, i) => ({ s, i })).sort((a, b) => (name(a.s) < name(b.s) ? -1 : name(a.s) > name(b.s) ? 1 : a.i - b.i)), parts = Array.from({ length: k }, () => []);
  let last = null, at = 0;
  L.forEach((o, n) => { if (o.s.id !== last) at = Math.floor((n * k) / L.length); parts[at].push(o.i); last = o.s.id; });
  return parts;
}
// As ../wave-panel/short.mjs (rules: ../wave-panel/SHORT-WAVES.md).
const line = (P) => (t) => { let i = P.findIndex((p) => p[0] >= t); i = i < 0 ? P.length - 1 : Math.max(1, i); const [a, b] = [P[i - 1], P[i]]; return Math.exp(a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])))); };
function artificial(a, b, r, dist, up, down, base, sd) {
  const w = [];
  for (let c = a - dist() * r(); c < b + 100; c += dist()) w.push([c, Math.exp(sd * gauss(r)), Math.LN2 / up(), Math.LN2 / down()]);
  return (t) => w.reduce((v, [c, h, g, d]) => v + (h * (g + d)) / (d * Math.exp(Math.min(500, -g * (t - c))) + g * Math.exp(Math.min(500, d * (t - c)))), base);
}
// Simulated series of one site: O1-O3 ordinary waves, W2-W3 close waves, W1/W0 replica with and without the winter wave,
// D70-D180 waves at one distance. fold: smallest rise and fall of a true wave (others only in ../wave-panel/true-waves.mjs). -> [{ set, x, y, truth }]
export function simulated({ D, S, curves }, i, stream, reps, sets = null, fold = 2) {
  const s = S[i], out = [], want = (q) => !sets || sets.includes(q), noise = siteNoise(s), pm = D.pm.get(s.id), P = curves.W1;
  const add = (set, x, y, f) => out.push({ set, x, y, truth: waves(Float64Array.from(daily(x[0], x.at(-1)), f), x[0], fold) });
  if (want('O1')) for (const o of sims(D, D.sites.indexOf(s), reps, stream, fold)) out.push({ ...o, set: o.set.replace('S', 'O') });
  for (let rep = 0; rep < reps; rep++) {
    const at = (q) => rng(SEED + 1e8 * stream + 1e5 * q + 100 * i + rep), x = s.x.filter((t) => t >= P[0][0] + 15 && t <= P.at(-1)[0] - 15);
    if (want('W1') && x.length >= 60 && x.at(-1) - x[0] >= 365) for (const set of ['W1', 'W0']) { const r = at(1), lag = 5 * gauss(r), f0 = line(curves[set]), f = (t) => f0(t - lag); add(set, x, observe(x, f, noise, r), f); }
    const art = (z, r) => { const u = (p, q) => () => p + (q - p) * r(); return artificial(z.x[0], z.x.at(-1), r, u(70, 100), u(7, 11), u(10, 18), u(0.1, 0.3)(), 0.3); };
    if (want('W2')) { const r = at(2), f = art(s, r); add('W2', s.x, observe(s.x, f, noise, r), f); }
    if (want('W3') && pm) { const f = art(pm, at(3)), m = quantile(pm.y, 0.5); add('W3', pm.x, pm.y.map((v, k) => (v / m) * f(pm.x[k])), f); }
    if (want('D') && rep < 3) for (const [q, d] of DIST.entries()) { const r = at(4 + q), f = artificial(s.x[0], s.x.at(-1), r, () => d * (0.9 + 0.2 * r()), () => 9, () => 14, 0.2, 0.3); add(`D${d}`, s.x, observe(s.x, f, noise, r), f); }
  }
  return out;
}
// Regions whose sites share waves (../sars-cov-2-waves/world.mjs, noise measured at the site or artificial). All sites together.
export function regions({ G }, stream, rep, own = OWN) {
  const all = { ...G, part: new Map(G.sites.map((s) => [s.id, 'all'])) };
  return ['C1', 'C3'].flatMap((set) => world(all, 'all', set, rep, SEED + 1e8 * stream + 5e7, own));
}
// What neighbours showed, for every series of a list with `peers` (indexes into the list): mean share of each growth rate.
export function withNeighbours(W, want = () => true) {
  const g = new Map(), first = (i) => { if (!g.has(i)) g.set(i, grow(W[i].x, W[i].y, { seed: i + 1 }).slopes); return g.get(i); };
  return W.map((s, i) => (want(s, i) ? { ...s, i, slopes: pool(s.peers.map(first), s.x[0], Math.floor((s.x.at(-1) - s.x[0]) / DT) + 2) } : null)).filter(Boolean);
}
// Regional series of one replicate as one list: C1 and C3 of world.mjs, named R1 and R3.
export function regional(L, stream, rep, own) {
  const W = regions(L, stream, rep, own), n = W.findIndex((s) => s.set === 'C3');
  return W.map((s, i) => ({ ...s, set: s.set.replace('C', 'R'), peers: i >= n ? s.peers.map((p) => p + n) : s.peers }));
}
// Observed series with up to 8 other sites of the province that overlap by at least 180 days.
export function observed({ S }) {
  const over = (a, b) => Math.min(a.x.at(-1), b.x.at(-1)) - Math.max(a.x[0], b.x[0]);
  return S.map((s, i) => ({ site: s.id, x: s.x, y: s.y, peers: S.map((o, k) => [o.id !== s.id && o.province === s.province ? over(o, s) : -1, k]).filter(([d]) => d >= 180).sort((p, q) => q[0] - p[0]).slice(0, 8).map((p) => p[1]), i }));
}

const r4 = (v) => Number(v.toPrecision(5)), slim = (s) => ({ from: s.from, p: s.p.map((v) => v && v.map((q) => Number(q.toFixed(3)))) });
const REPS = 2, CHILDREN = 20;
if (process.argv[2] === '--make-child' && process.send) {
  const k = Number(process.argv[3]), L = load(), P = split(L.S), O = observed(L), R = Array.from({ length: REPS }, (_, rep) => regional(L, STREAM.agents, rep));
  P.forEach((idx, p) => {
    if (p % CHILDREN !== k) return;
    const near = withNeighbours(O, (_, i) => idx.includes(i)), ids = new Set(idx.map((i) => L.S[i].id));
    const series = idx.map((i, q) => { const s = L.S[i], n = siteNoise(s); return { id: s.id, site: s.site, city: s.city, province: s.province, unit: s.unit, x: s.x, y: s.y, slopes: slim(near[q].slopes), peers: O[i].peers.length, noise: n, none: noiseOnly(L.D, L.D.sites.indexOf(s), STREAM.agents).map(r4), sims: simulated(L, i, STREAM.agents, REPS).filter((o) => !/^D/.test(o.set)).map((o) => ({ ...o, y: o.y.map(r4) })) }; });
    const reg = R.flatMap((W) => withNeighbours(W, (s) => ids.has(s.site))).map(({ set, site, x, y, truth, grey, lag, slopes }) => ({ set, site, x, y: y.map(r4), truth, grey, lag, slopes: slim(slopes) }));
    writeFileSync(join(HERE, 'parts', `p${String(p + 1).padStart(2, '0')}.json`), JSON.stringify({ series, regional: reg }));
  });
  process.disconnect();
} else if (import.meta.filename === process.argv[1]) {
  mkdirSync(join(HERE, 'parts'), { recursive: true });
  await Promise.all(Array.from({ length: CHILDREN }, (_, k) => new Promise((ok, no) => fork(import.meta.filename, ['--make-child', k]).on('exit', (c) => (c ? no(new Error('a child process failed')) : ok())))));
  const n = split(load().S).map((p) => p.length);
  console.log(`${n.length} parts, ${n.reduce((a, b) => a + b)} series (${Math.min(...n)}-${Math.max(...n)} per part)`);
}
export { noiseOnly };
