// Bayes panel analysis, page part (analysis.html?a=bayes-panel). Every number comes from
// public/analysis/bayes-panel/results.json, written by analysis/bayes-panel/evaluate.mjs, and true-waves.json, written by
// analysis/wave-panel/true-waves.mjs (method: README.md).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { getJSON } from './viral.js';
import { embed, dataTable } from './charts.js';
import { define, glossaryList, howTo } from './glossary.js';
import { num, pct, range, esc, section, text } from './analysis-wave-characteristics.js';

const INK = '#52514e', REML = 'reml:3:0.02:2', LOESS = 'logwin:196:0.003:2', DASH = 'span:0.2::2', WHIT = 'whit:4:0.02:2', STIFF = 'reml:4:0.02:2';
const NEAR = 'near:0.5:0.8:2', AVG = 'avg:0.5:30:2', BSPL = 'bspl:0.5:3.5:2', GROW = 'grow:0.5:30:2';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Dai X, Champredon D, et al. Statistical framework to support the epidemiological interpretation of SARS-CoV-2 concentration in municipal wastewater. Sci Rep. 2022;12:13490.',
  'Kitagawa G. Non-Gaussian state-space modeling of nonstationary time series. J Am Stat Assoc. 1987;82(400):1032–1041.',
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.',
  'Rahmathullah AS, García-Fernández ÁF, Svensson L. Generalized optimal sub-pattern assignment metric. 20th International Conference on Information Fusion; 2017. arXiv:1601.05585.',
  'Silberzahn R, Uhlmann EL, Martin DP, et al. Many analysts, one data set: making transparent how variations in analytic choices affect results. Adv Methods Pract Psychol Sci. 2018;1(3):337–356.',
];

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
const MODEL = { grow: 'Growth model', bspl: 'Bayesian spline', avg: 'Average of growth model and Bayesian spline', near: 'Neighbour model' };
const METHOD = { ...MODEL, logwin: 'LOESS, log scale', roblog: 'Robust LOESS, log scale', span: 'LOESS, span', whit: 'Penalized spline, fixed penalty', reml: 'Penalized spline, REML' };
export const kindOf = (name) => (MODEL[name.split(':')[0]] ? 'Bayesian' : /^custom/.test(name) ? 'Written by an agent' : 'Not Bayesian');
export function setupText(name) {
  const [m, v, c, fold] = name.split(':');
  if (m === 'custom') return `Own combination of agent ${v}, ${fold}-fold`;
  if (!MODEL[m]) return `${METHOD[m]}${m === 'span' ? ` ${v}` : /log/.test(m) ? `, ${v} d` : `, ${m === 'reml' ? 'minimum ' : ''}log10 λ ${v}`}${c ? `, c = ${c}` : ''}, ${fold}-fold`;
  const extra = m === 'near' ? (c === '0.8' ? '' : `, neighbour weight ${pct(Number(c))}`) : m === 'bspl' ? (c === '3.5' ? '' : `, prior centred on log10 λ ${c}`) : c === '30' ? '' : `, rate change every ${c} d`;
  return `${METHOD[m]}, p ≥ ${v}${extra}, ${fold}-fold`;
}
export const setup = (R, name) => R.setups.find((s) => s.name === name);
const est = (b, d = 2) => `${num(b.est, d)} (95% CI ${range(b.ci, d)})`;
const estIn = (b, d = 2) => `${num(b.est, d)}, 95% CI ${range(b.ci, d)}`; // within parentheses
const points = (b) => `${num(100 * b.est, 0)} percentage points, 95% CI ${range(b.ci.map((v) => 100 * v), 0)}`;
const few = (v) => (v < 0.01 ? '<1%' : pct(v));
const voted = (R) => R.setups.filter((s) => s.votes);
const said = (R, re) => R.agents.filter((a) => re.test(`${a.why} ${a.against} ${a.unusual}`)).length;

const ANSWERS = {
  kind: ['Which type of method was recommended?', { bayes: 'Bayesian', other: 'Not Bayesian', custom: 'Own combination' }],
  bayes: ['Is a Bayesian method worth switching to from the REML spline?', { yes: 'Yes', tie: 'No clear difference', no: 'No' }],
  value: ['Which part of the Bayesian approach is worth most?', { probability: 'Probability of each wave', interval: 'Interval for the peak date', neighbours: 'Information from neighbouring sites', growth: 'Knowledge of growth rates', none: 'None' }],
  neighbours: ['Should information from neighbouring sites be used?', { conditions: 'Under conditions', no: 'No', yes: 'Yes' }],
  close: ['Can waves less than 100 d apart be counted?', { some: 'Some of them', yes: 'Yes', no: 'No' }],
  counts: ['Can the number of waves be compared between sites?', { no: 'No', conditions: 'Under conditions', yes: 'Yes' }],
};
const share = (R, n) => `${n} (${pct(n / R.counts.finished)})`;
// One row per question: majority, minorities, and the result on all data.
export function voteRows(R) {
  const best = setup(R, R.top), near = R.checks[NEAR], T = R.trust.near, C = R.checks;
  const check = {
    kind: `Of the ${voted(R).length} recommended setups, the ${voted(R).findIndex((s) => kindOf(s.name) !== 'Bayesian')} with the lowest errors were Bayesian.`,
    bayes: `Between the two. The setup recommended most often had an error ratio to the REML spline of ${est(best.vsReml)}: a real gain, but below the required 10%.`,
    value: `Neighbours reduced error most. Probabilities were informative but not calibrated: waves with a stated probability of 10–20% were real in ${pct(T.bins[0].real)} of cases, and those with ≥90% in ${pct(T.bins.at(-1).real)}.`,
    neighbours: `Supported for waves shared between sites (error ratio of the neighbour model to the REML spline ${estIn(near.shared['0.1'].vsReml)}).`,
    close: `The best Bayesian models found ${pct(C[AVG].distance[90].sens)} of waves 90 d apart and ${pct(C[AVG].distance[110].sens)} of waves 110 d apart, against ${pct(C[REML].distance[90].sens)} and ${pct(C[REML].distance[110].sens)} with the REML spline.`,
    counts: `Not testable directly. At p ≥ 0.5, the neighbour model found ${pct(setup(R, NEAR).sens)} of true waves, so that differences in counts can arise by chance.`,
  };
  return Object.entries(ANSWERS).map(([k, [q, names]]) => {
    const [first, ...rest] = Object.entries(R.tally[k].all).sort((a, b) => b[1] - a[1]);
    return { q, major: `${names[first[0]]}: ${share(R, first[1])}`, minor: rest.map(([a, n]) => `${names[a]}: ${share(R, n)}`).join('; ') || 'None', check: check[k] };
  });
}
// Minority and losing arguments, with a test of each on all data. Counts of free text are approximate.
export function argumentRows(R, D) { // D: true-waves.json
  const C = R.checks, s = (n) => setup(R, n), T = R.trust, best = s(R.top), about = (re) => `About ${said(R, re)} agents`;
  return [
    { a: 'A Bayesian method should replace the REML spline now.', by: `${R.tally.bayes.all.yes} agents (the largest group, but nearly equal to those who saw no clear difference)`, r: `None of the five candidates met the criterion of ≥10% lower error. The best had ${pct(1 - best.vsReml.est)} lower error (ratio ${estIn(best.vsReml)}).`, v: 'Not supported' },
    { a: 'A spline that is not Bayesian does equally well if its setting is tuned.', by: about(/whit|reml:[34]\.?\d*|fixed.penalty|roblog|logwin/i), r: `A fixed penalty (log10 λ = 4) and a REML spline with a higher minimum (4) had ratios to the REML spline of ${est(s(WHIT).vsReml)} and ${est(s(STIFF).vsReml)}. They therefore equalled the Bayesian spline at p ≥ 0.5 (${num(s(BSPL).vsReml.est, 2)}), but not the most recommended neighbour model (${num(best.vsReml.est, 2)}), and did not improve on the REML spline. The fixed penalty also gave ${num(C[WHIT].noise, 2)} false waves per year in pure noise, against ${num(C[REML].noise, 2)}.`, v: 'Partly supported' },
    { a: 'Stated probabilities cannot be taken literally.', by: about(/understate|calibrat|mislead|too low|too timid|pessimis|overconfiden|underconfiden|understates?|stated/i), r: `Confirmed for all models. Low probabilities were too low and high ones too high. A correction fitted on half of the sites reduced the mean difference between stated and actual probability on the other half from ${num(100 * T.near.gap.raw)} to ${num(100 * T.near.gap.fixed)} percentage points (neighbour model).`, v: 'Supported, and correctable' },
    { a: 'The 90% intervals for the peak date are too narrow.', by: about(/90%|90 percent/i), r: `They contained the true date in ${pct(T.near.cover)} (neighbour model), ${pct(T.avg.cover)} (average), ${pct(T.bspl.cover)} (Bayesian spline) and ${pct(T.grow.cover)} (growth model) of at least ${Math.min(...Object.values(T).map((m) => m.n)).toLocaleString('en-CA')} detected waves per model. Only the growth model reached the required 85%. Intervals ${num(100 * (T.near.fits[0].wide - 1), 0)}% wider would be needed for the neighbour model.`, v: 'Supported' },
    { a: 'Neighbours should not be used, because pooling erases real differences in timing.', by: `${R.tally.neighbours.all.no} agents advised against neighbours; about ${said(R, /\blags?\b|lead or lag|lead-lag/i)} mentioned timing`, r: `Not found over all sites: the neighbour model retained ${pct(C[NEAR].lag.est)} of the true lead or lag of a site (95% CI ${range(C[NEAR].lag.ci.map((v) => 100 * v), 0)}%), against ${pct(C[AVG].lag.est)} without neighbours and ${pct(C[REML].lag.est)} with the REML spline. The losses and gains reported by single agents rested on ${R.counts.perPart[0]}–${R.counts.perPart[1]} series each.`, v: 'Not supported' },
    { a: 'Neighbours add nothing.', by: `Part of the same ${R.tally.neighbours.all.no} agents`, r: `At the same probability threshold (0.6), neighbours reduced the error on regional waves from ${num(s('avg:0.6:30:2').regional)} to ${num(s('near:0.6:0.8:2').regional)} d. The gain remained when 40% of waves were not shared (ratio to the REML spline ${estIn(C[NEAR].shared['0.4'].vsReml)}). On series without simulated neighbours, the two models are identical by design.`, v: 'Not supported' },
    { a: 'Bayesian methods find waves in pure noise.', by: about(/noise/i), r: `False waves per year in series of noise only: ${num(C[NEAR].noise, 2)} at p ≥ 0.5 and ${num(C['near:0.6:0.8:2'].noise, 2)} at p ≥ 0.6, against ${num(C[REML].noise, 2)} with the REML spline and ${num(C[LOESS].noise, 2)} with the 196-day LOESS.`, v: 'Supported, small effect' },
    { a: 'The score rewards silence: a method that reports nothing scores 21 d.', by: about(/silence|nothing scores|reporting nothing|flatters|hides detection/i), r: `When missed and false waves were given twice the penalty, the ratio of the most recommended setup to the REML spline was ${est(best.vsRemlDouble)}, against ${num(best.vsReml.est, 2)}. The conclusion did not change.`, v: 'Not supported' },
    { a: 'The definition of a wave matters more than the method.', by: about(/fold/i), r: `Depended on what counts as a true wave (updated ${D.ranAt}). With true waves of at least 2-fold, as planned, requiring a 1.5-fold or 3-fold instead of a 2-fold rise changed the error of the REML spline by a ratio of ${estIn(s('reml:3:0.02:1.5').vsReml)} and ${estIn(s('reml:3:0.02:3').vsReml)}. Neither improved it. With true waves of at least 1.5-fold (post hoc), the 1.5-fold rule had slightly lower error than the 2-fold rule (ratio ${estIn(D.low.all.remlLow)}). Under the planned definition, the probability threshold mattered more: the error of the neighbour model was ${num(s('near:0.3:0.8:2').error)} d at p ≥ 0.3 and ${num(s('near:0.7:0.8:2').error)} d at p ≥ 0.7.`, v: 'Not settled for the smallest rise; threshold supported' },
    { a: 'Growth rates are the most valuable part.', by: `${R.tally.value.all.growth} agents`, r: `Models with the growth prior predicted hidden samples better (error ratio of the growth model to the REML spline ${estIn(C[GROW].predict.vsReml)}) and found the winter wave most often in replicas. Alone, however, the growth model had higher wave timing error (ratio ${estIn(s(GROW).vsReml)}).`, v: 'Partly supported' },
  ];
}
const pText = (p) => (p < 0.001 ? '<0.001' : num(p, p < 0.1 ? 3 : 2));
export const agreeRows = (R) => Object.entries({ kind: 'Type of method', method: 'Exact method', bayes: 'Switch to a Bayesian method', value: 'Most valuable part', neighbours: 'Use of neighbours', counts: 'Comparison of wave counts' }).map(([k, q]) => { const a = R.agreement[k]; return { q, part: pct(a.part), group: pct(a.group), all: pct(a.all), pPart: pText(a.p.part), pGroup: pText(a.p.group) }; });

const grid = (cols, rows, wide = []) => `<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${cols.map(([k, l]) => `<th${wide.includes(k) ? ' style="min-width:16rem"' : ''}>${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${cols.map(([k]) => `<td style="vertical-align:top">${esc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const NAMES = { [REML]: 'Reference: REML spline, 2-fold', [LOESS]: 'LOESS, log scale, 196 d, 2-fold', [DASH]: 'Dashboard: LOESS, span 0.2, 2-fold' };
const nameText = (n) => NAMES[n] || setupText(n);
const SETUP_COLS = [['name', 'Setup'], ['votes', 'Agents'], ['error', 'Wave timing error (d)'], ['ratio', 'Ratio to REML spline (95% CI)'], ['ordinary', 'Error, ordinary waves (d)'], ['close', 'Error, close waves (d)'], ['regional', 'Error, regional waves (d)'], ['sens', 'Sensitivity'], ['ppv', 'PPV'], ['sd', 'Peak date error, SD (d)']];
const setupRow = (s) => ({ name: nameText(s.name), votes: s.votes, error: num(s.error), ratio: s.name === REML ? 'reference' : `${num(s.vsReml.est, 2)} (${range(s.vsReml.ci)})`, ordinary: num(s.ordinary), close: num(s.close), regional: num(s.regional), sens: pct(s.sens), ppv: pct(s.ppv), sd: num(s.sd), cls: s.name === REML ? 'analysis-base' : s.name === 'near:0.6:0.8:2' ? 'analysis-pass' : '' });
// Setups of at least five agents, the four models at p = 0.5, and the references.
export const shortSetups = (R) => R.setups.filter((s) => s.votes >= 5 || [NEAR, AVG, BSPL, GROW, REML, LOESS, DASH, WHIT].includes(s.name));
const CHECK_COLS = [['name', 'Setup'], ['observed', 'Winter wave found, observed series'], ['present', 'Replica with the wave'], ['absent', 'Replica without the wave'], ['noise', 'False waves per year in pure noise'], ['half', 'Disagreement between half-samples, ratio to REML spline (95% CI)'], ['predict', 'Prediction error for hidden samples, ratio to REML spline (95% CI)']];
export const checkRows = (R) => [REML, LOESS, GROW, BSPL, AVG, NEAR, 'near:0.6:0.8:2'].map((n) => { const c = R.checks[n], r = (b) => (n === REML ? 'reference' : `${num(b.est, 2)} (${range(b.ci)})`); return { name: nameText(n), observed: pct(c.winter.observed), present: pct(c.winter.present), absent: few(c.winter.absent), noise: num(c.noise, 2), half: r(c.half.vsReml), predict: r(c.predict.vsReml), cls: n === REML ? 'analysis-base' : '' }; });

// ─── Charts ──────────────────────────────────────────────────────────────────
const BASE = { width: 'container', autosize: { type: 'fit', contains: 'padding' } };
function setupSpec(R) {
  const rows = voted(R).filter((s) => s.name !== REML).map((s) => ({ error: s.error, sens: 100 * s.sens, votes: s.votes, kind: kindOf(s.name), name: setupText(s.name), ratio: s.vsReml.est }));
  const refs = [[REML, 'REML spline'], [LOESS, 'LOESS, 196 d']].map(([n, label]) => ({ error: setup(R, n).error, sens: 100 * setup(R, n).sens, label }));
  const x = { field: 'error', type: 'quantitative', title: 'Wave timing error (d), lower is better', scale: { domain: [16.8, 19.6] } }, y = { field: 'sens', type: 'quantitative', title: 'True waves found (%)', scale: { domain: [30, 75] } };
  return { ...BASE, height: 360, description: 'Wave timing error and share of waves found for every recommended setup', layer: [
    { data: { values: rows }, mark: { type: 'point', filled: true, opacity: 0.7, stroke: '#ffffff', strokeWidth: 1 }, encoding: { x, y, size: { field: 'votes', type: 'quantitative', scale: { range: [50, 500] }, legend: null }, color: { field: 'kind', type: 'nominal', title: null, scale: { domain: ['Bayesian', 'Not Bayesian', 'Written by an agent'], range: PALETTE.slice(0, 3) }, legend: { orient: 'bottom', labelLimit: 0, columns: 1 } }, tooltip: [{ field: 'name', title: 'Setup' }, { field: 'votes', title: 'Agents' }, { field: 'error', title: 'Error (d)', format: '.1f' }, { field: 'ratio', title: 'Ratio to REML spline', format: '.2f' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } },
    { data: { values: refs }, mark: { type: 'point', shape: 'diamond', size: 160, filled: true, color: INK, opacity: 1 }, encoding: { x, y, tooltip: [{ field: 'label', title: 'Reference' }, { field: 'error', title: 'Error (d)', format: '.1f' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } },
    { data: { values: refs }, mark: { type: 'text', dy: 18, color: INK, fontSize: 12 }, encoding: { x, y, text: { field: 'label' } } },
  ] };
}
function trustSpec(R) {
  const names = ['near', 'bspl', 'grow'].map((m) => MODEL[m]), rows = ['near', 'bspl', 'grow'].flatMap((m) => R.trust[m].bins.map((b) => ({ said: 100 * b.said, real: 100 * b.real, n: b.n, name: MODEL[m] })));
  const x = { field: 'said', type: 'quantitative', title: 'Stated probability (%)', scale: { domain: [0, 100] } }, y = { field: 'real', type: 'quantitative', title: 'Waves that were real (%)', scale: { domain: [0, 100] } };
  return { ...BASE, height: 300, description: 'Share of waves that were real by stated probability, three models', layer: [
    { data: { values: [{ said: 0, real: 0 }, { said: 100, real: 100 }] }, mark: { type: 'line', color: INK, strokeDash: [4, 4], strokeWidth: 1 }, encoding: { x, y } },
    { data: { values: rows }, mark: { type: 'line', point: { size: 50 }, strokeWidth: 2 }, encoding: { x, y, color: { field: 'name', type: 'nominal', title: null, scale: { domain: names, range: PALETTE.slice(0, 3) }, legend: { orient: 'bottom', labelLimit: 0, columns: 1 } }, tooltip: [{ field: 'name', title: 'Model' }, { field: 'said', title: 'Stated (%)', format: '.0f' }, { field: 'real', title: 'Real (%)', format: '.0f' }, { field: 'n', title: 'Waves', format: ',' }] } },
  ] };
}
function distanceSpec(R) {
  const shown = [[NEAR, 'Neighbour model, p ≥ 0.5'], ['near:0.6:0.8:2', 'Neighbour model, p ≥ 0.6'], [REML, 'REML spline'], [LOESS, 'LOESS, 196 d']], rows = shown.flatMap(([n, name]) => Object.entries(R.checks[n].distance).map(([d, v]) => ({ d: Number(d), sens: 100 * v.sens, name })));
  return { ...BASE, height: 300, description: 'Share of true waves found by distance between waves, four setups', data: { values: rows }, mark: { type: 'line', point: { size: 50 }, strokeWidth: 2 }, encoding: { x: { field: 'd', type: 'quantitative', title: 'Mean distance between waves (d)', scale: { domain: [60, 190] } }, y: { field: 'sens', type: 'quantitative', title: 'True waves found (%)', scale: { domain: [0, 100] } }, color: { field: 'name', type: 'nominal', title: null, scale: { domain: shown.map((s) => s[1]), range: PALETTE.slice(0, 4) }, legend: { orient: 'bottom', labelLimit: 0, columns: 1 } }, tooltip: [{ field: 'name', title: 'Setup' }, { field: 'd', title: 'Distance (d)' }, { field: 'sens', title: 'Waves found (%)', format: '.0f' }] } };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;

export function markup(R, D, entry) {
  const N = R.counts, t = R.tally, C = R.checks, date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/bayes-panel`;
  const V = voted(R), reml = setup(R, REML), loess = setup(R, LOESS), best = setup(R, R.top), rule = (n) => R.rule.find((r) => r.name === n), top = rule(R.top), T = R.trust.near, P6 = C['near:0.6:0.8:2'];
  const span = (k) => `${num(Math.min(...R.agents.map((a) => a[k])), 2)} to ${num(Math.max(...R.agents.map((a) => a[k])), 2)}`;
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Snapshot ${date}; ${N.series} SARS-CoV-2 series, divided among ${N.finished} automated analysts.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('bp-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> SARS-CoV-2 waves can be short and close together. The previous analysis proposed a REML spline to detect them in wastewater, but this spline finds few waves that are less than 100 days apart and treats every wave on its curve as certain. Bayesian methods can add knowledge of how epidemics grow, information from neighbouring sites, and a probability for each wave.',
    '<strong>Objective.</strong> To determine whether Bayesian methods detect SARS-CoV-2 waves better than the REML spline, and whether independent analysts who see only part of the data agree.',
    `<strong>Methods.</strong> Four Bayesian models were developed. The series were divided into ${N.parts} parts without overlap, and each part was analysed by four of ${N.finished} artificial intelligence (AI) agents with different backgrounds. All answers were counted. Every recommended setup was then scored on new simulated series with ${N.waves.toLocaleString('en-CA')} known waves. A Bayesian method had to reduce wave timing error by at least 10% to replace the spline.`,
    `<strong>Results.</strong> A Bayesian method was recommended by ${pct(t.kind.all.bayes / N.finished)} of agents, but opinion was divided on whether the gain justified a change (yes ${t.bayes.all.yes}, no clear difference ${t.bayes.all.tie}, no ${t.bayes.all.no}). On all data, the setup recommended most often, a model that uses neighbouring sites, had ${pct(1 - best.vsReml.est)} lower error than the REML spline (ratio ${estIn(best.vsReml)}), and ${pct(1 - top.groups.regional.est)} lower error on waves shared between sites. No method reached 10%. The same model found the winter 2021–22 wave in ${pct(P6.winter.present)} of simulated replicas, against ${pct(C[REML].winter.present)}, and was more repeatable. Its stated probabilities were not calibrated: waves with a stated probability of 10–20% were real in ${pct(T.bins[0].real)} of cases.`,
    '<strong>Conclusions.</strong> Bayesian methods gave a small, consistent improvement, mainly through neighbouring sites, but did not meet the criterion for replacing the REML spline. Their main additional value is a probability for each wave, which must be corrected before use. The other analyses, the beta graphs and the dashboard were not changed.')}
    <div class="hero-cards analysis-tiles">
      ${tile('Switch to a Bayesian method', `${t.bayes.all.yes} / ${t.bayes.all.tie} / ${t.bayes.all.no}`, 'agents: yes / no clear difference / no.')}
      ${tile('Gain in accuracy', pct(1 - best.vsReml.est), 'lower wave timing error than the REML spline; at least 10% was required.')}
      ${tile('Winter 2021–22 wave found', `${pct(C[REML].winter.present)} / ${pct(P6.winter.present)}`, 'of simulated replicas that contained it, by the REML spline / the most recommended Bayesian setup.')}
      ${tile('Stated probability ≥90%', pct(T.bins.at(-1).real), 'of these waves were real in simulated series.')}
    </div>`)}
  ${section('bp-methods', 'Methods', '', text(
    '<strong>Reference method.</strong> A penalized spline [3] is a smooth curve whose stiffness is set by a penalty (λ). With REML, the penalty is estimated from each series. The REML spline with a minimum of log10 λ = 3 was the method proposed for SARS-CoV-2 by the previous analysis, and is the method to improve on here.',
    '<strong>Bayesian models.</strong> A Bayesian framework has been applied to SARS-CoV-2 in wastewater from Canadian sites before [1]. Each model used here produced 100 draws, that is, 100 possible true curves consistent with the samples. The <em>growth model</em> assumes that the viral load rises or falls at a steady growth rate, which changes about every 30 days; it tolerates outliers and treats values below the detection limit as unknown low values. It was computed on a grid of possible levels and rates [2]. The <em>Bayesian spline</em> uses many plausible penalties instead of one estimate, with a prior centred on log10 λ = 3.5. The <em>average</em> combines the draws of both. The <em>neighbour model</em> is the average with one addition: the prior for the growth rate on each date is taken mainly (80%) from up to eight neighbouring sites.',
    '<strong>Probability of a wave.</strong> The probability p of a wave is the share of draws with a peak, at least 2-fold above its surroundings, within the same 42 days. A setup consists of a method, its setting and a threshold: p ≥ 0.6 means that waves with a probability of at least 60% are reported. The 90% interval of the peak date contains the middle 90% of the peaks.',
    `<strong>Data.</strong> The ${N.series} SARS-CoV-2 series of the previous analysis (snapshot of ${date}) were divided into ${N.parts} parts of ${N.perPart[0]}–${N.perPart[1]} series from neighbouring sites. True wave dates are unknown in observed series. Series with known waves were therefore simulated at the same sampling dates, in three groups: ordinary waves, close waves (70–100 d apart), and regional waves, of which 90% were shared between sites and 10% were not. The models were developed on separate simulated series.`,
    `<strong>True waves.</strong> A true wave was a peak of the simulated curve, before noise was added, that rose and fell at least 2-fold and reached ≥10% of the highest level. In ordinary and close series, a smaller wave counted as false if it was reported; in regional series, waves of 1.2- to 2-fold were neither rewarded nor penalized. Because the 2-fold rule favours methods that report 2-fold waves, the REML spline and the LOESS were scored again with true waves of at least 1.5-fold (post hoc, ${D.ranAt}). The ratio of the spline to the LOESS was similar under both definitions (${num(D.two.all.remlVsLoess.est, 2)} and ${num(D.low.all.remlVsLoess.est, 2)}). The Bayesian models were not scored again.`,
    `<strong>Agents.</strong> Different analysts can reach different conclusions from the same data [5]. All ${N.finished} agents were run with one language model (Claude Sonnet 5.6), each with its own background from one of four groups of 50 (statistical methods, public health practice, professional sceptics, unrelated fields) and its own combination of temperament and working habit. Each part was given to one agent of every group. The agents were not told the earlier conclusions, and were asked to consider Bayesian and other methods without preference. All finished, with up to ${N.most} running at once, and their records showed no access to other files.`,
    `<strong>Evaluation.</strong> The outcome was wave timing error (GOSPA metric [4]): the error in peak date of each detected wave plus 21 d for each missed or false wave, per true wave, averaged over the three groups. A Bayesian method was to replace the REML spline if its error was ≥10% lower, the 95% CI of the ratio excluded 1, and it was not worse in any group. The candidates were the four models at p ≥ 0.5 and the setup recommended most often. Intervals were obtained by bootstrap over sites (2,000 resamples; 300–1,000 for the further checks).`,
    '<strong>Minority arguments.</strong> Testable arguments of the agents were tested on all data. These tests were chosen after the answers had been read (post hoc).',
    `<a href="${src}/PLAN.md">Plan and deviations</a> · <a href="${src}/README.md">Reproduction (README)</a>`))}
  ${section('bp-votes', 'Majority and minority answers', 'Number and percentage of agents. The last column shows the result on all data, which no agent had.', grid([['q', 'Question'], ['major', 'Majority'], ['minor', 'Minority'], ['check', 'Result on all data']], voteRows(R), ['check']))}
  ${section('bp-setups', 'Accuracy of the recommended setups', 'New simulated series, all sites. Each dot is one setup; larger dots were recommended by more agents. Diamonds: references.', `
    <div id="bp-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Decision rule.</strong> No candidate met it. The ratios of error to the REML spline were ${est(rule(NEAR))} for the neighbour model, ${est(rule(AVG))} for the average, ${est(rule(BSPL))} for the Bayesian spline and ${est(rule(GROW))} for the growth model, all at p ≥ 0.5. For the setup recommended most often (neighbour model, p ≥ 0.6), the ratio was ${est(top)}.`,
    `<strong>Source of the gain.</strong> For the most recommended setup, the ratio was ${num(top.groups.ordinary.est, 2)} for ordinary, ${num(top.groups.close.est, 2)} for close and ${num(top.groups.regional.est, 2)} for regional waves. Most of the improvement therefore came from neighbouring sites, which can inform a site only when waves are shared.`,
    `<strong>Choice of the threshold.</strong> A lower threshold finds more waves and reports more false ones. With the neighbour model, sensitivity and PPV were ${pct(setup(R, 'near:0.4:0.8:2').sens)} and ${pct(setup(R, 'near:0.4:0.8:2').ppv)} at p ≥ 0.4, and ${pct(setup(R, 'near:0.7:0.8:2').sens)} and ${pct(setup(R, 'near:0.7:0.8:2').ppv)} at p ≥ 0.7. The REML spline had ${pct(reml.sens)} and ${pct(reml.ppv)}.`,
    `<strong>Other methods.</strong> The 196-day LOESS had an error ratio to the REML spline of ${estIn(loess.vsReml)}, which supports the earlier choice of the spline for SARS-CoV-2.`,
    `<strong>Small parts mislead.</strong> On the agents' own parts, the ratio of their setup to the REML spline ranged from ${span('ownRef')}. On all other parts, the same setups gave ${span('restRef')}.`)}
    ${grid(SETUP_COLS, shortSetups(R).map(setupRow), ['name'])}
    <div id="bp-setups-csv"></div>`)}
  ${section('bp-trust', 'Probabilities and close waves', 'Left: share of reported waves that were real, by stated probability; the dashed line shows perfect calibration. Right: share of simulated waves found, by distance between waves.', `
    <div class="analysis-pair"><div id="bp-trust-chart" class="analysis-chart"></div><div id="bp-distance" class="analysis-chart"></div></div>
    ${text(
    `<strong>Probabilities.</strong> A higher stated probability meant a higher chance that the wave was real, but the values were too extreme. For the neighbour model, a stated probability of ${pct(T.bins[0].said)} corresponded to ${pct(T.bins[0].real)}, ${pct(T.bins[4].said)} to ${pct(T.bins[4].real)}, and ${pct(T.bins.at(-1).said)} to ${pct(T.bins.at(-1).real)}. After a correction fitted on other sites, the mean difference was ${num(100 * T.gap.fixed)} percentage points instead of ${num(100 * T.gap.raw)}.`,
    `<strong>Dates.</strong> The 90% interval of the neighbour model contained the true peak date in ${pct(T.cover)} of detected waves and had a median width of ${num(T.width, 0)} d. The required range was 85–95%. With intervals widened by a factor fitted on other sites, ${pct(T.coverFixed)} contained the true date.`,
    `<strong>Close waves.</strong> At p ≥ 0.5, the neighbour model found ${pct(C[NEAR].distance[90].sens)} of waves 90 d apart and ${pct(C[NEAR].distance[70].sens)} of waves 70 d apart, against ${pct(C[REML].distance[90].sens)} and ${pct(C[REML].distance[70].sens)} with the REML spline. More than half of such waves were still missed.`,
    `<strong>Observed series.</strong> In the observed series, the average model reported ${R.certain.waves} waves at p ≥ 0.5. The stated probability was ≥90% for ${pct(R.certain.over90)} of them and below 70% for ${pct(R.certain.under70)}.`)}`)}
  ${section('bp-checks', 'Further checks', 'Checks that do not depend on the primary outcome.', `
    ${grid(CHECK_COLS, checkRows(R), ['name'])}
    ${text(
    `<strong>Winter 2021–22 wave.</strong> This wave, when the Omicron variant spread, was missed at many sites by the 196-day LOESS. In simulated replicas that contained the wave, the neighbour model at p ≥ 0.5 found it more often than the REML spline (difference ${points(C[NEAR].winter.diffPresent)}). In observed series the difference was smaller (${points(C[NEAR].winter.diff)}). In replicas without the wave, it was reported in ${few(C[NEAR].winter.absent)}.`,
    `<strong>Repeatability and prediction.</strong> When the observed samples were divided into two halves, the wave dates of the neighbour model differed less between the halves than those of the REML spline (ratio ${estIn(C[NEAR].half.vsReml)}). Part of this is expected, because both halves used the same neighbours. The average model, without neighbours, also differed less (${estIn(C[AVG].half.vsReml)}). Hidden samples were predicted with ${pct(1 - C[NEAR].predict.vsReml.est)} lower error.`)}`)}
  ${section('bp-minority', 'Minority and losing arguments', 'Arguments against the majority, or on which the agents were divided, each tested on all data.', grid([['a', 'Argument'], ['by', 'Raised by'], ['r', 'Result on all data'], ['v', 'Verdict']], argumentRows(R, D), ['r']))}
  ${section('bp-agree', 'Influence of the data and of the background', 'Percentage of pairs of agents that gave the same answer.', `
    ${grid([['q', 'Question'], ['part', 'Same part of the data'], ['group', 'Same background group'], ['all', 'All pairs'], ['pPart', 'P, part'], ['pGroup', 'P, background']], agreeRows(R))}
    ${text(`Agents with the same data agreed far more often than others; agents with a similar background did not. Whether an agent recommended a change therefore depended mainly on which sites it had seen. P values were obtained by reassigning the answers at random 5,000 times. The previous analysis with ${N.finished} agents gave the same result.`)}`)}
  ${section('bp-limits', 'Limitations', '', list('ul', [
    '<strong>Votes are not independent evidence.</strong> All agents used the same language model, the same program and the same type of simulated series. A majority shows that a conclusion is robust to the part of the data and to the viewpoint, not that it is true.',
    '<strong>Simulated waves.</strong> Accuracy and probabilities were measured on simulated waves. The corrections of probabilities and intervals apply to waves of that kind and may not hold for observed waves.',
    '<strong>Regional waves.</strong> The gain from neighbours depends on how many waves are shared. In the simulation, 90% were shared, which reproduced the sharing measured in observed series; the gain remained at 60%.',
    `<strong>Choice of the setup.</strong> The threshold of 0.6 was proposed by agents that saw simulated series of the same sites, with other random numbers. The threshold with the lowest error was found among ${V.length} setups, and the intervals were not adjusted for this number.`,
    `<strong>Agents exceeded the limit on analyses.</strong> Each agent was allowed 25 runs of the program; ${N.over} of ${N.finished} made more (median ${num(N.runs, 0)}). The evaluation on new series is not affected.`,
    '<strong>Counts of arguments.</strong> The numbers of agents that raised an argument in free text are approximate, because they were identified by words.',
    '<strong>Computation.</strong> The Bayesian models need far more computing time than a spline.',
  ]))}
  ${section('bp-recommend', 'Recommendations', '', list('ol', [
    '<strong>Method for SARS-CoV-2.</strong> The REML spline remains the recommended method. No Bayesian method met the criterion for replacing it.',
    '<strong>Doubtful waves.</strong> Where the certainty of single waves matters, the neighbour model at p ≥ 0.6 can be used beside the spline, with corrected probabilities. Uncorrected probabilities should not be reported.',
    '<strong>Close waves.</strong> The number of waves should be interpreted as a minimum when waves are less than about 110 d apart, with any of the methods.',
    '<strong>Comparison of sites.</strong> Sites should not be compared by their number of waves alone.',
  ]))}
  ${section('bp-agents', `Answers of all ${N.finished} agents`, 'Background, part of the data, recommendation and arguments, as written by the agents. These texts were not edited and may contain errors.', '<div id="bp-agents-csv"></div>')}
  ${section('bp-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  ${section('bp-glossary', 'Glossary', '', '<div id="bp-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot of ${date}.</p>`;
}

const GROUP = { method: 'Statistical methods', practice: 'Public health practice', sceptic: 'Professional sceptic', outsider: 'Unrelated field' };
const AGENT_COLS = [['id', 'Agent'], ['group', 'Group'], ['role', 'Background'], ['part', 'Part'], ['setup', 'Recommended setup'], ['said', 'Error on own part (d)'], ['remlSaid', 'REML spline on own part (d)'], ['restRef', 'Ratio to REML spline, all other parts'], ['bayes', 'Switch to a Bayesian method'], ['value', 'Most valuable part'], ['neighbours', 'Use neighbours'], ['close', 'Count close waves'], ['counts', 'Compare wave counts'], ['confidence', 'Confidence'], ['why', 'Main argument'], ['against', 'Strongest counter-argument'], ['unusual', 'Unusual finding']].map(([key, label]) => ({ key, label }));
export const agentRows = (R) => R.agents.map((a) => ({ ...a, group: GROUP[a.group], setup: setupText(a.setup), said: num(a.said, 2), remlSaid: num(a.remlSaid, 2), restRef: num(a.restRef, 2), ...Object.fromEntries(['bayes', 'value', 'neighbours', 'close', 'counts'].map((k) => [k, ANSWERS[k][1][a[k]]])) }));

export async function render(rootEl, R, entry) {
  const D = await getJSON(`analysis/${entry.id}/true-waves.json?v=${encodeURIComponent(entry.ranAt)}`);
  rootEl.innerHTML = markup(R, D, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('bp-glossary-list'));
  dataTable($('bp-setups-csv'), SETUP_COLS.map(([key, label]) => ({ key, label })), R.setups.map(setupRow), { title: 'Show all setups', file: 'bayes-panel-setups' });
  dataTable($('bp-agents-csv'), AGENT_COLS, agentRows(R), { title: 'Show all answers', file: 'bayes-panel-agents' });
  await Promise.all([embed($('bp-chart'), setupSpec(R)), embed($('bp-trust-chart'), trustSpec(R)), embed($('bp-distance'), distanceSpec(R))]);
}
