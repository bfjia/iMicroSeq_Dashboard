// Bayes panel: the only tool the agents were given. It reads one part of the data, prints, and counts its runs.
// Usage: node analysis/bayes-panel/tool.mjs <agent, e.g. B017> <command> [setups]      (no command: help)
import { readFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rng } from '../loess-span/lib.mjs';
import { AGENTS } from './brief.mjs';
import { BAYES, DASH, REML, nameOf, isBayes, posterior, find, ownFunction, stored, score, errors, predict, halves, covered, compare, sum, mean, quantile, median } from './setups.mjs';
import { peaksOf } from './bayes.mjs';

const LIMIT = 30, WINTER = [Date.parse('2021-12-15') / 864e5, Date.parse('2022-02-28') / 864e5];
const f1 = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-'), date = (d) => new Date(Math.round(d) * 864e5).toISOString().slice(0, 10);
const HELP = `Setups are written method:setting:c:fold
  Bayesian: draw 100 possible true curves given the samples; a wave is reported if at least a share p of the draws has it
           grow     grow:p:days:fold    log viral load grows or declines at a rate that changes every so many days (default 30; try 15-90)
           bspl     bspl:p:centre:fold  penalized spline, penalty averaged over its uncertainty; prior centre of log10 penalty (default 3.5; 2.5-5)
           avg      avg:p:days:fold     draws of grow and bspl together (default 30 days)
           near     near:p:weight:fold  as avg, but neighbouring sites inform the growth rates; weight 0-0.95 (default 0.8)
  Other    reml     penalized spline, log scale, penalty estimated per series; setting = lowest log10 penalty allowed (1-5)
           whit     penalized spline, log scale; setting = log10 penalty (2-7)
           logwin   LOESS degree 2, log scale; window in days
           roblog   as logwin, outliers down-weighted
           span     LOESS degree 2, original scale; setting = share of the samples
           roll     centred rolling mean, original scale; window in days
           custom   your own function, piped in as text (see below)
  c        constant added before the logarithm, as a share of the 95th percentile (0.003-0.1)
  fold     smallest rise and fall that counts as a wave (e.g. 1.5, 2, 3)
  Two references: ${REML} (the spline to beat) and ${DASH} (the dashboard's current trend)
  Examples: avg:0.5:30:2   near:0.6:0.8:2   reml:3:0.02:2   logwin:140:0.02:2
Commands (each is one run; at most ${LIMIT} runs; several setups in one command are allowed, at most 6)
  info                    the series in your part
  score <setup> ...       simulated series with known waves: error in three groups, waves found, waves that are real, dates
  scan <method> [third field] [fold]   error for a range of the first setting
  compare <setupA> <setupB>  ratio of the errors A/B with a 95% interval (resampling sites)
  winter <setup> ...      winter wave 2021-22: found in replicas that have it, in replicas that do not, and in your real series
  noise <setup> ...       false waves per year in pure noise
  trust <Bayesian setup>  are the probabilities right, and do the 90% intervals contain the true dates?
  observed <setup>        waves found in the real series, and agreement between two halves of the samples
  predict <setup> ...     real series: error of predicting blocks of 14 days that were held out
  sites <setup> ...       regional series: is a site's true lead or lag behind its neighbours kept?
  data <series number>    the real samples of one series
Custom method (PowerShell), called as f(x, y, H): x = day numbers, y = values. Return one value per day from x[0] to the last x, or a list of waves [{ peak: day, p: probability }]:
  @'
  (x, y, H) => { const d = H.grow(x, y, { days: 25 }).draws.concat(H.spline(x, y, { centre: 3 }).draws); return H.agree(H.peaksOf({ x0: x[0], draws: d }, 2), 0.5); }
  '@ | node analysis/bayes-panel/tool.mjs B007 score custom:::2
  H has grow(x, y, { days, corr, slopes, weight }), spline(x, y, { centre, spread }), peaksOf(posterior, fold), agree(peaks, p, days), curve(posterior), slopes (neighbours, may be missing),
  daily, loess(x, y, at, {window|span, degree, clamp}), METHODS[name].fit(x, y, setting, c), waves(curve, firstDay, fold), offset, median, quantile.
Error = days per true wave: difference in peak date of each matched wave (within 42 d), plus 21 d for each missed or false wave. Reporting nothing scores 21.
Groups: ordinary = waves 90-210 d apart; close = waves 70-100 d apart; regional = waves mostly shared between neighbouring sites. error = mean of the three.
Waves within 28 d of the ends of a record or near gaps over 21 d are not scored.`;

const [id, cmd, ...args] = process.argv.slice(2), me = AGENTS.find((a) => a.id === id), TMP = join(tmpdir(), 'bayes-panel');
if (!me || !cmd || cmd === 'help') { console.log(HELP); process.exit(0); }
mkdirSync(TMP, { recursive: true });
const log = join(TMP, `${id}.runs`);
appendFileSync(log, `${cmd} ${args.join(' ')}\n`);
const n = readFileSync(log, 'utf8').trim().split('\n').length;
if (n > LIMIT) { console.log(`Run ${n}: the limit of ${LIMIT} runs is reached. Give your final answer now.`); process.exit(0); }
console.log(`Run ${n} of ${LIMIT}`);

const D = JSON.parse(readFileSync(join(import.meta.dirname, 'parts', `${me.part}.json`), 'utf8')), S = D.series;
const all = [...S.flatMap((s) => s.sims.map((o) => ({ ...o, site: s.id }))), ...D.regional].map((o, j) => ({ ...o, j })), scored = all.filter((o) => !/W[01]/.test(o.set)), show = (o) => console.table(o);
let own = null;
if (args.some((a) => a.startsWith('custom'))) own = ownFunction(readFileSync(0, 'utf8'));
const names = () => { if (args.length > 6) throw new Error('At most 6 setups in one command.'); return args.map(nameOf); };
// The peaks of all draws are kept between runs, so changing p is fast.
function peaks(name, kind, list) {
  if (!isBayes(name)) return list.map(() => null);
  const [m, , a, P] = name.split(':');
  return stored(join(TMP, 'draws'), `${me.part}-${kind}-${m}-${a}-${P}`, () => list.map((o, j) => peaksOf(posterior(name, o, j + 1), Number(P)).map((w) => w.map(({ peak, on50, off50, mid, dur, height }) => ({ peak, on50, off50, mid, dur, height })))));
}
const run = (name, kind, list) => { const K = peaks(name, kind, list); return list.map((o, j) => find(name, o, { own, seed: j + 1, peaks: K[j] })); };
const judged = (name) => { const W = run(name, 'sims', all); return scored.map((o) => ({ set: o.set, site: o.site, W: W[o.j], o, ...score(o, W[o.j]) })); };
function row(R) {
  const e = errors(R), k = sum(R.map((r) => r.n)), miss = sum(R.map((r) => r.miss)), extra = sum(R.map((r) => r.extra)), d = R.flatMap((r) => r.pairs.map(([t, w]) => w.peak - t.peak)), m = mean(d);
  return { error: f1(e.error, 2), ordinary: f1(e.ordinary), close: f1(e.close), regional: f1(e.regional), waves: k, 'found %': f1((100 * (k - miss)) / k, 0), 'real %': f1((100 * (k - miss)) / (k - miss + extra), 0), 'peak date error d': `${f1(m)} +- ${f1(Math.sqrt(mean(d.map((v) => (v - m) ** 2))))}` };
}
const real = S.map((s) => ({ x: s.x, y: s.y, slopes: s.slopes, site: s.id }));

if (cmd === 'info') {
  console.log(`SARS-CoV-2. ${S.length} real series; ${scored.length} simulated series at the same sampling dates, ${sum(scored.map((o) => score(o, []).n))} true waves; ${all.length - scored.length} replicas of the winter 2021-22 wave (command winter).`);
  show(S.map((s) => ({ site: `${s.site}, ${s.province}`.slice(0, 60), samples: s.x.length, from: date(s.x[0]), to: date(s.x.at(-1)), 'days between': median(s.x.slice(1).map((d, i) => d - s.x[i])), 'noise SD (ln)': f1(s.noise.sigma, 2), 'at or below limit %': f1(100 * s.noise.share, 0), neighbours: s.peers })));
} else if (cmd === 'score') show(Object.fromEntries(names().map((n) => [n, row(judged(n))])));
else if (cmd === 'scan') {
  const [m, k = '', P = ''] = args, G = { reml: [1, 2, 3, 3.5, 4, 4.5, 5], whit: [3, 3.5, 4, 4.5, 5, 5.5], span: [0.05, 0.1, 0.15, 0.2, 0.3], roll: [21, 42, 56, 84] }[m] ?? (m in BAYES ? [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8] : [56, 84, 112, 140, 168, 196, 224]);
  show(Object.fromEntries(G.map((v) => nameOf(`${m}:${v}:${k}:${P}`)).map((n) => [n, row(judged(n))])));
} else if (cmd === 'compare') {
  const [A, B] = names().map(judged), r = rng(1), ids = [...new Set(A.map((o) => o.site))], by = (R) => new Map(ids.map((s) => [s, R.filter((o) => o.site === s)])), a = by(A), b = by(B);
  const boot = Array.from({ length: 1000 }, () => { const k = ids.map(() => ids[Math.floor(r() * ids.length)]); return errors(k.flatMap((s) => a.get(s))).error / errors(k.flatMap((s) => b.get(s))).error; }).filter(Number.isFinite);
  console.log(`error ${f1(errors(A).error, 2)} against ${f1(errors(B).error, 2)}; ratio ${f1(errors(A).error / errors(B).error, 2)}, 95% interval ${f1(quantile(boot, 0.025), 2)} to ${f1(quantile(boot, 0.975), 2)} (${ids.length} sites)`);
} else if (cmd === 'winter') {
  const mid = (WINTER[0] + WINTER[1]) / 2, has = (o, W) => W.some((w) => w.peak >= WINTER[0] && w.peak <= WINTER[1]);
  show(Object.fromEntries(names().map((n) => {
    const W = run(n, 'sims', all), part = (q) => { const L = all.filter((o) => o.set === q && covered(o.x)(mid)); return L.length ? `${L.filter((o) => has(o, W[o.j])).length} of ${L.length}` : '-'; }, O = run(n, 'real', real), L = real.map((o, i) => [o, O[i]]).filter(([o]) => covered(o.x)(mid));
    return [n, { 'replicas with the wave': part('W1'), 'replicas without it': part('W0'), 'real series': `${L.filter(([o, w]) => has(o, w)).length} of ${L.length}` }];
  })));
} else if (cmd === 'noise') {
  const L = S.map((s) => ({ x: s.x, y: s.none }));
  show(Object.fromEntries(names().map((n) => [n, { 'false waves per year': f1(sum(run(n, 'none', L).map((W, i) => W.filter((w) => covered(L[i].x)(w.peak)).length)) / sum(L.map((o) => (o.x.at(-1) - o.x[0]) / 365.25)), 2) }])));
} else if (cmd === 'trust') {
  const name = names()[0];
  if (!isBayes(name)) throw new Error('trust needs grow, bspl, avg or near.');
  const [m, , a, P] = name.split(':'), R = judged(`${m}:0.1:${a}:${P}`), B = [0.1, 0.3, 0.5, 0.7, 0.9, 1.01], hit = R.flatMap((r) => { const T = new Set(r.pairs.map(([, w]) => w)), ok = covered(r.o.x); return r.W.filter((w) => T.has(w) || (ok(w.peak) && !(r.o.grey ?? []).some((g) => Math.abs(g - w.peak) <= 21))).map((w) => [w.p, T.has(w)]); });
  show(B.slice(1).map((b, i) => { const h = hit.filter(([p]) => p >= B[i] && p < b); return { 'stated probability': `${B[i]}-${Math.min(1, b)}`, waves: h.length, 'mean stated %': f1(100 * mean(h.map((v) => v[0])), 0), 'really true %': f1(100 * mean(h.map((v) => +v[1])), 0) }; }));
  const q = judged(name).flatMap((r) => r.pairs);
  console.log(`90% intervals of ${name}: contain the true peak date in ${f1(100 * mean(q.map(([t, w]) => +(t.peak >= w.lo - 0.5 && t.peak <= w.hi + 0.5))), 0)}% of ${q.length} waves; median width ${f1(median(q.map(([, w]) => w.hi - w.lo)), 0)} d`);
} else if (cmd === 'observed') {
  const n = names()[0], W = run(n, 'real', real);
  let cost = 0, k = 0;
  S.forEach((s, i) => {
    const ok = covered(s.x), h = halves(real[i]), F = h.map((o, q) => find(n, o, { own, seed: q + 1 })), c = h.map((o) => covered(o.x)), r = compare(F[0], F[1], (d) => c[0](d) && c[1](d), 42);
    cost += r.cost; k += r.pairs.length + (r.miss + r.extra) / 2;
    console.log(`${i + 1}. ${s.site}: ${W[i].filter((w) => ok(w.peak)).map((w) => `${date(w.peak)}${w.p ? ` (p ${f1(w.p, 2)}, ${date(w.lo)} to ${date(w.hi)})` : ''}`).join('; ') || 'none'}`);
  });
  console.log(`Disagreement between two halves of the samples: ${f1(cost / k)} d per wave (${f1(k, 0)} waves)`);
} else if (cmd === 'predict') {
  const L = names(), T = L.map((n) => real.map((o) => predict(n, o, own)));
  show(Object.fromEntries(L.map((n, j) => [n, T[j][0] == null ? { note: 'needs a curve, not a list of waves' } : { 'median error (ln), mean of series': f1(mean(T[j]), 3), ...Object.fromEntries(T[j].map((v, i) => [`series ${i + 1}`, f1(v, 2)])) }])));
} else if (cmd === 'sites') {
  show(Object.fromEntries(names().map((n) => { const R = judged(n).filter((r) => /^R/.test(r.set)), P = R.flatMap((r) => r.pairs.map(([t, w]) => [r.o.lag, w.peak - t.peak])), m = mean(P.map((p) => p[0])), v = sum(P.map((p) => (p[0] - m) ** 2)); return [n, { waves: P.length, 'share of the true lag kept %': f1(100 * (1 + sum(P.map((p) => (p[0] - m) * p[1])) / v), 0), 'peak date error SD d': f1(Math.sqrt(mean(P.map((p) => p[1] ** 2)))) }]; })));
} else if (cmd === 'data') {
  const s = S[Number(args[0]) - 1];
  console.log(`${s.site} (${s.unit})\n${s.x.map((d, i) => `${date(d)} ${s.y[i]}`).join('\n')}`);
} else console.log(HELP);
