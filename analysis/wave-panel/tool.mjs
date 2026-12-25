// Wave panel: the only tool the agents were given. It reads one part of the data and writes nothing.
// Usage: node analysis/wave-panel/tool.mjs <part, e.g. p07> <command> [setups]      (no command: help)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { rng, quantile, median, loessPredict } from '../loess-span/lib.mjs';
import { METHODS, waves, compare, covered, daily, offset, whittaker, remlFit, match } from '../wave-characteristics/lib.mjs';

const CUT = 42, sum = (a) => a.reduce((p, q) => p + q, 0), mean = (a) => (a.length ? sum(a) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(sum(a.map((v) => (v - m) ** 2)) / (a.length - 1)); };
const f1 = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const date = (d) => new Date(Math.round(d) * 864e5).toISOString().slice(0, 10);

const HELP = `Setups are written method:setting:c:fold
  method   span     LOESS degree 2, original scale; setting = share of the samples (0.05-0.6)
           win      LOESS degree 2, original scale; setting = window in days
           logwin   LOESS degree 2, log scale; window in days
           logwin1  LOESS degree 1, log scale; window in days
           roblog   as logwin, outliers down-weighted
           roll     centred rolling mean, original scale; window in days
           whit     penalized spline, log scale; setting = log10 penalty (2-7)
           whitd    as whit, samples weighted by the days they stand for (3-7)
           reml     penalized spline, log scale, penalty estimated per series; setting = lowest log10 penalty allowed (1-5)
           shared   penalized spline, log scale, penalty from the site's noise; setting = log10 process SD (-3.5 to -1.75)
           custom   your own function, piped in as text (see below); setting and c are ignored
  c        constant added before the logarithm, as a share of the 95th percentile (0.003-0.1). Leave empty on the original scale.
  fold     smallest rise and fall that counts as a wave (e.g. 1.5, 2, 3)
  Any value may be used, not only those that 'scan' tries. The dashboard's current trend is span:0.2::2
Commands
  info                    the series in your part
  scan <method> [c] [fold]   error for a range of settings
  score <setup> ...       simulated series with known waves: error, missed and false waves, bias and SD of each characteristic
  compare <setupA> <setupB>  ratio of the errors A/B with a 95% interval (resampling series)
  stress <setup> ...      weekly instead of denser samples, last 365 days only, and false waves in pure noise
  observed <setup>        waves found in the real series, and agreement between two halves of the samples
  sites <setup>           real series: is a site early or late compared with the others in your part, again and again?
  data <series number>    the real samples of one series
Custom method (PowerShell), called as f(x, y, H): x = day numbers, y = values; return one value per day from x[0] to the last x:
  @'
  (x, y, H) => { const g = H.daily(x[0], x[x.length - 1]); return H.loess(x, y, g, { window: 90 }).fit; }
  '@ | node analysis/wave-panel/tool.mjs p07 score custom:::2
  H has daily, loess(x, y, at, {window|span, degree, clamp}), METHODS[name].fit(x, y, setting, c), whittaker, remlFit, offset, median, quantile.
Error = days per true wave: difference in peak date of each matched wave (within 42 d), plus 21 d for each missed or false wave.
Detecting nothing scores 21. Waves within 28 d of the ends of a record or near gaps over 21 d are not scored.`;

const [part, cmd, ...args] = process.argv.slice(2);
if (!/^p\d\d$/.test(part || '') || !cmd || cmd === 'help') { console.log(HELP); process.exit(0); }
const D = JSON.parse(readFileSync(join(import.meta.dirname, 'parts', `${part}.json`), 'utf8'));
const H = { daily, loess: loessPredict, METHODS, whittaker, remlFit, offset, median, quantile };
let own = null;
function setup(t) {
  const [m, v, k, P] = t.split(':');
  if (m === 'custom') own ??= new Function(`return (${readFileSync(0, 'utf8').replace(/^\uFEFF/, '').trim().replace(/;$/, '')})`)();
  else if (!METHODS[m] || !Number.isFinite(Number(v || NaN))) throw new Error(`Cannot read the setup "${t}". Run without a command for help.`);
  const c = { name: t, P: Number(P) || 2 };
  c.waves = (x, y) => waves(m === 'custom' ? own(x, y, H) : METHODS[m].fit(x, y, Number(v), Number(k) || 0.01), x[0], c.P);
  return c;
}
const all = D.series.flatMap((s, i) => s.sims.map((o) => ({ ...o, i, ok: covered(o.x) })));
const run = (c, S = all) => S.map((o) => ({ i: o.i, set: o.set, ...compare(o.truth, c.waves(o.x, o.y), o.ok, CUT) }));
// Pooled within each simulated set, then the mean of the sets.
const error = (R) => mean(Object.values(Object.groupBy(R, (r) => r.set)).map((g) => sum(g.map((r) => r.cost)) / sum(g.map((r) => r.n))).filter(Number.isFinite));
const row = (R) => {
  const p = R.flatMap((r) => r.pairs), n = sum(R.map((r) => r.n)), miss = sum(R.map((r) => r.miss)), extra = sum(R.map((r) => r.extra));
  const e = (g) => { const v = p.map(([t, w]) => g(w) - g(t)).filter(Number.isFinite); return `${f1(mean(v))} +- ${f1(sd(v))}`; };
  return { error: f1(error(R), 2), waves: n, 'found %': f1((100 * (n - miss)) / n, 0), 'real %': f1((100 * (n - miss)) / (n - miss + extra), 0), 'peak d': e((w) => w.peak), 'onset d': e((w) => w.on50), 'mid d': e((w) => w.mid), 'duration d': e((w) => w.dur), 'ln height': (() => { const v = p.map(([t, w]) => Math.log(w.height / t.height)); return `${f1(mean(v), 2)} +- ${f1(sd(v), 2)}`; })() };
};
const show = (o) => console.table(o);
const thin = (x, y) => { const k = []; let next = -Infinity; x.forEach((t, i) => { if (t >= next) { k.push(i); next = x[0] + 7 * (Math.floor((t - x[0]) / 7) + 1); } }); return [k.map((i) => x[i]), k.map((i) => y[i])]; };
const gap = (x) => median(x.slice(1).map((d, i) => d - x[i]));

if (cmd === 'info') {
  console.log(`Virus: ${D.virus}. ${D.series.length} real series, ${all.length} simulated series at the same sampling dates.`);
  console.log('Simulated sets: S1 = artificial waves and noise; S2 = curves of real clinical test positivity; S3 = S1 waves with real measurement noise (SARS-CoV-2 only).');
  show(D.series.map((s) => ({ site: `${s.site}, ${s.province}`.slice(0, 60), samples: s.x.length, from: date(s.x[0]), to: date(s.x.at(-1)), 'days between': gap(s.x), 'noise SD (ln)': f1(s.noise.sigma, 2), 'at or below limit %': f1(100 * s.noise.share, 0) })));
} else if (cmd === 'scan') {
  const [m, k, P] = args, M = METHODS[m];
  if (!M) throw new Error('scan needs a method name; run without a command for help.');
  show(M.grid.map((v) => { const c = setup(`${m}:${v}:${k ?? ''}:${P ?? ''}`), r = row(run(c)); return { setup: c.name, error: r.error, 'found %': r['found %'], 'real %': r['real %'] }; }));
} else if (cmd === 'score') {
  show(Object.fromEntries(args.map((a) => [a, row(run(setup(a)))])));
} else if (cmd === 'compare') {
  const [A, B] = args.slice(0, 2).map((a) => run(setup(a))), r = rng(1), n = D.series.length, by = (R) => D.series.map((_, i) => R.filter((o) => o.i === i)), a = by(A), b = by(B);
  const boot = Array.from({ length: 1000 }, () => { const k = Array.from({ length: n }, () => Math.floor(r() * n)); return error(k.flatMap((i) => a[i])) / error(k.flatMap((i) => b[i])); }).filter(Number.isFinite);
  console.log(`error ${f1(error(A), 2)} against ${f1(error(B), 2)}; ratio ${f1(error(A) / error(B), 2)}, 95% interval ${f1(quantile(boot, 0.025), 2)} to ${f1(quantile(boot, 0.975), 2)} (${n} series)`);
} else if (cmd === 'stress') {
  show(Object.fromEntries(args.map((a) => {
    const c = setup(a), W = [], F = [], Y = [], G = [];
    for (const o of all) {
      if (gap(o.x) <= 3.5) { const [x, y] = thin(o.x, o.y), ok = covered(x); W.push({ set: o.set, ...compare(o.truth, c.waves(x, y), ok, CUT) }); F.push({ set: o.set, ...compare(o.truth, c.waves(o.x, o.y).filter((w) => w.peak >= x[0] && w.peak <= x.at(-1)), ok, CUT) }); }
      if (o.x.at(-1) - o.x[0] >= 730) { const k = o.x.findIndex((t) => t > o.x.at(-1) - 365), x = o.x.slice(k), y = o.y.slice(k); if (x.length >= 20) { const ok = covered(x); Y.push({ set: o.set, ...compare(o.truth, c.waves(x, y), ok, CUT) }); G.push({ set: o.set, ...compare(o.truth, c.waves(o.x, o.y), ok, CUT) }); } }
    }
    const shift = (R, Q, g) => f1(mean(R.flatMap((r) => r.pairs.map(([t, w]) => g(w) - g(t)))) - mean(Q.flatMap((r) => r.pairs.map(([t, w]) => g(w) - g(t)))));
    let nw = 0, yr = 0;
    for (const s of D.series) { nw += c.waves(s.x, s.none).filter((w) => covered(s.x)(w.peak)).length; yr += (s.x.at(-1) - s.x[0]) / 365.25; }
    return [a, { 'error dense': f1(error(F), 1), 'weekly': f1(error(W), 1), 'onset shift weekly d': W.length ? shift(W, F, (w) => w.on50) : '-', 'error full record': f1(error(G), 1), 'last year only': f1(error(Y), 1), 'duration shift d': Y.length ? shift(Y, G, (w) => w.dur) : '-', 'false waves/yr in noise': f1(nw / yr, 2) }];
  })));
} else if (cmd === 'observed') {
  const c = setup(args[0]);
  let cost = 0, k = 0;
  for (const [i, s] of D.series.entries()) {
    const ok = covered(s.x), W = c.waves(s.x, s.y).filter((w) => ok(w.peak)), half = [0, 1].map((h) => s.x.map((_, j) => j).filter((j) => j % 2 === h)).map((j) => [j.map((q) => s.x[q]), j.map((q) => s.y[q])]);
    const [ca, cb] = half.map(([x]) => covered(x)), R = compare(c.waves(...half[0]), c.waves(...half[1]), (d) => ca(d) && cb(d), CUT);
    cost += R.cost; k += R.pairs.length + (R.miss + R.extra) / 2;
    console.log(`${i + 1}. ${s.site}: ${W.map((w) => `${date(w.peak)} (onset ${date(w.on50)}, ${f1(w.dur, 0)} d)`).join('; ') || 'none'}`);
  }
  console.log(`Disagreement between two halves of the samples: ${f1(cost / k)} d per wave (${f1(k, 0)} waves)`);
} else if (cmd === 'sites') {
  const c = setup(args[0]), W = D.series.map((s) => { const ok = covered(s.x); return c.waves(s.x, s.y).filter((w) => ok(w.peak)).map((w) => w.peak); });
  const lag = W.map((w, i) => w.map((d) => { const o = W.flatMap((v, j) => (D.series[j].id === D.series[i].id || !v.length ? [] : [v.reduce((a, b) => (Math.abs(b - d) < Math.abs(a - d) ? b : a)) - d])).filter((v) => Math.abs(v) <= CUT); return o.length >= 2 ? -median(o) : null; }).filter((v) => v != null));
  show(D.series.map((s, i) => ({ site: s.site.slice(0, 40), waves: lag[i].length, 'mean lag d': f1(mean(lag[i])), lags: lag[i].map((v) => f1(v, 0)).join(' ') })));
  let xy = 0, xx = 0, n = 0;
  for (const l of lag) for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) { xy += l[a] * l[b]; xx += (l[a] ** 2 + l[b] ** 2) / 2; n++; }
  console.log(n ? `Correlation of a site's lag between waves: ${f1(xy / xx, 2)} (${n} pairs; 0 = no lasting difference, 1 = always the same)` : 'Too few shared waves.');
} else if (cmd === 'data') {
  const s = D.series[Number(args[0]) - 1];
  console.log(`${s.site} (${s.unit})\n${s.x.map((d, i) => `${date(d)} ${s.y[i]}`).join('\n')}`);
} else console.log(HELP);
