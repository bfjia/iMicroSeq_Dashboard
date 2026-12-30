// Review, checks on simulated series with known truth. Usage: node analysis/review-2026-12-22/simulated.mjs   (about a minute)
// -> simulated.json
// A. Could the two SARS-CoV-2 methods detect a real difference in timing between two groups of sites, and how much of it?
// B. Does split-half reliability say how well a season's peak date measures the true date?
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { waves, covered, daily, match } from '../wave-characteristics/lib.mjs';
import { siteNoise, observe } from '../wave-characteristics/sim.mjs';
import * as D from './data.mjs';

const { rng, gauss, mean, sd, sum, r2, ci, quantile, SARS } = D;
const REPS = 60, SHIFTS = [0, 7, 14], SEED = 71e6, SEASON_REPS = 20;
const OWN = [0, 0.15]; // share of a site's waves that do not follow the region but fall 45 to 100 d earlier or later (as world.mjs)
const TASKS = [...OWN.flatMap((own) => SHIFTS.flatMap((shift) => Array.from({ length: REPS }, (_, rep) => ({ shift, rep, own })))), ...Array.from({ length: SEASON_REPS }, (_, season) => ({ season }))];

// A. Regions as in world.mjs set C1 (shared waves, lasting lag SD 5 d, lag per wave SD 5 d), but in a random half of each
// province's sites every wave comes `shift` days later.
function groups(S, { shift, rep, own }) {
  const out = { current: [], aligned: [] };
  Object.entries(Object.groupBy(S, (s) => s.province)).sort().forEach(([prov, list], g) => {
    if (list.length < 4) return;
    const r = rng(SEED + 1e6 * OWN.indexOf(own) + 1e5 * SHIFTS.indexOf(shift) + 100 * rep + g), u = (p, q) => p + (q - p) * r(), a = Math.min(...list.map((s) => s.x[0])), b = Math.max(...list.map((s) => s.x.at(-1)));
    const w = [], base = u(0.03, 0.2), order = list.map((_, i) => [r(), i]).sort((p, q) => p[0] - q[0]).map((p) => p[1]), late = new Set(order.slice(0, list.length >> 1));
    for (let c = a - u(0, 200); c < b + 100; c += u(60, 200)) w.push({ c, h: Math.exp(0.6 * gauss(r)), up: Math.LN2 / u(7, 28), down: Math.LN2 / u(10, 45) });
    const sites = list.map((s, i) => {
      const lag = 5 * gauss(r) + (late.has(i) ? shift : 0), v = w.map((o) => ({ ...o, c: o.c + lag + 5 * gauss(r) + (own && r() < own ? (r() < 0.5 ? -1 : 1) * (45 + 55 * r()) : 0), h: o.h * Math.exp(0.3 * gauss(r)) })), b0 = base * Math.exp(0.3 * gauss(r));
      const f = (t) => v.reduce((q, { c, h, up, down }) => q + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), b0);
      return { x: s.x, y: observe(s.x, f, siteNoise(s), r), province: prov, late: late.has(i) ? 1 : 0, lag, truth: waves(Float64Array.from(daily(s.x[0], s.x.at(-1)), f), s.x[0], 1.5).map((q) => q.peak - lag) };
    });
    for (const s of sites) for (const m of ['current', 'aligned']) {
      const F = D.inside(s, m === 'current' ? D.current(s.x, s.y) : D.aligned(s.x, s.y, D.peers(sites, s))).map((q) => q.peak);
      // Distance of each date found from the region's wave, so waves of different dates can be averaged. The site's lag stays in.
      const e = match(s.truth, F, 42).map(([i, j]) => F[j] - s.truth[i]);
      if (e.length) out[m].push({ g: prov, late: s.late, lag: s.lag, e: mean(e), n: e.length });
    }
  });
  // Group difference within province, sites as the unit, as a site-to-site comparison would estimate it.
  return Object.fromEntries(Object.entries(out).map(([m, v]) => {
    const G = Object.values(Object.groupBy(v, (o) => o.g)).filter((q) => q.length >= 3 && new Set(q.map((o) => o.late)).size === 2), P = G.flatMap((q) => { const a = mean(q.map((o) => o.late)), b = mean(q.map((o) => o.e)), c = mean(q.map((o) => o.lag)); return q.map((o) => [o.late - a, o.e - b, o.lag - c]); });
    const xx = sum(P.map((p) => p[0] ** 2)), b = sum(P.map((p) => p[0] * p[1])) / xx, df = P.length - G.length - 1, se = Math.sqrt(sum(P.map((p) => (p[1] - b * p[0]) ** 2)) / df / xx);
    return [m, { b, se, sig: Math.abs(b / se) > 1.98, n: P.length, keep: sum(P.map((p) => p[1] * p[2])) / sum(P.map((p) => p[2] ** 2)) }];
  }));
}

// B. One influenza-like wave a year at the real influenza A dates; sites differ by a true lag (SD 5, 10 or 20 d). Reliability from
// alternate samples (as published) against the squared correlation of the full-series date with the true date.
function seasons(S, { season }) {
  const out = {};
  for (const lagSd of [5, 10, 20]) {
    const r = rng(SEED + 9e6 + 100 * season + lagSd), pts = [], u = (p, q) => p + (q - p) * r();
    const a = Math.min(...S.map((s) => s.x[0])), b = Math.max(...S.map((s) => s.x.at(-1))), W = [];
    for (let c = a - u(0, 200); c < b + 100; c += u(350, 380)) W.push({ c, up: Math.LN2 / u(7, 21), down: Math.LN2 / u(10, 35) });
    for (const s of S) {
      const lag = lagSd * gauss(r), v = W.map((o) => ({ ...o, h: Math.exp(0.6 * gauss(r)), c: o.c + lag }));
      const f = (t) => v.reduce((q, { c, h, up, down }) => q + (h * (up + down)) / (down * Math.exp(Math.min(500, -up * (t - c))) + up * Math.exp(Math.min(500, down * (t - c)))), 0.005);
      const y = observe(s.x, f, siteNoise(s), r), half = (h) => { const k = s.x.map((_, i) => i).filter((i) => i % 2 === h); return [k.map((i) => s.x[i]), k.map((i) => y[i])]; };
      const T = waves(Float64Array.from(daily(s.x[0], s.x.at(-1)), f), s.x[0], 2).map((w) => w.peak), full = covered(s.x), [A, B] = [half(0), half(1)], F = [[s.x, y], A, B].map(([p, q]) => D.current(p, q).map((w) => w.peak)), ca = covered(A[0]), cb = covered(B[0]);
      T.forEach((t) => {
        if (!full(t) || !ca(t) || !cb(t)) return;
        const near = F.map((p) => p.filter((d) => Math.abs(d - t) <= 90).sort((m, n) => Math.abs(m - t) - Math.abs(n - t))[0]);
        if (near.every((d) => d != null)) pts.push({ g: Math.round((t - lag - W[0].c) / 365), v: [t, ...near] });
      });
    }
    const G = Object.values(Object.groupBy(pts, (p) => p.g)).filter((g) => g.length >= 5), c = [[], [], [], []];
    for (const g of G) for (let k = 0; k < 4; k++) { const m = mean(g.map((p) => p.v[k])); g.forEach((p) => c[k].push(p.v[k] - m)); }
    const cor = (p, q) => sum(p.map((v, i) => v * q[i])) / Math.sqrt(sum(p.map((v) => v * v)) * sum(q.map((v) => v * v))), h = cor(c[2], c[3]);
    out[lagSd] = { splitHalf: (2 * h) / (1 + h), actual: cor(c[0], c[1]) ** 2, sd: sd(c[1]), err: sd(c[0].map((v, i) => c[1][i] - v)), n: pts.length };
  }
  return out;
}

const load = () => { const S = D.read(D.DEC), P = D.parts(); return { sars: D.oneSars(S).filter((s) => P.get(s.id) === 'test'), flu: D.siteSeries(S).filter((s) => D.virusOf(s) === 'Influenza A') }; };
if (!isMainThread) {
  const L = load();
  parentPort.on('message', (i) => { if (i < 0) process.exit(0); parentPort.postMessage({ i, r: TASKS[i].season == null ? groups(L.sars, TASKS[i]) : seasons(L.flu, TASKS[i]) }); });
  parentPort.postMessage({ i: -1 });
} else if (import.meta.filename === process.argv[1]) {
  const res = new Array(TASKS.length), t0 = Date.now();
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, Math.min(availableParallelism() - 4, Number(process.env.THREADS) || 12)) }, () => new Promise((ok, bad) => {
    const w = new Worker(import.meta.filename, { workerData: { indexes: [] } }); // indexes: see ../wave-characteristics/run.mjs
    w.on('message', ({ i, r }) => { if (i >= 0) res[i] = r; w.postMessage(next < TASKS.length ? next++ : -1); });
    w.on('error', bad);
    w.on('exit', ok);
  })));
  const groupsOut = OWN.flatMap((own) => SHIFTS.map((shift) => ({ own, shift, ...Object.fromEntries(['current', 'aligned'].map((m) => {
    const v = res.filter((_, i) => TASKS[i].shift === shift && TASKS[i].own === own).map((o) => o[m]);
    return [m, { sites: Math.round(mean(v.map((o) => o.n))), estimate: r2(mean(v.map((o) => o.b))), estimateSe: r2(sd(v.map((o) => o.b)) / Math.sqrt(v.length)), statedSe: r2(mean(v.map((o) => o.se))), realSd: r2(sd(v.map((o) => o.b))), significant: r2(mean(v.map((o) => (o.sig ? 1 : 0)))), lagKept: r2(mean(v.map((o) => o.keep))) }];
  })) })));
  const se = res.filter((_, i) => TASKS[i].season != null), reliability = [5, 10, 20].map((k) => ({ lagSd: k, ...Object.fromEntries(['splitHalf', 'actual', 'sd', 'err', 'n'].map((f) => [f, r2(mean(se.map((o) => o[k][f])))])), splitHalfRange: ci(se.map((o) => o[k].splitHalf)), actualRange: ci(se.map((o) => o[k].actual)) }));
  const out = { reps: REPS, seasonReps: SEASON_REPS, groups: groupsOut, reliability };
  writeFileSync(join(import.meta.dirname, 'simulated.json'), `${JSON.stringify(out, null, 1)}\n`);
  console.log(JSON.stringify(out, null, 1).replace(/\n\s{4,}/g, ' '), `${Math.round((Date.now() - t0) / 1000)} s`);
}
