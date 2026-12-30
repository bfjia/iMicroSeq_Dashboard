// SARS-CoV-2 waves analysis, page part (analysis.html?a=sars-cov-2-waves). Every number comes from
// public/analysis/sars-cov-2-waves/results.json, written by analysis/sars-cov-2-waves/confirm.mjs (method: README.md there).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { embed, dataTable } from './charts.js';
import { define, glossaryList, howTo } from './glossary.js';
import { num, pct, range, esc, section, text, table, REVIEW, reviewLink } from './analysis-wave-characteristics.js';

const INK = '#52514e', BEST = 'm59', SPARSE = 'm66';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596–610.',
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.',
  'Rahmathullah AS, García-Fernández ÁF, Svensson L. Generalized optimal sub-pattern assignment metric. 20th International Conference on Information Fusion; 2017. arXiv:1601.05585.',
  'Public Health Agency of Canada. Respiratory Virus Detection Surveillance System: weekly laboratory detections by province and region, 2023-24 to 2025-26 season archives. Accessed 2026-12-21.',
];

export const NAMES = {
  current: 'Current method: LOESS, 196 d, 2-fold', retuned: 'Retuned LOESS, 168 d, 1.5-fold',
  m59: 'Aligned neighbours, pooled spline', m69: 'Neighbours aligned by dynamic time warping', m66: 'Neighbours used where samples are sparse', m71: 'Waves from neighbours only, dated at the site',
  m51: 'Regional curve, dated at the site', m68: 'Regional vote on rise and fall', m74: 'Site and regional prominence combined', m52: 'Regional curve, dated by cross-correlation', m53: 'Regional curve + smooth site deviation',
  m54: 'Two-level Gaussian process', m58: 'Weighted LOESS on pooled samples', m65: 'Neighbours weighted by correlation', m75: 'Combined regional and site detection', m63: 'Clusters of peak dates', m62: 'Peak dates shrunk to regional median', m55: 'Lower threshold where neighbours have a wave',
  m01: 'Spline, finer grid of settings', m03: 'LOESS, outliers down-weighted', m04: 'Gaussian kernel, twicing', m05: 'Gaussian process, Matérn 5/2', m07: 'Kalman smoother, Student-t noise', m09: 'Third-order penalized spline', m10: 'L1 trend filter + light smoothing', m12: 'Weekly means + spline',
  m14: 'LOESS after removal of base level', m15: 'Ensemble of LOESS and spline', m16: 'Spline, penalty by site noise', m17: 'Median smoothing spline', m19: 'Regression on wave templates', m22: 'Spline refitted without outliers', m27: 'Minimum time between peaks', m33: 'Posterior probability of a wave',
  m36: 'Sustained growth, then decline', m43: 'Peak as centre of wave top', m44: 'Peak averaged over windows', m45: 'Majority vote of four smoothers', m50: 'Score of prominence, duration and noise',
};

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
export const byId = (R, id) => R.methods.find((m) => m.id === id);
export function counts(R) {
  const tried = Object.keys(R.tried).filter((k) => /^m\d/.test(k)), kept = R.methods.filter((m) => /^m\d/.test(m.id)), near = kept.filter((m) => m.neighbours), single = kept.filter((m) => !m.neighbours), low = (a) => a.reduce((p, q) => (q.score < p.score ? q : p));
  return { tested: tried.length, kept: kept.length, near: near.length, single: single.length, met: kept.filter((m) => m.met), metSingle: single.filter((m) => m.met).length, bestSingle: low(single), ten: single.filter((m) => m.vsCurrent.est <= 0.9).length };
}
// Value at a share of unshared waves, on a straight line between the shares simulated.
const between = (P, v) => { const i = Math.max(1, P.findIndex(([a]) => a >= v)), [a, b] = [P[i - 1], P[i]]; return a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0]); };
export const ratioAt = (R, id, own) => between(R.shared.map((s) => [s.own, s.score[id] / s.score.current]), own);
// Share of unshared waves at which simulated neighbours are as close as the observed excess over chance; 0 if they are closer.
export function ownFor(R, excess) {
  const S = R.shared.filter((s) => s.own <= 0.4);
  if (excess >= S[0].near.excess) return 0;
  const i = S.findIndex((s) => s.near.excess <= excess);
  if (i < 0) return S.at(-1).own;
  const [a, b] = [S[i - 1], S[i]];
  return a.own + ((b.own - a.own) * (a.near.excess - excess)) / (a.near.excess - b.near.excess);
}
export function reality(R) {
  const O = R.near.observed, own = ownFor(R, O.excess), worst = ownFor(R, O.ci[0]);
  return { own, worst, ratio: ratioAt(R, BEST, own), ratioWorst: ratioAt(R, BEST, worst), sparse: ratioAt(R, SPARSE, own), sparseWorst: ratioAt(R, SPARSE, worst) };
}
const COLS = [
  { key: 'name', label: 'Method' }, { key: 'score', label: 'Wave timing error (d)' }, { key: 'ratio', label: 'Ratio to current (95% CI)' }, { key: 'deep', label: 'Ratio, ≥2-fold waves only' }, { key: 'sens', label: 'Sensitivity' }, { key: 'ppv', label: 'PPV' },
  { key: 'sd', label: 'Peak date error, SD (d)' }, { key: 'lag', label: 'Site lag kept' }, { key: 'none', label: 'False waves per year, noise only' }, { key: 'half', label: 'Split-half error (d), observed' }, { key: 'clin', label: 'Clinical peaks matched (by chance)' }, { key: 'met', label: 'Criteria met' },
];
const row = (m) => ({
  name: NAMES[m.id] || m.id, score: num(m.score), ratio: m.id === 'current' ? 'reference' : `${num(m.vsCurrent.est, 2)} (${range(m.vsCurrent.ci)})`, deep: m.id === 'current' ? 'reference' : num(m.deep.est, 2), sens: pct(m.sens), ppv: pct(m.ppv), sd: num(m.peakSd), lag: num(m.lag, 2),
  none: num(m.falsePerYear, 2), half: num(m.half), clin: `${pct(m.clinical.hit)} (${pct(m.clinical.chance)})`, met: m.id === 'current' ? '–' : m.met ? 'all 5' : `${m.rule.filter(Boolean).length} of 5`,
  cls: m.met ? 'analysis-pass' : m.id === 'current' || m.id === 'retuned' ? 'analysis-base' : '',
});
export const rows = (R) => [...R.methods].sort((a, b) => a.score - b.score).map(row);
const shortRows = (R) => { const S = R.methods.filter((m) => !m.neighbours && /^m/.test(m.id)).sort((a, b) => a.score - b.score).slice(0, 5); return rows({ methods: R.methods.filter((m) => m.neighbours || !/^m/.test(m.id) || S.includes(m)) }); };

// ─── Charts ──────────────────────────────────────────────────────────────────
const base = (height) => ({ width: 'container', height, autosize: { type: 'fit', contains: 'padding' } });

function exampleSpec(E, narrow) {
  const names = ['Current method', 'Aligned neighbours'], color = { field: 'm', type: 'nominal', title: null, scale: { domain: names, range: [PALETTE[0], PALETTE[1]] }, legend: { orient: 'bottom', symbolType: 'stroke', symbolStrokeWidth: 3, labelLimit: 0 } };
  const x = { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', axis: { title: null, format: '%b %Y', labelOverlap: true, tickCount: narrow ? 4 : 8 } }, y = (field) => ({ field, type: 'quantitative', title: narrow ? 'Viral load (C/ml), log scale' : `Viral load, ${E.unit}, log scale`, scale: { type: 'log' }, axis: { tickCount: 5 } });
  const day = { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', format: '%b %d, %Y' }, pair = [E.current, E.aligned];
  return {
    ...base(400), description: `SARS-CoV-2 at ${E.site}: samples and two trends with their wave peaks`,
    layer: [
      { data: { values: E.dates.map((date, i) => ({ date, v: E.y[i] })).filter((d) => d.v > 0) }, mark: { type: 'point', filled: true, size: 20, color: '#a8b3c4' }, encoding: { x, y: y('v'), tooltip: [{ ...day, title: 'Sample' }, { field: 'v', title: 'Viral load', format: '.3~g' }] } },
      { data: { values: pair.flatMap((p, k) => E.dates.map((date, i) => ({ date, v: p.trend[i], m: names[k] }))).filter((d) => d.v > 0) }, mark: { type: 'line', interpolate: 'monotone', strokeWidth: 2.5 }, encoding: { x, y: y('v'), color } },
      { data: { values: pair.flatMap((p, k) => p.waves.map((w) => ({ date: w.peak, v: w.height, m: names[k] }))) }, mark: { type: 'point', shape: 'diamond', size: 140, filled: true, stroke: '#ffffff', strokeWidth: 1, opacity: 1 }, encoding: { x, y: y('v'), color, tooltip: [{ ...day, title: 'Peak' }, { field: 'm', title: 'Trend' }] } },
    ],
  };
}

const LINES = [BEST, SPARSE, 'retuned'];
const sharedRows = (R) => R.shared.flatMap((s) => LINES.map((id) => ({ own: Math.round(100 * s.own), ratio: s.score[id] / s.score.current, m: NAMES[id] })));
function sharedSpec(R) {
  const T = reality(R), x = { field: 'own', type: 'quantitative', title: 'Waves not shared with the region (%)', scale: { domain: [0, 40] } }, y = { field: 'ratio', type: 'quantitative', title: 'Error relative to current method', scale: { domain: [0.7, 1.1] } };
  const at = { field: 'v', type: 'quantitative', scale: y.scale };
  const line = (v, t, dy) => [{ data: { values: [{ v }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { y: at } }, { data: { values: [{ v, t }] }, mark: { type: 'text', align: 'right', x: 'width', dx: -8, dy, color: INK, fontSize: 11 }, encoding: { y: at, text: { field: 't' } } }];
  return {
    ...base(320), description: 'Error relative to the current method by share of waves that a site does not share with its region',
    layer: [
      { data: { values: [{ a: 0, b: 100 * T.worst }] }, mark: { type: 'rect', color: '#a8b3c4', opacity: 0.3 }, encoding: { x: { field: 'a', type: 'quantitative' }, x2: { field: 'b' } } },
      { data: { values: [{ a: 100 * T.own }] }, mark: { type: 'rule', color: INK }, encoding: { x: { field: 'a', type: 'quantitative' } } },
      ...line(1, 'same as current method', -8), ...line(0.9, '10% lower (required)', 10),
      { data: { values: sharedRows(R).filter((d) => d.own <= 40) }, mark: { type: 'line', point: { filled: true, size: 50 }, strokeWidth: 2.5 }, encoding: { x, y, color: { field: 'm', type: 'nominal', title: null, scale: { domain: LINES.map((id) => NAMES[id]), range: LINES.map((_, i) => PALETTE[i]) }, legend: { orient: 'bottom', direction: 'vertical', labelLimit: 0 } }, tooltip: [{ field: 'm', title: 'Method' }, { field: 'own', title: 'Waves not shared (%)' }, { field: 'ratio', title: 'Error ratio', format: '.2f' }] } },
    ],
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;
const nWaves = (n) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] ?? n;

export function markup(R, entry) {
  const cur = byId(R, 'current'), ret = byId(R, 'retuned'), B = byId(R, BEST), S = byId(R, SPARSE), N = counts(R), T = reality(R), O = R.near.observed, E = R.example, day0 = R.shared[0], one = N.bestSingle;
  const date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/sars-cov-2-waves`;
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Snapshot ${date}; SARS-CoV-2 series from ${R.sites} evaluation sites in ${R.provinces} provinces and territories.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('sc-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> A previous analysis on this page recommended LOESS with a 196-day window for dating epidemic waves in wastewater. That method was chosen for four viruses together and detected SARS-CoV-2 waves less reliably than influenza or RSV waves.',
    '<strong>Objective.</strong> To determine whether SARS-CoV-2 requires its own method, and whether the smoother, the definition of a wave or the use of data from neighbouring sites matters most.',
    `<strong>Methods.</strong> Regions of sites with known waves were simulated at the real sampling dates. A total of ${N.tested} methods were tuned on one group of sites and screened on a second. The ${N.kept} that improved on a LOESS retuned for SARS-CoV-2 were scored at ${R.sites} further sites (${R.simulations.toLocaleString('en-CA')} simulated series) against five pre-specified criteria, which included the preservation of real timing differences between sites.`,
    `<strong>Results.</strong> No method that used a single site met the criteria; the best reduced wave timing error by ${pct(1 - one.vsCurrent.est)}. ${nWaves(N.met.length).replace(/^./, (c) => c.toUpperCase())} methods that borrowed information from neighbouring sites met all five. The best, a spline fitted to the site and its time-aligned neighbours, reduced error by ${pct(1 - B.vsCurrent.est)} (ratio ${num(B.vsCurrent.est, 2)}, 95% CI ${range(B.vsCurrent.ci)}) and raised sensitivity from ${pct(cur.sens)} to ${pct(B.sens)}. The gain depended on sites sharing their waves: at the degree of sharing observed in real series it was about ${pct(1 - T.ratio)}, and at the lower limit of the 95% CI of that estimate about ${pct(1 - T.ratioWorst)}. Agreement with clinical peaks did not improve measurably.`,
    '<strong>Conclusions.</strong> A specific method for SARS-CoV-2 is not supported at present. Information from neighbouring sites helped more than a different smoother or wave definition, but at the degree of sharing observed in real series the gain fell short of the required 10%. The 196-day LOESS remains recommended, with the aligned spline as a sensitivity analysis. The dashboard was not changed.',
    `<strong>Update (${REVIEW.date}).</strong> The 196-day LOESS is no longer recommended for SARS-CoV-2. A <a href="?a=wave-panel">later analysis</a> simulated waves as short and as close together as that of winter 2021–22. It showed that this LOESS misses real waves of that kind and proposed a REML spline, which also uses one site at a time. In a ${reviewLink('verification')} on independently simulated epidemics, the spline had ${REVIEW.spline[0]}–${REVIEW.spline[1]}% lower error than the LOESS.`)}
    <div class="hero-cards analysis-tiles">
      ${tile('Wave timing error', `${num(B.score)} d`, `per true wave with aligned neighbours, against ${num(cur.score)} d for the current method and 21 d if no wave were detected.`)}
      ${tile('True waves detected', pct(B.sens), `against ${pct(cur.sens)} for the current method; ${pct(B.ppv)} of detected waves were real (${pct(cur.ppv)}).`)}
      ${tile('Likely gain in real data', `${pct(1 - T.ratio)}`, `lower error with aligned neighbours at the observed degree of wave sharing; ${pct(1 - T.ratioWorst)} at its lower 95% limit. At least 10% was required.`)}
      ${tile('Best single-site method', pct(1 - one.vsCurrent.est), 'lower error than the current method; at least 10% was required.')}
    </div>`)}
  ${section('sc-why', 'Why SARS-CoV-2 is harder', '', `${text('Influenza and RSV cause about one wave per winter and almost disappear in between. SARS-CoV-2 differs in three ways, each of which suggested a possible remedy.')}${list('ul', [
    '<strong>Waves follow each other closely.</strong> A new wave can begin 2–7 months after the last. A window suited to yearly waves may merge two of them. Remedy tested: other smoothers.',
    '<strong>The level does not return to zero.</strong> Troughs are shallow, so a real wave may not double and halve. Remedy tested: other definitions of a wave.',
    '<strong>One site shows too little.</strong> Shallow waves are hard to separate from noise in a single series, but sites in a region tend to rise and fall together. Remedy tested: methods that use neighbouring sites.',
  ])}
    ${text(`<strong>Size of the problem.</strong> In this evaluation, the current method found ${pct(cur.sensDeep)} of simulated waves that at least doubled and halved, but only ${pct(cur.sensShallow)} of shallower ones (1.5- to 2-fold).`)}`)}
  ${section('sc-methods', 'Methods', '', text(
    `<strong>Data.</strong> The snapshot of ${date} was used. One series per named site was included, with ≥60 sampling dates over ≥365 d. Records without a site name, which are averages of a city or province, and a laboratory blank were excluded.`,
    '<strong>Correction.</strong> The first version of this analysis (snapshot of 2026-11-15) counted those averages as sites, which made neighbouring sites appear more alike, and used data from which values above 2,000 had been removed whatever their unit. Both errors were corrected on 2026-12-22 and the evaluation was repeated for the methods retained after screening. The division of sites was kept. The first version recommended the aligned spline provisionally; that recommendation was withdrawn.',
    '<strong>Simulated regions.</strong> True wave dates are unknown in real data, so they were simulated. All sites in a province shared the same waves, but each site had its own lasting lag (SD 5 d), a further lag for each wave (SD 5 d), and its own wave heights and base level. Three sets were used: C1, asymmetric waves 60–200 d apart with lognormal noise; C2, real provincial test positivity for SARS-CoV-2 [4], shifted in time for each site; and C3, the waves of C1 multiplied by the site\'s own PMMoV series, which adds real measurement noise.',
    '<strong>True waves.</strong> A true wave rose and fell at least 1.5-fold and reached ≥10% of the highest level. Waves of 1.2- to 1.5-fold were neither rewarded nor penalized, because it is debatable whether they count. The other analyses of simulated waves on this site required a 2-fold rise and fall, so shares of waves found should not be compared between them.',
    `<strong>Methods tested.</strong> Automated agents (a small language model) each wrote and tuned one method: single-site smoothers, single-site rules for detecting waves, and methods that used up to eight neighbouring sites. Of 103 agents started, 81 finished: ${N.tested} methods, 16 robustness checks and 4 literature searches. The other 22 were stopped by an automated safety filter; the ideas left untested are listed under Limitations. All method scores were recalculated from the submitted code.`,
    '<strong>Screening.</strong> A method was kept only if its error was lower than that of a LOESS [1] retuned for SARS-CoV-2 (168-day window, 1.5-fold waves), both at the sites used for tuning and at sites the agents had not seen.',
    '<strong>Primary outcome.</strong> Wave timing error (GOSPA metric [3], cut-off 42 d) is the error in peak date of each detected wave plus 21 d for each missed or false wave, per true wave. The 95% intervals were obtained by bootstrap over provinces and sites (2,000 resamples).',
    '<strong>Criteria (pre-specified).</strong> A method qualified if, compared with the current method, (1) its error was ≥10% lower and the 95% CI of the ratio excluded 1; (2) its error was not higher when only waves of ≥2-fold were scored; (3) at least 80% of a site\'s lasting lag was retained in its peak dates; (4) it found at most 0.25 more false waves per year in series of pure noise; and (5) in real series, split-half error was not >10% worse and agreement with clinical peaks was not >5 percentage points worse. Criterion 3 protects the intended use: a method that copies its neighbours would erase the differences that a socioeconomic analysis looks for.',
    `<a href="${src}/PLAN.md">Plan and deviations</a> · <a href="${src}/README.md">Reproduction (README)</a>`))}
  ${section('sc-results', 'Accuracy by method', `Evaluation sites, new random numbers. Highlighted: met all five criteria. All methods that used neighbours and the five best single-site methods are shown; the data table lists all ${R.methods.length}.`, `
    ${text(
    `<strong>Single-site methods.</strong> ${N.single} of the ${N.kept} methods that passed screening used one site only. ${N.ten ? `${N.ten} reached` : 'None reached'} the required 10%. The best, which looks for sustained growth followed by sustained decline, reduced error by ${pct(1 - one.vsCurrent.est)} (ratio ${num(one.vsCurrent.est, 2)}, 95% CI ${range(one.vsCurrent.ci)}).`,
    `<strong>A shorter window or a lower threshold.</strong> Retuning the current LOESS for SARS-CoV-2 raised sensitivity from ${pct(cur.sens)} to ${pct(ret.sens)}, but false waves in pure noise rose from ${num(cur.falsePerYear, 2)} to ${num(ret.falsePerYear, 2)} per year. The two effects cancelled out (ratio ${num(ret.vsCurrent.est, 2)}, 95% CI ${range(ret.vsCurrent.ci)}). A single noisy series does not contain enough information to separate shallow waves from noise.`,
    `<strong>Methods that use neighbours.</strong> ${N.met.length} of ${N.near} met all criteria. Noise differs between sites whereas waves are shared, so pooling sites cancels noise and leaves the waves. The others failed at least one criterion, most often the preservation of the site's lag or the limit on false waves.`,
    `<strong>Best method.</strong> The aligned spline works in three steps. (1) The site and each neighbour are smoothed separately. (2) Each neighbour is moved in time, by up to 30 d, to where it correlates best with the site. (3) One penalized spline [2] is fitted to all samples together, with those of neighbours given at most half the weight of the site's own. Because neighbours are moved to the site's timing first, the site's own lag was retained in simulation (share ${num(B.lag, 2)}, 95% CI ${range(B.lagCi)}). A wave is a rise and fall of at least ${B.P}-fold.`)}
    ${table(COLS, shortRows(R))}
    <div id="sc-table-csv"></div>`)}
  ${section('sc-shared', 'Dependence on shared waves', 'Simulated sets C1 and C3. Solid vertical line: share that reproduces the closeness of real neighbours. Grey band: range compatible with its 95% CI.', `
    ${text('<strong>Purpose.</strong> The simulation assumed that all sites in a province have the same waves. If real sites do not, neighbours mislead. This check was added after the results above had been seen (post hoc).')}
    <div id="sc-shared-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Do real neighbours share waves?</strong> With the current method, which uses one site at a time, ${pct(O.found)} of waves at real sites had a wave at a given neighbour within 21 d, against ${pct(O.chance)} expected by chance: an excess of ${num(100 * O.excess, 0)} percentage points (95% CI ${num(100 * O.ci[0], 0)} to ${num(100 * O.ci[1], 0)}). In the simulated regions, the excess was ${num(100 * day0.near.excess, 0)} points. Real neighbours were thus less alike than simulated ones. The observed value corresponds to about ${pct(T.own)} of waves not being shared, and the lower confidence limit to about ${pct(T.worst)}.`,
    `<strong>Consequence.</strong> A site's own waves were then moved 45–100 d away from those of its region, for an increasing share of waves. The advantage of the aligned spline shrank from ${pct(1 - ratioAt(R, BEST, 0))} to about ${pct(1 - T.ratio)} at the observed closeness and ${pct(1 - T.ratioWorst)} at the lower limit. It disappeared when about one wave in four was not shared.`,
    `<strong>A more cautious alternative.</strong> The method that uses neighbours only where the site has few samples gained less at full sharing (${pct(1 - ratioAt(R, SPARSE, 0))}) but more at the observed closeness (${pct(1 - T.sparse)}) and at the lower limit (${pct(1 - T.sparseWorst)}), and was never worse than the current method. It did not meet all criteria, because ${S.rule[3] ? `it met only ${S.rule.filter(Boolean).length} of 5` : `it found ${num(S.falseMore, 2)} more false waves per year in pure noise (limit 0.25)`}.`)}
    <div id="sc-shared-csv"></div>`)}
  ${section('sc-real', 'Checks on observed series', '', text(
    `<strong>Repeatability.</strong> When each series was divided into two halves, the wave dates of the two halves differed less with the aligned spline (split-half error ${num(B.half)} d) than with the current method (${num(cur.half)} d; ratio ${num(B.halfRatio.est, 2)}, 95% CI ${range(B.halfRatio.ci)}). Repeatable dates are necessary but not sufficient: two halves can agree on the same wrong date.`,
    `<strong>Clinical peaks.</strong> Of ${B.clinical.n} pairs of site and provincial clinical peak, ${pct(B.clinical.hit)} had a wave within 42 d (${pct(B.clinical.chance)} by chance), against ${pct(cur.clinical.hit)} (${pct(cur.clinical.chance)}) with the current method. The difference in excess over chance was ${num(100 * B.clinical.more, 0)} percentage points (95% CI ${num(100 * B.clinical.ci[0], 0)} to ${num(100 * B.clinical.ci[1], 0)}), so no improvement was demonstrated. Test positivity for SARS-CoV-2 forms long plateaus whose peak date is poorly defined, which makes it a weak standard for any method.`,
    `<strong>Timing of single waves.</strong> For each observed wave, the distance between the site's date and that of its neighbours was compared under both methods. The aligned spline retained ${pct(B.keep.observed)} of that distance (95% CI ${pct(B.keep.ci[0])} to ${pct(B.keep.ci[1])}, n = ${B.keep.n} waves), as it did in simulation (${pct(B.keep.simulated)}). Part of the distance is noise that should be removed, but a real delay in a single wave is also reduced. This check and the next were post hoc.`,
    `<strong>Average timing of a site.</strong> A comparison of sites uses each site's average over several waves. Of the average distance from the neighbours, ${pct(B.keepSite.observed)} was retained in observed series (95% CI ${pct(B.keepSite.ci[0])} to ${pct(B.keepSite.ci[1])}, n = ${B.keepSite.n} sites) and ${pct(B.keepSite.simulated)} in simulation, where the true lag was retained almost completely. The interval is wide and does not exclude a substantial loss of real differences between sites.`))}
  ${section('sc-example', 'Worked example: one site, two methods', `SARS-CoV-2 at ${esc(E.site)}, ${E.dates.length} samples, ${E.neighbours.length} neighbouring sites. Dots: samples (zeros not drawn). Lines: trends. Diamonds: wave peaks.`, `
    <div id="sc-example-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Result.</strong> The current method found ${nWaves(E.current.waves.length)} waves and the aligned spline ${nWaves(E.aligned.waves.length)}. ${exampleText(E)}`,
    '<strong>Interpretation.</strong> The true waves at this site are unknown, so the example shows how the methods differ, not which is correct. It also shows a limit of the aligned spline: where its line departs from the samples, it follows the level of the neighbours. Its height is therefore not an estimate of the concentration at the site, and only its dates should be used. The result also depended strongly on the choice of neighbours: in the first version of this analysis, two of the eight neighbours were averages without a site name, one of them a copy of this site, and the aligned spline found eight waves.')}`)}
  ${section('sc-limits', 'Limitations', '', list('ul', [
    '<strong>Simulated truth.</strong> The evidence for lower error comes from simulation. Observed series confirmed better repeatability, but neighbouring sites shared fewer waves than simulated ones and agreement with clinical peaks did not improve.',
    '<strong>Shared provincial waves.</strong> Set C2 used the same provincial curve for every site of a province, which favours methods that use neighbours. Without C2, the error of the aligned spline was still ' + `${pct(1 - ratioAt(R, BEST, 0))} lower than that of the current method.`,
    '<strong>Data.</strong> Waves of the 2026-27 winter were too recent to be dated, and a new variant may produce waves of another shape. Some sites were single buildings or institutions rather than communities.',
    `<strong>Untested ideas.</strong> The safety filter stopped 14 method agents, so these approaches were not evaluated: splines with autocorrelated noise, growth-rate models, deconvolution of viral shedding, separate thresholds for rise and fall, segmented trends (dynamic programming), mixtures of waves (two versions), thresholds or confirmation based on the share of neighbours with a wave (two methods), alignment repeated for each wave, principal components, shape-invariant models, common-factor models and robust regional curves.`,
    '<strong>Missing checks and reviews.</strong> Four robustness checks (sampling interval, recovery of site lags, matching cut-off and sudden changes in level) and all four planned reviews of the simulation, scoring and decision rule were also stopped. A later review found no information leaking between simulated sites.',
    `<strong>Multiple comparisons.</strong> ${N.kept} methods were scored on the evaluation sites and the intervals were not adjusted. The advantage of the best may be slightly overestimated.`,
    '<strong>Dependence between sites.</strong> Methods that use neighbours make the results of nearby sites more alike. Sites can then no longer be treated as independent observations.',
  ]))}
  ${section('sc-recommend', 'Recommendations', '', list('ol', [
    `<strong>SARS-CoV-2 (updated ${REVIEW.date}).</strong> Waves should be dated with the REML spline (minimum log10 λ of 3, prominence of at least ${cur.P}-fold), not with the 196-day LOESS, as first recommended here. In the recommendations below, the spline takes the place of the current method.`,
    '<strong>Other viruses.</strong> Methods that use neighbours were not tested for influenza and RSV.',
    `<strong>Sensitivity analysis.</strong> The aligned spline (prominence of at least ${B.P}-fold) can be reported beside the current method. Waves found only with the help of neighbours should be marked as such.`,
    '<strong>Dates only.</strong> If the aligned spline is used, wave height should be taken from the site\'s own trend, because the aligned spline partly follows the level of its neighbours.',
    '<strong>Where not to use it.</strong> Sites without neighbours in the same province, and regions in which waves are not shared, should be analysed with the current method only.',
    '<strong>Socioeconomic analysis.</strong> The timing of a site should be averaged over several waves rather than read from one. Province should be included as a random effect or stratum, because neighbouring sites are no longer independent. An association found with the aligned spline should be accepted only if it is also present with the current method. In a separate check on this snapshot, a site that was early in one SARS-CoV-2 wave was not detectably more likely to be early in another (correlation 0.06, 95% CI −0.07 to 0.21), so lasting differences in timing between sites may be too small to analyse.',
    '<strong>Dashboard.</strong> No change is recommended.',
  ]))}
  ${section('sc-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  ${section('sc-glossary', 'Glossary', '', '<div id="sc-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot of ${date}.</p>`;
}

// Waves of one method without a partner within 42 d in the other, and the shift of those with one.
export function exampleText(E) {
  const d = (w) => Date.parse(w.peak) / 864e5, near = (w, L) => L.filter((v) => Math.abs(d(v) - d(w)) <= 42).sort((a, b) => Math.abs(d(a) - d(w)) - Math.abs(d(b) - d(w)))[0];
  const show = (w) => new Date(w.peak).toLocaleDateString('en-CA', { dateStyle: 'medium', timeZone: 'UTC' }), extra = E.aligned.waves.filter((w) => !near(w, E.current.waves)), lost = E.current.waves.filter((w) => !near(w, E.aligned.waves)), shifts = E.current.waves.map((w) => [w, near(w, E.aligned.waves)]).filter((p) => p[1]).map(([a, b]) => d(b) - d(a));
  return `${extra.length ? `The additional ${extra.length > 1 ? 'waves' : 'wave'} peaked on ${extra.map(show).join(' and ')}. ` : ''}${lost.length ? `The aligned spline did not detect ${nWaves(lost.length)} of the waves found by the current method (${lost.map(show).join('; ')}). ` : ''}Dates of the ${nWaves(shifts.length)} waves found by both differed by ${Math.min(...shifts.map(Math.abs))}–${Math.max(...shifts.map(Math.abs))} d. The aligned spline placed ${nWaves(shifts.filter((v) => v > 0).length)} of them later and ${nWaves(shifts.filter((v) => v < 0).length)} earlier than the site's own trend did.`;
}

export async function render(rootEl, R, entry) {
  rootEl.innerHTML = markup(R, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('sc-glossary-list'));
  dataTable($('sc-table-csv'), COLS, rows(R), { file: 'sars-cov-2-waves-methods' });
  dataTable($('sc-shared-csv'), [{ key: 'm', label: 'Method' }, { key: 'own', label: 'Waves not shared (%)' }, { key: 'ratio', label: 'Error relative to current method' }], sharedRows(R).map((d) => ({ ...d, ratio: d.ratio.toFixed(2) })), { file: 'sars-cov-2-waves-shared' });
  const narrow = $('sc-example-chart').clientWidth < 600;
  await Promise.all([embed($('sc-shared-chart'), sharedSpec(R)), embed($('sc-example-chart'), exampleSpec(R.example, narrow))]);
}
