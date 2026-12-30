// Wave panel analysis, page part (analysis.html?a=wave-panel). Every number comes from
// public/analysis/wave-panel/results.json, written by analysis/wave-panel/evaluate.mjs, and short-waves.json and
// true-waves.json, written by short.mjs and true-waves.mjs there (method: README.md).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { getJSON } from './viral.js';
import { embed, dataTable } from './charts.js';
import { define, glossaryList, howTo } from './glossary.js';
import { num, signedNum, pct, range, esc, section, text, REVIEW, reviewLink } from './analysis-wave-characteristics.js';

const INK = '#52514e', DASH = 'span:0.2::2', REF = 'logwin:196:0.003:2', REML = 'reml:3:0.02:2', STIFF = 'whit:4.5:0.02:2', WHIT = 'whit:4:0.02:2', SC2 = 'SARS-CoV-2';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.',
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.',
  'Rahmathullah AS, García-Fernández ÁF, Svensson L. Generalized optimal sub-pattern assignment metric. 20th International Conference on Information Fusion; 2017. arXiv:1601.05585.',
  'Silberzahn R, Uhlmann EL, Martin DP, et al. Many analysts, one data set: making transparent how variations in analytic choices affect results. Adv Methods Pract Psychol Sci. 2018;1(3):337–356.',
];

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
const METHOD = { span: 'LOESS, span', win: 'LOESS, original scale', logwin: 'LOESS, log scale', logwin1: 'LOESS degree 1, log scale', roblog: 'Robust LOESS, log scale', whit: 'Penalized spline, fixed penalty', whitd: 'Penalized spline, fixed penalty, weighted by sampling gaps', reml: 'Penalized spline, REML', shared: 'Penalized spline, penalty from site noise' };
const KINDS = { spline: 'Penalized spline', loess: 'LOESS', blend: 'Average of several smoothers' };
export function setupText(name) {
  const [m, v, c, P] = name.split(':');
  if (m === 'custom') return `Average of several smoothers (agent ${v}), ${P}-fold`;
  const d = String(v).replace('-', '−');
  return `${METHOD[m]}, ${m === 'span' ? d : /win|rob/.test(m) ? `${d} d` : m === 'reml' ? `minimum log10 λ ${d}` : m === 'shared' ? `log10 SD ${d}` : `log10 λ ${d}`}${c && name !== REF ? `, c = ${c}` : ''}, ${P}-fold`;
}
export const setup = (R, name) => R.setups.find((s) => s.name === name);
const est = (b, d = 2) => `${num(b.est, d)} (95% CI ${range(b.ci, d)})`;
const estIn = (b, d = 2) => `${num(b.est, d)}, 95% CI ${range(b.ci, d)}`; // within parentheses
const top = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]);
const voted = (R) => R.setups.filter((s) => s.votes);

const ANSWERS = {
  kind: ['Which type of smoother was recommended?', { spline: 'Penalized spline', loess: 'LOESS on the log scale', blend: 'Average of several smoothers' }],
  dashboard: ['Is the dashboard trend (span 0.2) good enough to date waves?', { no: 'No', yes: 'Yes' }],
  family: ['Is anything other than LOESS worth switching to?', { tie: 'No clear difference', other: 'Yes', loess: 'No, LOESS is better' }],
  outcome: ['Which characteristic is the most reliable?', { peak: 'Peak date', mid: 'Midpoint of the wave', onset: 'Onset', duration: 'Duration', height: 'Height' }],
  scope: ['One setup for all, or several?', { one: 'One for all', virus: 'One per virus', site: 'One per site' }],
  compare: ['Can lasting differences between sites be measured?', { conditions: 'Under conditions', no: 'No', yes: 'Yes' }],
};
const share = (R, n) => `${n} (${pct(n / R.counts.finished)})`;
// One row per question: majority, minorities, and what the check on all data showed.
export function voteRows(R) {
  const T = R.tests, best = setup(R, STIFF), S = T.mid.seasonal[REF], V = T.mid[SC2][REF];
  const check = {
    kind: `Best spline: error ratio to the published LOESS ${est(best.vsRef)}. Real, but below the required 10%.`,
    dashboard: `Confirmed. All ${voted(R).length} recommended setups had lower error than the dashboard trend.`,
    family: `Majority supported: ${pct(1 - best.vsRef.est)} lower error at best.`,
    outcome: `Depended on the virus. Error of the midpoint relative to the peak date (ratio of SDs): influenza and RSV ${est(S.ratio)}, SARS-CoV-2 ${est(V.ratio)}. On independent epidemics (verification of ${REVIEW.date}), the advantage for influenza and RSV was not confirmed (${num(REVIEW.midpoint[0], 2)}).`,
    scope: `Majority supported. Error with one setup per virus relative to one for all: ${est(R.scope.ratio)}.`,
    compare: `Between the two. Repeatability of site timing: influenza and RSV ${est(T.lag.seasonal[REF])}, SARS-CoV-2 ${est(T.lag[SC2][REF])}.`,
  };
  return Object.entries(ANSWERS).map(([k, [q, names]]) => {
    const [first, ...rest] = top(R.tally[k].all);
    return { q, major: `${names[first[0]]}: ${share(R, first[1])}`, minor: rest.map(([a, n]) => `${names[a]}: ${share(R, n)}`).join('; ') || 'None', check: check[k] };
  });
}
// Minority and losing arguments, with a test of each on all data.
export function argumentRows(R, D) { // D: true-waves.json
  const T = R.tests, w = R.words, M = T.merge, long = setup(R, 'logwin:280:0.02:2'), half = T.half.all, stiff = setup(R, 'whit:6.5:0.02:2'), blends = voted(R).filter((s) => s.kind === 'blend'), B = T.mid.seasonal[REF];
  const seasonalLag = Object.values(T.lag.seasonal).map((l) => l.est);
  return [
    { a: 'Strong smoothing erases real waves.', by: `About ${w.merge}`, r: `A wave between 15 December 2021 and 28 February 2022, when the Omicron variant spread, was found in ${pct(M[REF].winter)} of ${M.winter} SARS-CoV-2 series with the published 196-day LOESS and at ${pct(M[STIFF].winter)} with the best-scoring spline, against ${pct(M[DASH].winter)} with the dashboard trend and ${pct(M[REML].winter)} with the lightly constrained REML spline (difference from the published LOESS ${num(100 * M.vsRef[REML].est, 0)} percentage points, 95% CI ${range(M.vsRef[REML].ci.map((v) => 100 * v), 0)}).`, v: 'Supported' },
    { a: 'Splines date onset too early when sampling is weekly.', by: `About ${w.weekly}`, r: `Onset moved by ${signedNum(T.weekly[STIFF].onset.est)} d (best-scoring spline) and ${signedNum(T.weekly[REML].onset.est)} d (REML spline) when dense series were thinned to weekly samples, against ${signedNum(T.weekly[REF].onset.est)} d for the published LOESS.`, v: 'Supported' },
    { a: 'The minimum penalty, not REML itself, gives the REML spline its accuracy.', by: `About ${w.floor}`, r: `With a minimum of log10 λ = 4.5, the penalty was set by the minimum in ${pct(T.floor['4.5'])} of series, and the error (${num(setup(R, 'reml:4.5:0.02:2').error)} d) equalled that of a fixed penalty (${num(setup(R, STIFF).error)} d).`, v: 'Supported' },
    { a: 'The score rewards silence: a method that finds almost nothing scores 21 d.', by: `About ${w.silence}`, r: `An extremely smooth spline that found ${pct(stiff.sens)} of waves scored ${num(stiff.error)} d. For SARS-CoV-2 the best setups scored about ${num(setup(R, STIFF).virus[SC2], 0)} d, close to 21 d. Doubling the penalty for missed and false waves did not change the comparison of the published LOESS with the dashboard trend (ratio ${num(T.cutRatio[84].ref.est, 2)}, against ${num(T.cutRatio[42].ref.est, 2)}).`, v: 'Partly supported' },
    { a: 'The midpoint of a wave is a better date than its peak.', by: `${R.tally.outcome.all.mid}`, r: `For influenza and RSV, the SD of the error in simulated series was ${num(B.mid.sd)} d for the midpoint and ${num(B.peak.sd)} d for the peak. Between two halves of the observed samples, the advantage was not demonstrated (ratio ${estIn(T.midHalf.seasonal[REF].ratio)}). On independent epidemics (verification of ${REVIEW.date}), the midpoint was no more accurate than the peak (ratio ${num(REVIEW.midpoint[0], 2)}, 95% CI ${range(REVIEW.midpoint.slice(1))}). For SARS-CoV-2 the midpoint was worse throughout.`, v: 'Not confirmed' },
    { a: 'Splines should replace LOESS.', by: `${R.tally.family.all.other}`, r: `The best spline had ${pct(1 - setup(R, STIFF).vsRef.est)} lower error than the published LOESS; at least 10% was required.`, v: 'Not supported' },
    { a: 'LOESS is better than splines.', by: `${R.tally.family.all.loess}`, r: `No LOESS setup had lower error than the best spline. The LOESS window of 280 d, the choice of ${long.votes + (setup(R, 'logwin:280:0.01:2')?.votes || 0)} agents on two parts, had an error ratio to the published LOESS of ${est(long.vsRef)} on all data.`, v: 'Not supported' },
    { a: 'Each virus needs its own setup.', by: `${R.tally.scope.all.virus}`, r: `The best setup of each virus gave no lower error overall (ratio ${estIn(R.scope.ratio)}). The largest gain was for influenza B (ratio ${estIn(R.scope.byVirus['Influenza B'])}).`, v: 'Not supported' },
    { a: 'Smaller waves (1.5-fold) should be counted.', by: `${R.tally.fold.all['1.5']}`, r: `Depended on what counts as a true wave (updated ${D.ranAt}). With true waves of at least 2-fold, as planned, sensitivity of the published LOESS rose from ${pct(setup(R, REF).sens)} to ${pct(setup(R, 'logwin:196:0.003:1.5').sens)}, but true waves of 1.5- to 2-fold counted as false when found, and error was higher (ratio of the 1.5-fold to the 2-fold rule ${estIn(T.fold['logwin:196:0.003:1.5'])}). With true waves of at least 1.5-fold, error was slightly lower (ratio ${estIn(D.low.all.loessLow)}).`, v: 'Not settled' },
    { a: 'An average of several smoothers is better than one.', by: `${R.tally.kind.all.blend}`, r: `The ${blends.length} averages had error ratios to the published LOESS of ${num(Math.min(...blends.map((s) => s.vsRef.est)), 2)} to ${num(Math.max(...blends.map((s) => s.vsRef.est)), 2)}; none was better than the best single spline.`, v: 'Not supported' },
    { a: 'The dashboard trend is more repeatable on observed samples.', by: `About ${w.halfDash}`, r: `Over all series, the published LOESS and the REML spline disagreed less between two halves of the samples (ratio to the dashboard trend ${estIn(half[REF].vsDash)}; and ${estIn(half[REML].vsDash)}). For SARS-CoV-2, the published LOESS and the dashboard trend were equal (ratio ${estIn(T.half[SC2][REF].vsDash)}).`, v: 'Not supported overall' },
    { a: 'Whether a site is early or late depends on the smoother.', by: `About ${w.flip}`, r: `Within parts, the repeatability of site timing often changed sign between smoothers, but it rested on few pairs of waves. Over all influenza and RSV series, the ${seasonalLag.length} smoothers tested gave similar values (${range([Math.min(...seasonalLag), Math.max(...seasonalLag)])}).`, v: 'Not supported' },
  ].map((o) => ({ ...o, by: `${o.by} agents` }));
}
const pText = (p) => (p < 0.001 ? '<0.001' : num(p, p < 0.1 ? 3 : 2));
const QNAME = { kind: 'Type of smoother', method: 'Exact method', family: 'Switch from LOESS', outcome: 'Most reliable characteristic', scope: 'One setup or several', compare: 'Differences between sites' };
export const agreeRows = (R) => Object.entries(QNAME).map(([k, q]) => { const a = R.agreement[k]; return { q, part: pct(a.part), virus: pct(a.virus), group: pct(a.group), all: pct(a.all), pPart: pText(a.p.inVirus), pGroup: pText(a.p.group) }; });

const grid = (cols, rows, wide = []) => `<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${cols.map(([k, l]) => `<th${wide.includes(k) ? ' style="min-width:16rem"' : ''}>${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${cols.map(([k]) => `<td style="vertical-align:top">${esc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const SETUP_COLS = [['name', 'Setup'], ['votes', 'Agents'], ['error', 'Wave timing error (d)'], ['ref', 'Ratio to published LOESS (95% CI)'], ['dash', 'Ratio to dashboard trend (95% CI)'], ['sens', 'Sensitivity'], ['ppv', 'PPV'], ['peak', 'Peak date error, SD (d)'], ['mid', 'Midpoint error, SD (d)'], ['onset', 'Onset error, mean (d)'], ['duration', 'Duration error, mean (d)']];
const setupRow = (s) => ({ name: s.name === REF ? 'Published: LOESS, log scale, 196 d, 2-fold' : s.name === DASH ? 'Dashboard: LOESS, span 0.2, 2-fold' : setupText(s.name), votes: s.votes, error: num(s.error), ref: s.name === REF ? 'reference' : `${num(s.vsRef.est, 2)} (${range(s.vsRef.ci)})`, dash: s.name === DASH ? 'reference' : `${num(s.vsDash.est, 2)} (${range(s.vsDash.ci)})`, sens: pct(s.sens), ppv: pct(s.ppv), peak: num(s.peak.sd), mid: num(s.mid.sd), onset: signedNum(s.onset.bias), duration: signedNum(s.duration.bias), cls: s.name === REF || s.name === DASH ? 'analysis-base' : '' });
// The most frequent setup of each method, and the two references.
export function shortSetups(R) {
  const seen = new Set(), keep = [...voted(R)].sort((a, b) => b.votes - a.votes).filter((s) => { const m = s.name.split(':')[0]; return m === 'custom' || (!seen.has(m) && seen.add(m)); });
  return R.setups.filter((s) => keep.includes(s) || s.name === REF || s.name === DASH);
}

// Follow-up: short, closely spaced waves (short-waves.json).
const SHORT_NAME = { [REF]: 'Published: LOESS, log scale, 196 d', [REML]: 'REML spline, minimum log10 λ 3', [DASH]: 'Dashboard: LOESS, span 0.2', [WHIT]: 'Penalized spline, fixed penalty, log10 λ 4', [STIFF]: 'Penalized spline, fixed penalty, log10 λ 4.5' };
const shortName = (n) => SHORT_NAME[n] || `LOESS, log scale, ${n.split(':')[1]} d`;
const SHORT_COLS = [['name', 'Setup'], ['error', 'Error, close waves (d)'], ['ratio', 'Ratio to published LOESS, close waves (95% CI)'], ['ordinary', 'Ratio to published LOESS, ordinary waves (95% CI)'], ['sens', 'Sensitivity, close waves'], ['ppv', 'PPV, close waves'], ['observed', 'Winter wave found, observed series'], ['present', 'Replica with the wave'], ['absent', 'Replica without the wave'], ['noise', 'False waves per year in pure noise']];
export const shortRows = (W) => W.setups.map((s) => ({ name: shortName(s.name), error: num(s.error), ratio: s.name === REF ? 'reference' : `${num(s.vsRef.est, 2)} (${range(s.vsRef.ci)})`, ordinary: s.name === REF ? 'reference' : `${num(s.ordinary.vsRef.est, 2)} (${range(s.ordinary.vsRef.ci)})`, sens: pct((s.sets.W2.sens + s.sets.W3.sens) / 2), ppv: pct((s.sets.W2.ppv + s.sets.W3.ppv) / 2), observed: pct(s.winter.observed), present: pct(s.winter.present), absent: s.winter.absent < 0.01 ? '<1%' : pct(s.winter.absent), noise: num(s.noise, 2), cls: s.name === REF ? 'analysis-base' : s.name === REML ? 'analysis-pass' : '' }));

// ─── Chart ───────────────────────────────────────────────────────────────────
function setupSpec(R) {
  const rows = voted(R).map((s) => ({ error: s.error, sens: 100 * s.sens, votes: s.votes, kind: KINDS[s.kind], name: setupText(s.name), ratio: s.vsRef.est }));
  const refs = [[REF, 'Published LOESS'], [DASH, 'Dashboard trend']].map(([n, label]) => ({ error: setup(R, n).error, sens: 100 * setup(R, n).sens, label }));
  const x = { field: 'error', type: 'quantitative', title: 'Wave timing error (d), lower is better', scale: { domain: [14, 19.5] } }, y = { field: 'sens', type: 'quantitative', title: 'True waves found (%)', scale: { domain: [60, 90] } };
  return {
    width: 'container', height: 360, autosize: { type: 'fit', contains: 'padding' }, description: 'Wave timing error and share of waves found for every recommended setup',
    layer: [
      { data: { values: rows }, mark: { type: 'point', filled: true, opacity: 0.7, stroke: '#ffffff', strokeWidth: 1 }, encoding: { x, y, size: { field: 'votes', type: 'quantitative', title: 'Agents', scale: { range: [50, 500] }, legend: null }, color: { field: 'kind', type: 'nominal', title: null, scale: { domain: Object.values(KINDS), range: PALETTE.slice(0, 3) }, legend: { orient: 'bottom', labelLimit: 0, columns: 2 } }, tooltip: [{ field: 'name', title: 'Setup' }, { field: 'votes', title: 'Agents' }, { field: 'error', title: 'Error (d)', format: '.1f' }, { field: 'ratio', title: 'Ratio to published LOESS', format: '.2f' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } },
      { data: { values: refs }, mark: { type: 'point', shape: 'diamond', size: 160, filled: true, color: INK, opacity: 1 }, encoding: { x, y, tooltip: [{ field: 'label', title: 'Reference' }, { field: 'error', title: 'Error (d)', format: '.1f' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } },
      { data: { values: refs }, mark: { type: 'text', dy: 18, color: INK, fontSize: 12 }, encoding: { x, y, text: { field: 'label' } } },
    ],
  };
}

const DIST_SHOWN = [REF, REML, 'logwin:112:0.02:2', DASH];
function distanceSpec(W) {
  const names = DIST_SHOWN.map(shortName), rows = W.setups.filter((s) => DIST_SHOWN.includes(s.name)).flatMap((s) => Object.entries(s.distance).map(([d, v]) => ({ d: Number(d), sens: 100 * v.sens, name: shortName(s.name) })));
  return { width: 'container', height: 300, autosize: { type: 'fit', contains: 'padding' }, description: 'Share of true waves found by distance between waves, four setups', data: { values: rows }, mark: { type: 'line', point: { size: 50 }, strokeWidth: 2 }, encoding: { x: { field: 'd', type: 'quantitative', title: 'Mean distance between waves (d)', scale: { domain: [60, 190] } }, y: { field: 'sens', type: 'quantitative', title: 'True waves found (%)', scale: { domain: [0, 100] } }, color: { field: 'name', type: 'nominal', title: null, scale: { domain: names, range: PALETTE.slice(0, 4) }, legend: { orient: 'bottom', labelLimit: 0, columns: 1 } }, tooltip: [{ field: 'name', title: 'Setup' }, { field: 'd', title: 'Distance (d)' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } };
}
function pooledSpec(W) {
  const rows = W.pooled.filter(([d]) => d >= Date.parse('2021-08-01') / 864e5 && d <= Date.parse('2022-08-31') / 864e5).map(([d, v]) => ({ t: d * 864e5, v: Math.exp(v) }));
  return { width: 'container', height: 300, autosize: { type: 'fit', contains: 'padding' }, description: 'Pooled SARS-CoV-2 viral load, August 2021 to August 2022', data: { values: rows }, mark: { type: 'line', color: PALETTE[0], strokeWidth: 2, point: { size: 20 } }, encoding: { x: { field: 't', type: 'temporal', title: null, scale: { type: 'utc' }, axis: { format: '%b %Y', labelOverlap: true } }, y: { field: 'v', type: 'quantitative', title: 'Viral load, multiple of site median', scale: { type: 'log' } }, tooltip: [{ field: 't', type: 'temporal', title: 'Week of', format: '%Y-%m-%d', scale: { type: 'utc' } }, { field: 'v', title: 'Multiple of site median', format: '.1f' }] } };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;

export function markup(R, W, D, entry) {
  const wRef = W.setups.find((s) => s.name === REF), wReml = W.setups.find((s) => s.name === REML), wWhit = W.setups.find((s) => s.name === WHIT), w112 = W.setups.find((s) => s.name === 'logwin:112:0.02:2'), w84 = W.setups.find((s) => s.name === 'logwin:84:0.02:2'), few = (v) => (v < 0.01 ? 'under 1%' : pct(v));
  const N = R.counts, T = R.tests, t = R.tally, date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/wave-panel`;
  const V = voted(R), ref = setup(R, REF), dash = setup(R, DASH), best = V[0], worst = V.at(-1), M = T.merge, S = T.mid.seasonal[REF], rec = T.record;
  const own = R.agents.map((a) => a.ownRef), rest = R.agents.map((a) => a.restRef), span = (a) => `${num(Math.min(...a), 2)} to ${num(Math.max(...a), 2)}`;
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Snapshot ${date}; ${N.series} series from ${N.sites} sites, divided among ${N.finished} automated analysts.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('wp-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> A previous analysis on this page recommended LOESS with a 196-day window on the log scale for dating epidemic waves in wastewater. One analyst made all choices on all data, so the result could have depended on those choices or on a few series.',
    '<strong>Objective.</strong> To determine whether independent analysts with different backgrounds, each given only part of the data, reach the same conclusions, and whether the arguments of those who disagreed hold on all data.',
    `<strong>Methods.</strong> The series were divided into ${N.parts} parts without overlap. Each part was analysed by four of ${N.finished} artificial intelligence (AI) agents, which had different professional backgrounds and temperaments and were not told the published conclusions. All answers were counted. Every recommended setup was then scored on ${N.tested.toLocaleString('en-CA')} new simulated series with known waves, and minority arguments were tested on all data.`,
    `<strong>Results.</strong> All ${N.finished} agents judged the dashboard trend unsuitable for dating waves, and all ${V.length} setups they recommended had lower error than it. A penalized spline was recommended by ${pct(t.kind.all.spline / N.finished)} of agents, but ${pct(t.family.all.tie / N.finished)} considered splines and LOESS equivalent. No setup improved on the published LOESS by the required 10% (best: ${pct(1 - best.vsRef.est)}). Three minority arguments were supported. The most important was that strong smoothing erases real waves: the published LOESS found a SARS-CoV-2 wave in winter 2021–22, when the Omicron variant spread, in ${pct(M[REF].winter)} of series, and a lightly constrained REML spline in ${pct(M[REML].winter)}. A follow-up with simulated waves of the same shape and spacing confirmed that the LOESS missed real waves: the spline had ${pct(1 - wReml.vsRef.est)} lower error on them (ratio ${estIn(wReml.vsRef)}) and no higher error on ordinary SARS-CoV-2 waves.`,
    '<strong>Conclusions.</strong> The main published conclusions were reproduced: a trend based on a share of the samples should not be used to date waves, and no alternative to LOESS was clearly better on the primary outcome. The exception is SARS-CoV-2, for which the published window misses short, closely spaced waves and a REML spline is proposed instead. The published analyses and the dashboard were not changed.')}
    <div class="hero-cards analysis-tiles">
      ${tile('Dashboard trend unsuitable', `${t.dashboard.all.no} of ${N.finished}`, 'agents. This was the only unanimous answer.')}
      ${tile('Splines and LOESS equivalent', `${t.family.all.tie} of ${N.finished}`, `agents; ${t.family.all.other} preferred another method and ${t.family.all.loess} preferred LOESS.`)}
      ${tile('Best setup against published', pct(1 - best.vsRef.est), 'lower wave timing error than the published LOESS; at least 10% was required.')}
      ${tile('Winter 2021–22 wave found', `${pct(M[REF].winter)} / ${pct(M[REML].winter)}`, `of ${M.winter} SARS-CoV-2 series, by the published LOESS / the REML spline: a minority argument that was supported.`)}
    </div>`)}
  ${section('wp-methods', 'Methods', '', text(
    '<strong>Rationale.</strong> When several teams analyse the same data, their conclusions can differ because each makes different reasonable choices [4]. A conclusion that survives many analysts and many subsets of the data is more robust than one that does not.',
    `<strong>Data.</strong> The snapshot of ${date} with corrected inputs was used, as in the published analysis: ${N.series} series from ${N.sites} named sites, with ≥60 sampling dates over ≥365 d. They were divided into ${N.parts} parts of ${N.perPart[0]}–${N.perPart[1]} series: 7 each for influenza A, influenza B and RSV, and 29 for SARS-CoV-2. A part held one virus and neighbouring sites.`,
    '<strong>Known waves.</strong> True wave dates are unknown in real series. Each part therefore also contained simulated series at the same sampling dates: artificial waves with noise, curves of clinical test positivity, and, for SARS-CoV-2, artificial waves with noise measured at the site.',
    '<strong>True waves.</strong> A true wave was a peak of the simulated curve, before noise was added, that rose and fell at least 2-fold and reached ≥10% of the highest level. The same rule applied in the follow-up on close waves. Smaller waves were not true waves, so that a method that reported one was charged with a false wave.',
    `<strong>Agents.</strong> All ${N.finished} agents were run with one language model (Claude Sonnet 5.6). Each was assigned a different background, from four groups of 50 (statistical methods, public health practice, professional sceptics, unrelated fields), and a unique combination of temperament and working habit. Each part was given to one agent of every group, so that the influence of the data could be separated from that of the background. The agents used one analysis program that read only their part. Their records showed no access to other files.`,
    `<strong>Completion.</strong> All ${N.finished} agents finished, and none was stopped by a safety filter. They were started in groups, with up to ${N.most} running at once. The errors that agents quoted for their own setup and for the dashboard trend were recalculated and agreed in all ${R.said.error} cases.`,
    '<strong>Setups.</strong> A setup consists of a smoother, its setting, a constant c added before the logarithm, and the smallest rise and fall that counts as a wave (prominence). The main smoothers were LOESS [1], with a window given as a number of days or as a share of the samples, and penalized splines [2], in which a penalty (λ) controls smoothness.',
    `<strong>Evaluation.</strong> Every recommended setup was scored on ${N.tested.toLocaleString('en-CA')} simulated series that no agent had seen. The outcome was wave timing error (GOSPA metric [3]): the error in peak date of each detected wave plus 21 d for each missed or false wave, per true wave. A setup was considered better if its error was ≥10% lower and the 95% CI of the ratio excluded 1, as in the published analysis. Intervals were obtained by bootstrap over sites (2,000 resamples; 500–1,000 for the tests of single arguments).`,
    '<strong>Minority arguments.</strong> The plan required that testable arguments of minority answers be tested on all data. The tests themselves were chosen after the answers had been read (post hoc).',
    `<strong>Other definitions of a true wave (post hoc, ${D.ranAt}).</strong> The 2-fold rule for true waves favours methods that report 2-fold waves. The same simulated series were therefore scored again with true waves of at least 1.5-fold.`,
    `<a href="${src}/PLAN.md">Plan and deviations</a> · <a href="${src}/README.md">Reproduction (README)</a>`))}
  ${section('wp-votes', 'Majority and minority answers', 'Number and percentage of agents. The last column shows the result on all data, which no agent had.', `
    ${grid([['q', 'Question'], ['major', 'Majority'], ['minor', 'Minority'], ['check', 'Result on all data']], voteRows(R), ['check'])}
    ${text(
    `<strong>Reason for the unanimous answer.</strong> The most frequent argument against the dashboard trend was that its span is a share of the samples, so that the number of days it covers depends on the length of the record. When only the last 365 days of simulated records were used, wave duration changed by ${signedNum(rec[DASH].duration.est)} d with the dashboard trend (95% CI ${range(rec[DASH].duration.ci, 1)}) and by ${signedNum(rec[REF].duration.est)} d with the published 196-day window (${range(rec[REF].duration.ci, 1)}). Error rose from ${num(rec[DASH].full)} to ${num(rec[DASH].last)} d with the former and not with the latter (${num(rec[REF].full)} and ${num(rec[REF].last)} d). The dashboard trend also dated onset ${num(-dash.onset.bias, 0)} d too early and made waves ${num(dash.duration.bias, 0)} d too long on average.`,
    `<strong>Most reliable characteristic.</strong> All ${t.outcome.virus.RSV.mid + t.outcome.virus['Influenza A'].mid + t.outcome.virus['Influenza B'].mid} agents with influenza or RSV data chose the midpoint, the date halfway between the half-height points before and after the peak. ${t.outcome.virus[SC2].peak} of ${t.outcome.virus[SC2].peak + t.outcome.virus[SC2].mid} agents with SARS-CoV-2 data chose the peak date. The published analysis recommends the peak date for all viruses.`)}`)}
  ${section('wp-setups', 'Accuracy of the recommended setups', 'New simulated series, all sites. Each dot is one setup; larger dots were recommended by more agents. Diamonds: references.', `
    <div id="wp-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Against the dashboard trend.</strong> The ratio of errors ranged from ${num(best.vsDash.est, 2)} to ${num(worst.vsDash.est, 2)}, and the 95% CI excluded 1 for all ${V.filter((s) => s.vsDash.ci[1] < 1).length} setups. The published LOESS reduced error from ${num(dash.error)} to ${num(ref.error)} d (ratio ${estIn(ref.vsDash)}). The published ratio was 0.87, because the dashboard trend was scored there with 3-fold waves; with that definition the ratio was ${est(T.dash3)} here.`,
    `<strong>Against the published LOESS.</strong> The best setup was a penalized spline with a fixed penalty (error ${num(best.error)} d; ratio ${estIn(best.vsRef)}). None of the ${V.length} setups reached the required 10%.`,
    `<strong>Small parts mislead.</strong> On the agents' own parts, the ratio of their setup to the published LOESS ranged from ${span(own)}. On all other parts, the same setups gave ${span(rest)}. Large advantages or disadvantages seen in a few series were therefore mostly due to chance or to local conditions.`)}
    ${grid(SETUP_COLS, shortSetups(R).map(setupRow), ['name'])}
    <div id="wp-setups-csv"></div>`)}
  ${section('wp-minority', 'Minority and losing arguments', 'Arguments against the majority or against the published method, each tested on all data.', `
    ${grid([['a', 'Argument'], ['by', 'Raised by'], ['r', 'Result on all data'], ['v', 'Verdict']], argumentRows(R, D), ['r'])}
    ${text(
    `<strong>Missed waves.</strong> The first argument qualifies the published recommendation. In simulated SARS-CoV-2 series, the published LOESS and the REML spline had similar sensitivity (${pct(T.silence[REF].cov)} and ${pct(T.silence[REML].cov)}) and error (${num(T.silence[REF].covError)} and ${num(T.silence[REML].covError)} d). In observed series they differed: the REML spline found ${num(M[REML].perYear, 1)} waves per year and the published LOESS ${num(M[REF].perYear, 1)}. Some of the additional waves may be false. In simulated series with noise measured at the site, the REML spline found more of the true waves (${pct(T.siteNoise[REML].sens)}, against ${pct(T.siteNoise[REF].sens)}), but ${pct(1 - T.siteNoise[REML].ppv)} of its waves were false, against ${pct(1 - T.siteNoise[REF].ppv)}. The simulated waves were 90–210 d apart, whereas the winter wave was followed by the next after 84 d. The follow-up below tests waves of that kind.`,
    `<strong>Which waves were counted.</strong> The winter wave was chosen because it is known from clinical surveillance to have been widespread. A wave found in that period at a given site may still be a chance finding: at the average rates above, a period of ${M.days} d would contain a wave in about ${pct((M[REF].perYear * M.days) / 365.25)} (published LOESS) or ${pct((M[REML].perYear * M.days) / 365.25)} (REML spline) of series.`,
    `<strong>Smallest wave to count (updated ${D.ranAt}).</strong> An earlier version of this page stated that counting 1.5-fold waves was not supported. That verdict followed partly from the 2-fold definition of a true wave. If waves of 1.2- to 2-fold were neither rewarded nor penalized, the 1.5-fold rule had an error ratio to the 2-fold rule of ${est(D.twoNeutral.all.loessLow)} with the published LOESS and ${est(D.twoNeutral.all.remlLow)} with the REML spline; with true waves of at least 1.5-fold, the ratios were ${est(D.low.all.loessLow)} and ${est(D.low.all.remlLow)}. All differences were far below 10%. Whether shallow waves should be counted is therefore a question of definition, which these simulations cannot settle. The comparison of methods did not depend on it: for SARS-CoV-2, the ratio of the REML spline to the published LOESS was ${num(D.two.covid.remlVsLoess.est, 2)} under both definitions.`)}`)}
  ${section('wp-short', 'Follow-up: short, closely spaced waves', 'Left: median viral load of the SARS-CoV-2 series by week, without smoothing. Right: share of simulated waves found, by distance between waves.', `
    <div class="analysis-pair"><div id="wp-pooled" class="analysis-chart"></div><div id="wp-distance" class="analysis-chart"></div></div>
    ${text(
    '<strong>Rationale.</strong> A wave that one method finds and another does not can be a real wave that was missed or a false wave that was added. In observed series the two cannot be separated. They can be separated in simulated series, in which the true waves are known.',
    `<strong>Methods.</strong> The plan was fixed before the simulations. The winter wave was first measured in the pooled curve of all series: viral load doubled in about 9 d, halved in about 15 d, and peaked again 84 d later. Two types of series were then simulated at the sampling dates of all ${W.series} SARS-CoV-2 series, with ${W.reps} replicates. Close waves were artificial waves of this shape, 70–100 d apart, with artificial noise or with noise measured at the site. Replicas followed the pooled curve itself, once with the winter wave and once with that wave removed, so that any wave found in that winter was false.`,
    `<strong>Missed, not false.</strong> In replicas with the winter wave, the published LOESS found it in ${pct(wRef.winter.present)} and the REML spline in ${pct(wReml.winter.present)} (difference ${num(100 * W.winterDiff.W1.est, 0)} percentage points, 95% CI ${range(W.winterDiff.W1.ci.map((v) => 100 * v), 0)}). In replicas without it, a wave was found in that winter in ${few(wRef.winter.absent)} (LOESS) and ${few(wReml.winter.absent)} (spline). The additional winter waves of the spline in observed series are therefore most probably real.`,
    `<strong>Accuracy.</strong> On close waves, the spline reduced wave timing error from ${num(wRef.error)} to ${num(wReml.error)} d (ratio ${estIn(wReml.vsRef)}), which met the criterion of 10%. The gain was smaller with artificial noise (${num(wRef.sets.W2.error)} to ${num(wReml.sets.W2.error)} d) than with noise measured at the site (${num(wRef.sets.W3.error)} to ${num(wReml.sets.W3.error)} d). On ordinary SARS-CoV-2 waves, the ratio was ${estIn(wReml.ordinary.vsRef)}. A spline with a fixed penalty (log10 λ = 4) was equally accurate on both, but found ${num(wWhit.noise, 2)} false waves per year in pure noise, against ${num(wReml.noise, 2)} for the REML spline.`,
    `<strong>Shorter LOESS windows.</strong> LOESS windows of 112 d and 84 d also found more of the close waves (error ratio ${num(w112.vsRef.est, 2)} and ${num(w84.vsRef.est, 2)}), but had ${pct(w112.ordinary.vsRef.est - 1)} and ${pct(w84.ordinary.vsRef.est - 1)} higher error on ordinary waves, because they followed noise. The spline adapts its smoothness to each series, which a fixed window cannot do.`,
    `<strong>Remaining limit.</strong> No setup recovered close waves well without adding false ones. The spline found ${pct(wReml.distance[90].sens)} of waves 90 d apart and ${pct(wReml.distance[70].sens)} of waves 70 d apart, against ${pct(wReml.distance[180].sens)} at 180 d. At 70 d it was worse than the published LOESS (${pct(wRef.distance[70].sens)}).`)}
    ${grid(SHORT_COLS, shortRows(W), ['name'])}`)}
  ${section('wp-agree', 'Influence of the data and of the background', 'Percentage of pairs of agents that gave the same answer.', `
    ${grid([['q', 'Question'], ['part', 'Same part of the data'], ['virus', 'Same virus, other part'], ['group', 'Same background group'], ['all', 'All pairs'], ['pPart', 'P, part (within virus)'], ['pGroup', 'P, background']], agreeRows(R))}
    ${text(
    `<strong>Result.</strong> Agents with the same data agreed more often than others on most questions; agents with a similar background did not. P values were obtained by reassigning the answers at random 5,000 times.`,
    '<strong>Interpretation.</strong> Differences of opinion came mainly from the data, not from the assigned personality or profession. All agents used the same language model and the same program, however, so their backgrounds probably differed less in effect than those of 200 people would.')}`)}
  ${section('wp-compare', 'Comparison with the published analysis', '', grid([['c', 'Published conclusion'], ['p', 'This analysis'], ['s', 'Status']], [
    { c: 'The default spans are not suitable for extracting wave characteristics.', p: `Unanimous among agents; error ${pct(1 - ref.vsDash.est)} lower with the published method.`, s: 'Reproduced' },
    { c: 'No alternative to LOESS is ≥10% better.', p: `Best of ${V.length} setups: ${pct(1 - best.vsRef.est)} lower error.`, s: 'Reproduced' },
    { c: 'One 196-day window for all viruses.', p: `One setup for all was sufficient by timing error, but the published window found a SARS-CoV-2 wave in winter 2021–22 in ${pct(M[REF].winter)} of series, against ${pct(M[REML].winter)} with the REML spline. The follow-up showed that these waves were missed, not absent.`, s: 'Not supported for SARS-CoV-2' },
    { c: 'Peak date should be the primary timing outcome.', p: `Supported for SARS-CoV-2. For influenza and RSV, the midpoint had a smaller error in simulated series (SD ${num(S.mid.sd)} against ${num(S.peak.sd)} d); this was not demonstrated in observed series and not confirmed on independent epidemics (ratio ${num(REVIEW.midpoint[0], 2)}, 95% CI ${range(REVIEW.midpoint.slice(1))}).`, s: 'Supported' },
    { c: 'Lasting differences between sites are small (repeatability 0.26).', p: `${num(T.lag.seasonal[REF].est, 2)} for influenza and RSV and ${num(T.lag[SC2][REF].est, 2)} for SARS-CoV-2, measured against neighbouring sites rather than the province.`, s: 'Broadly reproduced' },
  ], ['p']))}
  ${section('wp-limits', 'Limitations', '', list('ul', [
    '<strong>Votes are not independent evidence.</strong> All agents used the same language model, the same program and the same type of simulated series. A majority shows that a conclusion is robust to the part of the data and to the viewpoint, not that it is true.',
    '<strong>Shared assumptions.</strong> The error score and the simulated waves were taken from the published analysis. Any weakness in them affects both, as the missed winter waves show.',
    `<strong>Agents exceeded the limit on analyses.</strong> Each agent was allowed 20 runs of the program; ${N.over} of ${N.finished} made more (median ${num(N.runs, 0)}), and many reported this. More runs increase the chance of selecting a setup that fits one part by accident. The evaluation on new series is not affected.`,
    `<strong>Small parts.</strong> Each agent had ${N.perPart[0]}–${N.perPart[1]} observed series. Agents were asked to state where chance could explain a result; their median confidence was ${num(N.confidence, 0)} on a scale of 0 to 100.`,
    '<strong>Setups scored on the same sites.</strong> The evaluation used new random numbers but the same sites and sampling dates as the agents.',
    '<strong>Follow-up.</strong> The simulated close waves were modelled on one winter in Canada. The pooled curve is flatter than the curve of a single site, because sites peak on different dates, so that the replicas probably understate how often the wave can be found. The comparisons with ordinary waves and with pure noise were added after the first results.',
    '<strong>Counts of arguments.</strong> The numbers of agents that raised an argument in free text are approximate, because they were identified by words.',
    `<strong>Multiple comparisons.</strong> ${V.length} setups and ${argumentRows(R, D).length} arguments were tested, and the intervals were not adjusted.`,
  ]))}
  ${section('wp-recommend', 'Recommendations', '', list('ol', [
    `<strong>Influenza and RSV (updated ${REVIEW.date}).</strong> The published method (LOESS on the log scale, 196-day window, 2-fold waves) remains suitable, with the peak date as the primary outcome. The smaller error of the midpoint was not confirmed in a later ${reviewLink('verification')}.`,
    '<strong>SARS-CoV-2.</strong> A REML spline with a low minimum penalty (log10 λ = 3, c = 0.02, 2-fold waves) is proposed instead of the 196-day window. The number of waves per year should be interpreted as a minimum when waves are less than about 110 d apart.',
    '<strong>Weekly series.</strong> Onset dates from splines should not be compared between sites with different sampling frequencies.',
    '<strong>Reporting.</strong> Sensitivity and PPV should be reported beside wave timing error, because a method can obtain a low error by missing waves.',
    '<strong>Comparison of sites.</strong> Sites should not be ranked by timing from a few waves. For SARS-CoV-2, no lasting difference between sites was detectable.',
    '<strong>Dashboard.</strong> No change was made. Its trend should not be used to date waves or to compare their duration.',
  ]))}
  ${section('wp-agents', `Answers of all ${N.finished} agents`, 'Background, part of the data, recommendation and arguments, as written by the agents. These texts were not edited and may contain errors.', '<div id="wp-agents-csv"></div>')}
  ${section('wp-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  ${section('wp-glossary', 'Glossary', '', '<div id="wp-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot of ${date}.</p>`;
}

const GROUP = { method: 'Statistical methods', practice: 'Public health practice', sceptic: 'Professional sceptic', outsider: 'Unrelated field' };
const AGENT_COLS = [['id', 'Agent'], ['group', 'Group'], ['role', 'Background'], ['part', 'Part'], ['virus', 'Virus'], ['setup', 'Recommended setup'], ['said', 'Error on own part (d)'], ['dashSaid', 'Dashboard error on own part (d)'], ['restRef', 'Ratio to published LOESS, all other parts'], ['family', 'Switch from LOESS'], ['outcome', 'Most reliable'], ['scope', 'Setups'], ['compare', 'Site differences'], ['confidence', 'Confidence'], ['why', 'Main argument'], ['against', 'Strongest counter-argument'], ['unusual', 'Unusual finding']].map(([key, label]) => ({ key, label }));
export const agentRows = (R) => R.agents.map((a) => ({ ...a, group: GROUP[a.group], setup: setupText(a.setup), said: num(a.said, 2), dashSaid: num(a.dashSaid, 2), restRef: num(a.restRef, 2), family: ANSWERS.family[1][a.family], outcome: ANSWERS.outcome[1][a.outcome], scope: ANSWERS.scope[1][a.scope], compare: ANSWERS.compare[1][a.compare] }));

export async function render(rootEl, R, entry) {
  const [W, D] = await Promise.all(['short-waves', 'true-waves'].map((f) => getJSON(`analysis/${entry.id}/${f}.json?v=${encodeURIComponent(entry.ranAt)}`)));
  rootEl.innerHTML = markup(R, W, D, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('wp-glossary-list'));
  dataTable($('wp-setups-csv'), SETUP_COLS.map(([key, label]) => ({ key, label })), R.setups.filter((s) => s.votes || s.name === REF || s.name === DASH).map(setupRow), { title: 'Show all setups', file: 'wave-panel-setups' });
  dataTable($('wp-agents-csv'), AGENT_COLS, agentRows(R), { title: 'Show all answers', file: 'wave-panel-agents' });
  await Promise.all([embed($('wp-chart'), setupSpec(R)), embed($('wp-pooled'), pooledSpec(W)), embed($('wp-distance'), distanceSpec(W))]);
}
