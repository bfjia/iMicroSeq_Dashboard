// Bayes panel: setups by name, shared by the agents' tool and the evaluation.
//   other methods   method:setting:c:fold   as ../wave-panel/tool.mjs
//   Bayesian        grow:p:days:fold   bspl:p:centre:fold   avg:p:days:fold   near:p:weight:fold
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { quantile, median, loessPredict } from '../loess-span/lib.mjs';
import { METHODS, waves, compare, covered, daily, offset, whittaker, remlFit } from '../wave-characteristics/lib.mjs';
import { judge } from '../sars-cov-2-waves/world.mjs';
import { grow, spline, pool, peaksOf, agree, curve, DT } from './bayes.mjs';

export const REML = 'reml:3:0.02:2', LOESS = 'logwin:196:0.003:2', DASH = 'span:0.2::2';
export const BAYES = { grow: 30, bspl: 3.5, avg: 30, near: 0.8 }, CORR = 5, CENTRE = BAYES.bspl; // default of the third field
export const isBayes = (n) => n.split(':')[0] in BAYES;
// One name per setup, with the defaults filled in.
export function nameOf(t) {
  const [m, v, k, P] = t.trim().split(':'), num = (a, d) => (a === '' || a == null || !Number.isFinite(Number(a)) ? d : Number(a)), fold = num(P, 2);
  if (m === 'custom') return `custom:::${fold}`;
  if (m in BAYES) { const p = num(v, 0.5); if (p <= 0 || p > 1) throw new Error(`"${t}": the second field is a probability, 0.05 to 1.`); return `${m}:${p}:${num(k, BAYES[m])}:${fold}`; }
  if (!METHODS[m] || !Number.isFinite(num(v, NaN))) throw new Error(`Cannot read the setup "${t}". Run help.`);
  return `${m}:${Number(v)}:${METHODS[m].log ? num(k, 0.01) : ''}:${fold}`;
}
// Draws of the curve for one series { x, y, slopes } (slopes: what neighbours showed, only used by near).
export function posterior(name, o, seed = 1) {
  const [m, , a] = name.split(':'), A = Number(a), days = m === 'near' ? BAYES.grow : A;
  const G = m === 'bspl' ? [] : [grow(o.x, o.y, { days, corr: CORR, seed, ...(m === 'near' && o.slopes ? { slopes: o.slopes, weight: A } : {}) })], S = m === 'grow' ? [] : [spline(o.x, o.y, { centre: m === 'bspl' ? A : CENTRE, seed })];
  return { x0: o.x[0], draws: [...G, ...S].flatMap((v) => v.draws) };
}
export const H = { daily, loess: loessPredict, METHODS, whittaker, remlFit, offset, median, quantile, grow, spline, peaksOf, agree, curve, waves };
export function ownFunction(text) { return new Function(`return (${text.replace(/^\uFEFF/, '').trim().replace(/;$/, '')})`)(); }
// Waves of one series: [{ peak, on50, off50, mid, dur, height, p?, lo?, hi? }]
export function find(name, o, { own = null, seed = 1, peaks = null } = {}) {
  const [m, v, k, P] = name.split(':'), fold = Number(P);
  if (m === 'custom') {
    const r = own(o.x, o.y, { ...H, slopes: o.slopes });
    if (typeof r[0] === 'number' && r.length >= o.x.at(-1) - o.x[0]) return waves(r, o.x[0], fold); // a curve
    return [...r].map((w) => (typeof w === 'number' ? { peak: w } : w)).sort((a, b) => a.peak - b.peak); // waves or their dates
  }
  if (m in BAYES) return agree(peaks ?? peaksOf(posterior(name, o, seed), fold), Number(v));
  return waves(METHODS[m].fit(o.x, o.y, Number(v), Number(k) || 0.01), o.x[0], fold);
}
export function trend(name, o, own = null, seed = 1) { // daily curve, for prediction; null for a function that returns waves
  const [m, v, k] = name.split(':');
  if (m === 'custom') { const r = own(o.x, o.y, { ...H, slopes: o.slopes }); return typeof r[0] === 'number' && r.length >= o.x.at(-1) - o.x[0] ? r : null; }
  return m in BAYES ? curve(posterior(name, o, seed)) : METHODS[m].fit(o.x, o.y, Number(v), Number(k) || 0.01);
}
// Peaks of all draws, kept in a file: a change of p alone needs no new draws.
export function stored(dir, key, make) {
  const f = join(dir, `${key.replace(/[^\w.-]/g, '_')}.json`);
  if (existsSync(f)) try { return JSON.parse(readFileSync(f, 'utf8')); } catch { /* made again */ }
  const v = make(), tmp = `${f}.${process.pid}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(tmp, JSON.stringify(v, (_, q) => (typeof q === 'number' ? Math.round(q * 10) / 10 : q)));
  try { renameSync(tmp, f); } catch { /* another process was first */ }
  return v;
}

// ─── Scores ──────────────────────────────────────────────────────────────────
export const GROUPS = { ordinary: ['O1', 'O2', 'O3'], close: ['W2', 'W3'], regional: ['R1', 'R3'] };
// Regional series carry shallow true waves (1.2- to 2-fold) that are neither rewarded nor penalized.
export const score = (o, W) => (o.grey ? judge(o, W, true) : compare(o.truth, W, covered(o.x), 42));
const sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => (a.length ? sum(a) / a.length : NaN);
// L: [{ set, cost, n }] -> error per group and their mean.
export function errors(L) {
  const by = {};
  for (const r of L) { const b = (by[r.set] ??= [0, 0]); b[0] += r.cost; b[1] += r.n; }
  const g = Object.fromEntries(Object.entries(GROUPS).map(([k, sets]) => [k, mean(sets.filter((q) => by[q]?.[1]).map((q) => by[q][0] / by[q][1]))]));
  return { ...g, error: mean(Object.values(g).filter(Number.isFinite)) };
}
// Median absolute error of the log viral load in held-out blocks of 14 days (every fifth block in turn).
export function predict(name, o, own = null, folds = 5) {
  const lim = Math.min(...o.y.filter((v) => v > 0)), out = [], block = (t) => Math.floor((t - o.x[0]) / 14) % folds;
  for (let k = 0; k < folds; k++) {
    const keep = o.x.map((t, i) => i).filter((i) => block(o.x[i]) !== k || i === 0 || i === o.x.length - 1), x = keep.map((i) => o.x[i]), f = trend(name, { ...o, x, y: keep.map((i) => o.y[i]) }, own);
    if (!f) return null;
    o.x.forEach((t, i) => { if (block(t) === k && i && i < o.x.length - 1) out.push(Math.abs(Math.log(Math.max(o.y[i], lim)) - Math.log(Math.max(f[t - x[0]], lim)))); });
  }
  return median(out);
}
export const halves = (o) => [0, 1].map((h) => { const j = o.x.map((_, i) => i).filter((i) => i % 2 === h); return { x: j.map((i) => o.x[i]), y: j.map((i) => o.y[i]), slopes: o.slopes }; });
export { covered, compare, pool, DT, sum, mean, quantile, median };
