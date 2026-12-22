// Wave characteristics analysis, page part (analysis.html?a=wave-characteristics). Every number comes from
// public/analysis/wave-characteristics/results.json and swarm.json, written by run.mjs and swarm/confirm.mjs in
// analysis/wave-characteristics/ (method: README.md there).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { embed, dataTable } from './charts.js';
import { getJSON } from './viral.js';

const INK = '#52514e';
const DEFAULT = 'span0.2';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.',
  'Rahmathullah AS, García-Fernández ÁF, Svensson L. Generalized optimal sub-pattern assignment metric. 20th International Conference on Information Fusion; 2017. arXiv:1601.05585.',
  'Harvey J, Chan B, Srivastava T, et al. Epidemiological waves – types, drivers and modulators in the COVID-19 pandemic. Heliyon. 2023;9(5):e16015.',
  'Arabzadeh R, Grünbacher DM, Insam H, et al. Data filtering methods for SARS-CoV-2 wastewater surveillance. Water Sci Technol. 2021;84(6):1324–1339.',
  'Courbariaux M, et al. A flexible smoother adapted to censored data with outliers and its application to SARS-CoV-2 monitoring in wastewater. Front Appl Math Stat. 2022;8:836349.',
  'Artin B, Weinberger DM, Pitzer VE, Warren JL. Use of penalized basis splines in estimation of characteristics of seasonal and sporadic infectious disease outbreaks. medRxiv. 2020. doi:10.1101/2020.07.14.20138180 (not peer reviewed).',
  'Chan EMG, Kennedy LC, Wolfe MK, Boehm AB. Identifying trends in SARS-CoV-2 RNA in wastewater to infer changing COVID-19 incidence: effect of sampling frequency. PLOS Water. 2023;2(4):e0000088.',
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.',
  'Public Health Agency of Canada. Respiratory Virus Detection Surveillance System: weekly laboratory detections by province and region, 2023-24 to 2025-26 season archives. Accessed 2026-12-21.',
];

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
const num = (v, d = 1) => (v == null || !Number.isFinite(v) ? '–' : v.toFixed(d).replace('-', '−'));
export const signedNum = (v, d = 1) => (v > 0 ? `+${num(v, d)}` : num(v, d));
export const range = (c, d = 2) => `${num(c[0], d)} to ${num(c[1], d)}`;
const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);
export const settingText = (m) => (m.unit === 'span' ? `span ${m.setting}` : m.unit === 'd' ? `${m.setting} d` : `${m.unit} = ${num(m.setting, 2).replace(/\.?0+$/, '')}`);
export const byId = (R, id) => R.methods.find((m) => m.id === id);
// The method's own row, then the dashboard's spans, each group by primary outcome.
export const ranked = (R) => [...R.methods].sort((a, b) => a.score - b.score);
const name = (m) => (/^span0/.test(m.id) ? `LOESS, span ${m.setting}` : m.label);

export function decisionText(R) {
  const best = byId(R, R.bestLoess), d = R.decision.default, met = R.decision.alternatives.filter((a) => a.met);
  const close = R.decision.alternatives.reduce((a, b) => (b.ratio.est < a.ratio.est ? b : a));
  return [
    `Against span 0.2, ${lower(best.label)} (${settingText(best)}) reduced wave timing error by ${pct(1 - d.ratio.est)} (ratio ${num(d.ratio.est, 2)}, 95% CI ${range(d.ratio.ci)}) and ${d.met ? 'met' : 'did not meet'} the pre-specified replacement criterion.`,
    met.length ? `${met.map((a) => byId(R, a.id).label).join('; ')} met the criterion for replacing LOESS.`
      : `No alternative to LOESS met it: the closest, ${lower(byId(R, close.id).label)}, was ${pct(1 - close.ratio.est)} better than the best LOESS (ratio ${num(close.ratio.est, 2)}, ${range(close.ratio.ci)}), below the required 10%.`,
  ];
}
const lower = (s) => s.replace(/^(Penalized|Centred|Robust)/, (w) => w.toLowerCase());

// ─── Charts ──────────────────────────────────────────────────────────────────
const base = (height) => ({ width: 'container', height, autosize: { type: 'fit', contains: 'padding' } });

// Primary outcome by setting, with the score of a method that detects nothing.
function settingSpec(rows, xTitle, best, nothing) {
  const y = { field: 'score', type: 'quantitative', title: 'Wave timing error (d per wave)', scale: { domain: [10, 40], clamp: true } };
  const x = { field: 'v', type: 'quantitative', title: xTitle };
  return {
    ...base(260), description: `Wave timing error by ${xTitle}`,
    layer: [
      { data: { values: [{ y: nothing }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { y: { field: 'y', type: 'quantitative' } } },
      { data: { values: [{ y: nothing, t: 'no waves detected' }] }, mark: { type: 'text', align: 'right', x: 'width', dx: -4, dy: -7, color: INK, fontSize: 11 }, encoding: { y: { field: 'y', type: 'quantitative' }, text: { field: 't' } } },
      { data: { values: [{ v: best }] }, mark: { type: 'rule', color: INK }, encoding: { x: { field: 'v', type: 'quantitative' } } },
      { data: { values: rows }, mark: { type: 'line', color: PALETTE[0], clip: true }, encoding: { x, y } },
      { data: { values: rows }, mark: { type: 'point', filled: true, color: PALETTE[0], size: 60, clip: true }, encoding: { x, y, tooltip: [{ field: 'v', title: xTitle }, { field: 'score', title: 'Wave timing error (d)' }] } },
    ],
  };
}

// Change in estimate when only the last 365 days are fitted, by method.
function shiftSpec(rows, labelLimit) {
  const measures = ['Peak date', 'Onset', 'Duration'];
  return {
    ...base(320), description: 'Change in estimated wave characteristics when the record is shortened to 365 days',
    data: { values: rows },
    mark: { type: 'bar' },
    encoding: {
      y: { field: 'method', type: 'nominal', title: null, sort: null, axis: { labelLimit } },
      yOffset: { field: 'measure', type: 'nominal', sort: measures },
      x: { field: 'shift', type: 'quantitative', title: 'Mean change (d)' },
      color: { field: 'measure', type: 'nominal', title: null, scale: { domain: measures, range: measures.map((_, i) => PALETTE[i]) }, legend: { orient: 'bottom', direction: 'horizontal' } },
      tooltip: [{ field: 'method', title: 'Smoother' }, { field: 'measure', title: 'Measure' }, { field: 'shift', title: 'Mean change (d)' }],
    },
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const section = (id, title, sub, body) => `<section class="panel panel-wide analysis-section" id="${id}">
  <header class="panel-header"><h2>${title}</h2></header>${sub ? `<p class="panel-subtitle">${sub}</p>` : ''}${body}</section>`;
const TEXT = new Set(['name', 'setting', 'measure']);
function table(columns, rows) {
  const cls = (c) => (TEXT.has(c.key) ? '' : ' class="num"');
  return `<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${columns.map((c) => `<th${cls(c)}>${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${columns.map((c) => `<td${cls(c)}>${esc(r[c.key] ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
const text = (...p) => `<div class="analysis-text">${p.map((t) => `<p>${t}</p>`).join('')}</div>`;
const pm = (f, d = 1) => `${signedNum(f.bias, d)} ± ${num(f.sd, d)}`;

const METHOD_COLS = [
  { key: 'name', label: 'Smoother' }, { key: 'setting', label: 'Setting' }, { key: 'score', label: 'Wave timing error (d)' }, { key: 'ci', label: '95% CI' }, { key: 'ratio', label: 'Ratio to span 0.2 (95% CI)' },
  { key: 'sens', label: 'Sensitivity' }, { key: 'ppv', label: 'PPV' }, { key: 'peak', label: 'Peak date error (d)' }, { key: 'on50', label: 'Onset error (d)' }, { key: 'dur', label: 'Duration error (d)' },
];
const methodRow = (R) => (m) => ({
  name: name(m), setting: settingText(m), score: num(m.score), ci: range(m.scoreCi, 1), ratio: m.id === DEFAULT ? 'reference' : `${num(m.vsDefault.est, 2)} (${range(m.vsDefault.ci)})`,
  sens: pct(m.sens), ppv: pct(m.ppv), peak: pm(m.features.peak), on50: pm(m.features.on50), dur: pm(m.features.dur),
  cls: m.id === R.bestLoess ? 'analysis-pass' : /^span0/.test(m.id) ? 'analysis-base' : '',
});
const PANEL_COLS = [
  { key: 'setting', label: 'Setting' }, { key: 'score', label: 'Wave timing error (d)' }, { key: 'sens', label: 'Sensitivity' }, { key: 'ppv', label: 'PPV' }, { key: 'peak', label: 'Peak date error (d)' },
  { key: 'on50', label: 'Onset error (d)' }, { key: 'height', label: 'Log height error' }, { key: 'half', label: 'Split-half error (d)' }, { key: 'year', label: 'Record-length error (d)' },
  { key: 'pmmov', label: 'PMMoV waves per year' }, { key: 'clin', label: 'Clinical offset MAD (d)' }, { key: 'miss', label: 'Clinical peaks unmatched' },
];
const panelRow = (best) => (m) => ({
  setting: settingText(m), score: num(m.score), sens: pct(m.sens), ppv: pct(m.ppv), peak: pm(m.features.peak), on50: pm(m.features.on50), height: pm(m.features.height, 2),
  half: num(m.half.score), year: num(m.year.score), pmmov: num(m.pmmov, 2), clin: num(m.clinical.site.mad), miss: pct(m.clinical.site.missed), cls: m.setting === best ? 'analysis-pass' : '',
});

// ─── Screening of further methods (swarm.json) ───────────────────────────────
export const CANDIDATES = {
  'm01-gp': 'Gaussian process, Matérn 5/2', 'm04-l1trend': 'L1 trend filter', m101: 'Annual harmonics + smooth remainder', 'm11-ensemble': 'Ensemble of log-scale smoothers',
  'm13-twostage': 'LOESS, peak refined by local fit', m21: 'LOESS degree 3', m23: 'Gaussian kernel, twicing', m28: 'Weekly geometric means + LOESS', m29: 'Weekly medians + REML spline',
  m30: 'Third-order penalized spline', m31: 'First- and second-order penalized spline', m32: 'Penalized spline, time-varying penalty', m33: 'Expectile penalized spline', m34: 'Median smoothing spline',
  m45: 'Bilateral filter + Gaussian smoothing', m49: 'Boosted regression trees', m68: 'LOESS, centre of wave top', m69: 'LOESS, parabola + midpoint', m70: 'LOESS, consensus of four windows', m71: 'LOESS, asymmetry correction',
  loess: 'Reference: LOESS on log scale, 196 d', reml: 'Reference: REML spline', span02: 'Reference: LOESS, span 0.2',
};
const SWARM_COLS = [
  { key: 'name', label: 'Method' }, { key: 'score', label: 'Wave timing error (d)' }, { key: 'ratio', label: 'Ratio to LOESS 196 d (95% CI)' }, { key: 'sens', label: 'Sensitivity' }, { key: 'ppv', label: 'PPV' }, { key: 'sd', label: 'Peak date error, SD (d)' },
  { key: 'gauss', label: 'Ratio, Gaussian waves (95% CI)' }, { key: 'none', label: 'False waves per year, noise only' }, { key: 'week', label: 'Onset shift, weekly sampling (d)' },
];
const swarmRow = (m) => ({
  name: CANDIDATES[m.id] || m.id, score: num(m.score), ratio: m.id === 'loess' ? 'reference' : `${num(m.ratio, 2)} (${range(m.ci)})`, sens: pct(m.sens), ppv: pct(m.ppv), sd: num(m.peakSd),
  gauss: m.id === 'loess' ? 'reference' : `${num(m.gaussian.ratio, 2)} (${range(m.gaussian.ci)})`, none: num(m.falsePerYear, 2), week: signedNum(m.weekly.onset), cls: m.id === 'loess' ? 'analysis-pass' : m.id === 'span02' || m.id === 'reml' ? 'analysis-base' : '',
});
const swarmRows = (W) => [...W.methods].sort((a, b) => a.score - b.score).map(swarmRow);
// Counts of the screening: tested, poor (15 d or more on either set), no better than LOESS on both sets, kept, and kept that met the 10% rule.
export function swarmCounts(W) {
  const all = Object.values(W.candidates), kept = W.methods.filter((m) => /^m\d/.test(m.id)), poor = all.filter((s) => Math.max(...s) >= 15).length;
  return { tested: all.length, poor, rest: all.length - poor - kept.length, kept: kept.length, met: kept.filter((m) => m.ratio <= 0.9 && m.ci[1] < 1).length, best: kept.reduce((a, b) => (b.score < a.score ? b : a)) };
}
const swarmRef = (W) => W.methods.find((m) => m.id === 'loess');
function swarmSection(W) {
  const N = swarmCounts(W), by = (id) => W.methods.find((m) => m.id === id), L = by('loess'), S = by('span02'), M = by('reml'), end = W.methods.map((m) => m.end.found);
  return section('wc-swarm', 'Screening of further methods', `Methods that passed screening, scored on ${W.simulations} new simulated series at the ${W.sites} evaluation sites. Highlighted: recommended.`, `
    ${table(SWARM_COLS, swarmRows(W))}
    ${text(
    `<strong>Design.</strong> A total of 103 automated agents (a small language model) were run: 71 each implemented and tuned one method, 25 each performed one robustness check, and 7 reviewed the design or proposed methods. Methods were tuned on simulated series from half of the tuning sites and screened on series from the other half. Methods that did not have lower error than the 196-day LOESS (${num(W.reference[0], 2)} and ${num(W.reference[1], 2)} d) on both sets were discarded. All scores were recalculated independently of the agents.`,
    `<strong>Screening.</strong> Of ${N.tested} methods, ${N.tested - N.kept} were discarded: ${N.poor} had an error of ≥15 d on at least one set and ${N.rest} did not improve on LOESS. The poorest were change-point models (${num(W.candidates['m02-changepoint'][1])} d on the screening set), fitted waves of fixed shape (${num(W.candidates['m03-shapes'][1])} d), wavelets (${num(W.candidates['m08-wavelet'][1])} d) and significance tests per wave (${num(W.candidates.m72[1])} d), against 21 d if no wave were detected.`,
    `<strong>Confirmation.</strong> ${N.met ? `${N.met} of the ${N.kept} remaining methods met the criterion for replacing LOESS.` : `None of the ${N.kept} remaining methods met the criterion for replacing LOESS (≥10% lower error).`} The best, ${CANDIDATES[N.best.id].replace(/^Gaussian process, (.*)/, 'a Gaussian process ($1)')}, reduced error by ${pct(1 - N.best.ratio)} (ratio ${num(N.best.ratio, 2)}, 95% CI ${range(N.best.ci)}), similar to the REML spline (${num(M.ratio, 2)}, ${range(M.ci)}). Intervals were not adjusted for the number of methods.`,
    `<strong>Wave shape.</strong> With waves that were Gaussian on the original scale, the error of span 0.2 was ${num(S.gaussian.ratio, 2)} times that of the 196-day LOESS (95% CI ${range(S.gaussian.ci)}); the advantage of log-scale methods was therefore not specific to exponential waves.`,
    `<strong>False waves.</strong> In series containing noise only, the 196-day LOESS detected ${num(L.falsePerYear, 2)} waves per year (95% CI ${range(L.falseCi)}), span 0.2 ${num(S.falsePerYear, 2)} (${range(S.falseCi)}) and the REML spline ${num(M.falsePerYear, 2)} (${range(M.falseCi)}).`,
    `<strong>Wave size and noise.</strong> A tenfold increase in wave height over the same baseline changed the mean estimate from the 196-day LOESS by ${signedNum(L.size[0])} d for peak date, ${signedNum(L.size[1])} d for onset and ${signedNum(L.size[2])} d for duration. Doubling the noise SD from 0.4 to 0.8 changed all three by ≤${num(Math.max(...L.noiseSd.map(Math.abs)))} d. Onset and duration, but not peak date, therefore require adjustment for wave size.`,
    `<strong>End of the record.</strong> Of ${L.end.n} waves that peaked in the last 28 d of a record, ${pct(Math.min(...end))}–${pct(Math.max(...end))} were detected, depending on the method. Waves cannot be dated until their decline has been observed.`)}
    <div id="wc-swarm-csv"></div>`);
}

function markup(R, W, entry) {
  const C = R.counts, S = R.settings, best = byId(R, R.bestLoess), def = byId(R, DEFAULT), one = byId(R, 'logwin1');
  const date = new Date(R.dataAsOf).toISOString().slice(0, 10), nothing = S.cut / 2;
  const sds = R.methods.map((m) => m.features.peak.sd), rel = best.season.season;
  const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
  const span = R.panel.filter((m) => m.m === 'span'), win = R.panel.filter((m) => m.m === R.bestLoess);
  const TIMES = [['peak', 'Peak date'], ['on25', 'Onset, 25% of rise'], ['on50', 'Onset, 50% of rise'], ['mid', 'Mid-wave date'], ['dur', 'Duration']];
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Snapshot ${date}; ${C.series} single-site series from ${C.sites} sites (SARS-CoV-2, influenza A, influenza B, RSV).</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
  </header>
  ${section('wc-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> Trend lines on the dashboard are fitted by LOESS with a span chosen by prediction error. Whether they recover the timing of epidemic waves had not been established.',
    '<strong>Objective.</strong> To assess whether LOESS and its default spans recover the onset, peak date, height and duration of epidemic waves accurately, and comparably between sites, as required for later analysis against socioeconomic factors.',
    `<strong>Methods.</strong> Ten smoothers were tuned on simulated series with known waves at ${C.tuneSites} sites and evaluated at ${C.testSites} other sites (${C.simulations} simulated series). The primary outcome combined peak-date error with penalties for missed and false waves. Repeatability, a negative control and agreement with clinical peaks were assessed in observed series. A further ${swarmCounts(W).tested} methods were screened.`,
    `<strong>Results.</strong> ${decisionText(R).join(' ')} Of the ${swarmCounts(W).tested} further methods, ${swarmCounts(W).met || 'none'} met it. Under span 0.2, estimated wave duration depended on record length (Spearman ρ = ${num(def.length.dur.rho, 2)}, 95% CI ${range(def.length.dur.ci)}, n = ${def.length.dur.n} observed site-seasons); with the fixed window this dependence was weak (ρ = ${num(best.length.dur.rho, 2)}, ${range(best.length.dur.ci)}). A tenfold increase in simulated wave height changed peak date by ${signedNum(swarmRef(W).size[0])} d, onset by ${signedNum(swarmRef(W).size[1])} d and duration by ${signedNum(swarmRef(W).size[2])} d with the fixed window.`,
    `<strong>Conclusions.</strong> LOESS was retained, but the span defaults are not suitable for extracting wave characteristics. A fixed ${best.setting}-day window on log-transformed concentrations is recommended for that purpose, with peak date as the primary timing outcome. The dashboard was not changed.`)}
    <div class="hero-cards analysis-tiles">
      ${tile('Recommended for wave extraction', `${best.setting} d`, `${esc(best.label)}, degree 2. Lowest tuning error of all LOESS settings; selected in ${pct(R.stability[R.bestLoess].find((s) => s.v === best.setting).share)} of bootstrap samples.`)}
      ${tile('Wave timing error', `${num(best.score)} d`, `per true wave, against ${num(def.score)} d for span 0.2, ${num(byId(R, 'span0.1').score)} d for span 0.1 and ${nothing} d if no wave were detected.`)}
      ${tile('Peak date error (SD)', `${num(best.features.peak.sd)} d`, `per matched wave; ${num(Math.min(...sds))}–${num(Math.max(...sds))} d across all methods, so the choice of smoother had little effect on it.`)}
      ${tile('Sites for r = 0.3', rel.peak.sites, `needed for 80% power to detect a correlation of 0.3 with seasonal peak date, at the observed split-half reliability of ${num(rel.peak.rel, 2)}.`)}
    </div>`)}
  ${section('wc-review', 'Limitations of the previous span selection', '', `<div class="analysis-text"><ul>
    <li><strong>Criterion.</strong> Spans were selected by cross-validated prediction error, which does not measure the accuracy of peak or onset dates and is dominated by the largest wave.</li>
    <li><strong>Discrimination.</strong> The one-standard-error rule retained most spans in most series (median interval width 0.75).</li>
    <li><strong>Detection.</strong> Missed and false waves were not counted: the simulation searched only within ±45 d of each known peak.</li>
    <li><strong>Circularity.</strong> Simulated noise was estimated from LOESS residuals, and all simulated waves were symmetric.</li>
    <li><strong>Comparability.</strong> A span is a proportion of observations; its duration therefore varies with record length. The effect on wave characteristics was not measured.</li>
  </ul></div>`)}
  ${section('wc-methods', 'Methods', '', text(
    `<strong>Smoothers.</strong> LOESS [1] by span (the dashboard) and by fixed window in days, on the original and log scales, of degree 1 and 2, with and without robustness weights; penalized splines on the log scale [8] with a fixed penalty (with and without weights for sampling density), a penalty estimated per series by restricted maximum likelihood (REML), or a process variance common to all sites; and a centred rolling mean. The log transform was log(<em>y</em> + <em>c</em>), with <em>c</em> a proportion of the series' 95th percentile, which limits the influence of non-detects.`,
    '<strong>Wave definition.</strong> A local maximum with topographic prominence, the approach used for COVID-19 case series [3], of at least <em>P</em>-fold on both sides and a height ≥10% of the curve\'s maximum. <em>P</em> was tuned for every method. Onset and end were the dates at which the curve crossed 50% of the rise from the adjacent trough; duration was the interval between them.',
    `<strong>Simulation.</strong> Three sets were generated at the sites' observed sampling dates: asymmetric waves with exponential growth and decline, with lognormal noise (S1); observed provincial test-positivity curves [9] with the same noise (S2); and S1 waves multiplied by the site's own pepper mild mottle virus (PMMoV) series, a faecal indicator without epidemic waves (S3). Noise was estimated from differences between samples ≤8 d apart (median log SD ${num(C.noiseMedian, 2)}), independently of any smoother. Non-detects were added at each site's observed proportion.`,
    `<strong>Primary outcome.</strong> Wave timing error: the GOSPA metric [2] (order 1, α = 2, cut-off ${S.cut} d) per true wave. Each matched wave contributed its absolute peak-date error; each missed or false wave contributed ${nothing} d. The three sets were weighted equally. Intervals were obtained by bootstrap over sites (2,000 resamples).`,
    `<strong>Observed series.</strong> (i) Split-half error: agreement between fits to alternate samples. (ii) Record-length error: agreement between fits to the full record and to its last 365 d (${C.yearSeries} series). (iii) Waves detected per year in PMMoV (${C.pmmov} series; negative control). (iv) Offset from provincial clinical peaks (${C.clinicalPairs} pairs).`,
    '<strong>Decision rule (pre-specified).</strong> A method replaced another if its primary outcome was ≥10% lower, the 95% CI of the ratio excluded 1, and split-half error and clinical offset MAD were not >10% worse.',
    `<a href="${SOURCE_URL}/blob/main/analysis/wave-characteristics/PLAN.md">Plan and deviations</a> · <a href="${SOURCE_URL}/blob/main/analysis/wave-characteristics/README.md">Reproduction (README)</a>`))}
  ${section('wc-compare', 'Accuracy by smoother', 'Simulated series at test sites, each smoother at its tuned setting. Errors are bias ± SD over matched waves. Highlighted: recommended.', `
    ${table(METHOD_COLS, ranked(R).map(methodRow(R)))}
    ${text(
    `All log-scale methods had lower error than all original-scale methods. The gain arose mainly from detection and from onset and duration: the SD of peak-date error differed little between methods (${num(Math.min(...sds))}–${num(Math.max(...sds))} d). At span 0.2, onset was estimated ${num(Math.abs(def.features.on50.bias))} d early and duration ${num(def.features.dur.bias)} d too long.`,
    `Degree 1 with a ${one.setting}-day window performed similarly to degree 2 with ${best.setting} d (ratio ${num(one.vsBestLoess.est, 2)}, 95% CI ${range(one.vsBestLoess.ci)}). The offset <em>c</em> had little influence (tuning error ${num(Math.min(...R.kappa.map((k) => k.score)), 2)}–${num(Math.max(...R.kappa.map((k) => k.score)), 2)} d).`,
    `Recovery was better for seasonal viruses than for SARS-CoV-2. With the recommended setting, sensitivity was ${['Influenza A', 'Influenza B', 'RSV', 'SARS-CoV-2'].map((v) => `${pct(best.viruses[v].sens)} for ${v}`).join(', ')}.`,
    `The advantage over span 0.2 persisted at cut-offs of 28 d (ratio ${num(best.altCuts[28].vsDefault, 2)}) and 84 d (${num(best.altCuts[84].vsDefault, 2)}). Splines and spline-based models also ranked highest in a previous comparison of 13 smoothers on wastewater data [4].`)}
    <div id="wc-method-csv"></div>`)}
  ${section('wc-setting', 'Choice of window and span', 'Primary outcome by setting in the tuning half. Solid line: lowest error. Values above 40 d are drawn at the top edge.', `
    <div class="analysis-pair"><div id="wc-win" class="analysis-chart"></div><div id="wc-span" class="analysis-chart"></div></div>
    ${text(`The optimal window was ${R.bySet.S1[R.bestLoess].v}, ${R.bySet.S2[R.bestLoess].v} and ${R.bySet.S3[R.bestLoess].v} d in sets S1, S2 and S3 separately. By virus, the optimum ranged from ${Math.min(...Object.values(R.byVirus).map((v) => v[R.bestLoess].v))} to ${Math.max(...Object.values(R.byVirus).map((v) => v[R.bestLoess].v))} d, and the common ${best.setting}-day window was within ${num(Math.max(...Object.values(R.byVirus).map((v) => 100 * (v[R.bestLoess].global / v[R.bestLoess].score - 1))), 0)}% of each virus' optimum. The best span was ${byId(R, 'span').setting}; spans of 0.05 and 0.1 (${num(R.curves.span[0].score)} and ${num(R.curves.span[1].score)} d) were no better than detecting no waves (${nothing} d), because of false waves.`)}
    <h3 class="analysis-h3">All metrics by window (${esc(lower(best.label))})</h3>${table(PANEL_COLS, win.map(panelRow(best.setting)))}
    <h3 class="analysis-h3">All metrics by span (dashboard LOESS)</h3>${table(PANEL_COLS, span.map(panelRow(byId(R, 'span').setting)))}
    <p class="analysis-note">Sensitivity to error: simulation, test sites. Split-half, record-length, PMMoV and clinical columns: observed series.</p>
    ${text('No single metric identified the optimum. Split-half error favoured heavy smoothing, and the proportion of clinical peaks matched favoured light smoothing. The clinical offset MAD varied little across settings and did not discriminate between them.')}
    <div id="wc-panel-csv"></div>`)}
  ${section('wc-comparable', 'Comparability between sites', 'Change in the mean estimate when the same simulated data were restricted to the last 365 d of the record. Zero indicates that sites with short and long records are comparable.', `
    <div id="wc-shift" class="analysis-chart"></div>
    ${text(
    `<strong>Record length.</strong> At span 0.2, shortening the record moved onset by ${signedNum(def.recordLength.shiftOnset)} d and duration by ${signedNum(def.recordLength.shiftDur)} d. A comparison of 40 sites with long records and 40 with short records, without a true difference, was significant at the 5% level in ${pct(def.recordLength.typeIOnset)} of trials for onset and ${pct(def.recordLength.typeI)} for peak date. With the fixed window, the corresponding rates were ${pct(best.recordLength.typeIOnset)} and ${pct(best.recordLength.typeI)}.`,
    `<strong>12-month chart view.</strong> A span of 0.2 fitted to 365 d of data, as on the viral load chart by default, corresponds to a window of about 73 d. On simulated 365-day records, wave timing error was ${num(def.recordLength.year.score)} d at span 0.2, ${num(byId(R, 'span0.3').recordLength.year.score)} d at span 0.3 and ${num(best.recordLength.year.score)} d with the fixed window.`,
    `In observed influenza and RSV seasons, duration under span 0.2 was correlated with record length (ρ = ${num(def.length.dur.rho, 2)}, 95% CI ${range(def.length.dur.ci)}), as was onset (ρ = ${num(def.length.on50.rho, 2)}, ${range(def.length.on50.ci)}). Any socioeconomic factor associated with when a site joined the programme could therefore appear associated with onset and duration.`,
    `<strong>Sampling frequency.</strong> Reducing sampling to once per week shifted onset by ${signedNum(byId(R, 'reml').frequency.shiftOnset)} d with the REML spline (type I error ${pct(byId(R, 'reml').frequency.typeIOnset)}), against ${signedNum(best.frequency.shiftOnset)} d (${pct(best.frequency.typeIOnset)}) with the fixed-window LOESS. Splines that adapt to the data smooth sparsely sampled sites more heavily, which is undesirable for comparisons between sites. Density weights removed this shift (${signedNum(byId(R, 'whitd').frequency.shiftOnset)} d).`)}
    <div id="wc-shift-csv"></div>`)}
  ${swarmSection(W)}
  ${section('wc-ses', 'Implications for analysis of socioeconomic factors', 'Observed influenza A, influenza B and RSV seasons; highest wave per site and season, recommended smoother.', `
    ${table([{ key: 'measure', label: 'Measure' }, { key: 'sd', label: 'SD between sites (d)' }, { key: 'rel', label: 'Reliability (95% CI)' }, { key: 'sites', label: 'Sites for r = 0.3' }, { key: 'err', label: 'Error in simulation (d)' }],
    TIMES.map(([k, l]) => ({ measure: l, sd: num(rel[k].sd), rel: `${num(rel[k].rel, 2)} (${range(rel[k].ci)})`, sites: rel[k].sites, err: pm(best.features[k]) })))}
    <p class="analysis-note">n = ${rel.peak.n} site-seasons, centred on virus and season. Reliability: split-half correlation with Spearman–Brown correction. Sites: 80% power, two-sided α = 0.05, one season.</p>
    ${text(
    `Differences in seasonal timing between sites were reproducible, and an association with socioeconomic factors is therefore testable in principle. The number of sites available per seasonal virus was ${Math.min(...['Influenza A', 'Influenza B', 'RSV'].map((v) => C.virusSites[v]))}–${Math.max(...['Influenza A', 'Influenza B', 'RSV'].map((v) => C.virusSites[v]))}, below the ${rel.peak.sites} required for a correlation of 0.3 in one season; several seasons should be combined. Reliability is an upper bound, because the two halves share slowly varying noise.`,
    `Peak and mid-wave dates had the smallest errors in simulation; onset at 25% of the rise had the largest. Peak date was also unaffected by wave size and noise.`,
    `Approximate 95% intervals of the peak date from the REML spline, as proposed for outbreak timing [6], had a median width of ${num(R.intervals.width, 0)} d and contained the true date in ${pct(R.intervals.coverage)} of waves. They are too narrow and require correction for autocorrelated noise before use as weights.`)}`)}
  ${section('wc-limits', 'Limitations', '', `<div class="analysis-text"><ul>
    <li>The primary outcome depends on the simulated wave shapes, noise and penalty for missed waves. The advantage over the default span held in all three simulation sets and at all three cut-offs, but a true reference does not exist for observed series.</li>
    <li>Peaks within 28 d of either end of a record, or near sampling gaps >21 d, were excluded from the primary outcome. The accuracy of the smoothed level in the most recent weeks of a chart was not assessed.</li>
    <li>The screened methods were implemented automatically with a limited tuning budget. A discarded method may perform better in another implementation.</li>
    <li>The screening used new simulated series, but at sites used in the main evaluation and from the same three simulation models.</li>
    <li>City and province aggregates were assessed for repeatability and clinical agreement only, not in simulation.</li>
    <li>Non-detects were handled by an offset. A smoother with an explicit censoring model [5] was not tested.</li>
    <li>The window grid, the lowest offset and the density-weighted spline were added after a first run in which some optima lay at the edge of the grid. The evaluation sites had been scored in that run.</li>
    <li>PMMoV may vary seasonally with dilution; its detected waves are not all false.</li>
    <li>Clinical peaks were provincial or regional, whereas a sewershed covers one city or part of one. Published work suggests that detection of short-term trends requires about 4–5 samples per week [7]; most series here were weekly.</li>
  </ul></div>`)}
  ${section('wc-recommend', 'Recommendations', '', `<div class="analysis-text"><ol>
    <li><strong>Smoother.</strong> Wave characteristics should be extracted with LOESS of degree 2 on log-transformed concentrations and a fixed ${best.setting}-day window, identical for all sites, viruses and seasons. Spans should not be used for this purpose.</li>
    <li><strong>Wave definition.</strong> A wave should be defined by a prominence of at least ${best.P}-fold on both sides and a height ≥10% of the series maximum, rather than by visual inspection.</li>
    <li><strong>Outcome.</strong> Peak date should be the primary timing outcome. Onset and duration should be secondary and adjusted for wave height.</li>
    <li><strong>Exclusions.</strong> Waves within 28 d of either end of a record, or near sampling gaps >21 d, should be excluded.</li>
    <li><strong>Confirmation.</strong> Waves in series without a clear seasonal pattern should be confirmed with the REML spline, which detected ${num(W.methods.find((m) => m.id === 'reml').falsePerYear, 2)} waves per year in noise-only series, against ${num(swarmRef(W).falsePerYear, 2)} for LOESS.</li>
    <li><strong>Socioeconomic analysis.</strong> Record length, sampling frequency, wave height, noise and laboratory should be included as covariates, and virus, season and province as strata or random effects. Several seasons should be combined, because about ${rel.peak.sites} sites are required to detect a correlation of 0.3 in one season.</li>
    <li><strong>Sensitivity analyses.</strong> The analysis should be repeated with a density-weighted spline, and with permuted socioeconomic values as a negative control.</li>
    <li><strong>Dashboard.</strong> The default spans should be reviewed if chart trend lines are to be used to date waves. The accuracy of the most recent weeks should be assessed before any change.</li>
  </ol></div>`)}
  ${section('wc-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot ${esc(R.snapshot)}.</p>`;
}

export async function render(rootEl, R, entry) {
  const W = await getJSON(`analysis/${entry.id}/swarm.json?v=${encodeURIComponent(entry.ranAt)}`);
  rootEl.innerHTML = markup(R, W, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  const best = byId(R, R.bestLoess), nothing = R.settings.cut / 2;
  dataTable($('wc-method-csv'), METHOD_COLS, ranked(R).map(methodRow(R)), { file: 'wave-characteristics-smoothers' });
  dataTable($('wc-panel-csv'), [{ key: 'name', label: 'Smoother' }, ...PANEL_COLS], R.panel.map((m) => ({ name: m.label, ...panelRow(null)(m) })), { file: 'wave-characteristics-settings' });
  dataTable($('wc-swarm-csv'), SWARM_COLS, swarmRows(W), { file: 'wave-characteristics-further-methods' });
  const rows = ranked(R).flatMap((m) => [['Peak date', m.recordLength.shift], ['Onset', m.recordLength.shiftOnset], ['Duration', m.recordLength.shiftDur]].map(([measure, shift]) => ({ method: name(m).replace(' on log scale', ', log'), measure, shift })));
  dataTable($('wc-shift-csv'), [{ key: 'method', label: 'Smoother' }, { key: 'measure', label: 'Measure' }, { key: 'shift', label: 'Mean change (d)' }], rows, { file: 'wave-characteristics-record-length' });
  await Promise.all([
    embed($('wc-win'), settingSpec(R.curves[R.bestLoess], 'Window (d), LOESS on log scale', best.setting, nothing)),
    embed($('wc-span'), settingSpec(R.curves.span, 'LOESS span (dashboard)', byId(R, 'span').setting, nothing)),
    embed($('wc-shift'), shiftSpec(rows, Math.min(340, $('wc-shift').clientWidth * 0.45))),
  ]);
}
