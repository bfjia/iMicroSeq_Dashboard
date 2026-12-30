// Variant takeovers analysis, page part (analysis.html?a=variant-takeovers). Every number comes from
// public/analysis/variant-takeovers/results.json, written by analysis/variant-takeovers/run.mjs (method: README.md there).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { embed, dataTable } from './charts.js';
import { define, glossaryList, howTo } from './glossary.js';
import { num, pct, range, esc, section, text, table } from './analysis-wave-characteristics.js';

const INK = '#52514e', GREY = '#a8b3c4';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Canadian COVID-19 Genomics Network (CanCOGeN), VirusSeq Data Portal. Canadian SARS-CoV-2 genome sequences and metadata. Accessed 2026-12-26.',
  'Rambaut A, Holmes EC, O\u2019Toole \u00c1, et al. A dynamic nomenclature proposal for SARS-CoV-2 lineages to assist genomic epidemiology. Nat Microbiol. 2020;5(11):1403\u20131407.',
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631\u20133636.',
  'Cleveland WS, Devlin SJ. Locally weighted regression: an approach to regression analysis by local fitting. J Am Stat Assoc. 1988;83(403):596\u2013610.',
];

// Everyday names for the lineage groups that took over. Groups without one are shown as written in the data.
export const VARIANTS = {
  'B.1.1.7': 'Alpha', 'B.1.351': 'Beta', 'P.1': 'Gamma', 'B.1.617.2': 'Delta', 'B.1.429': 'Epsilon', 'B.1.525': 'Eta',
  'B.1.526': 'Iota', 'B.1.617.1-like': 'Kappa', 'C.37': 'Lambda', 'B.1.621': 'Mu', 'P.2': 'Zeta',
};
export const variantName = (g) => (VARIANTS[g] ? `${VARIANTS[g]} (${g})` : g);
const short = (g) => VARIANTS[g] || g;

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
export const byId = (R, id) => R.methods.find((m) => m.id === id);
export const points = (v) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(100 * v).toFixed(1)}`;
export const pointRange = (c) => `${points(c[0])} to ${points(c[1])}`;
const day = (t) => Date.parse(t) / 864e5;
export const dateText = (t) => new Date(day(t) * 864e5).toLocaleDateString('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });

// Lineage groups that took over in a province used by the analysis, earliest first. `in`: how many provinces.
export function groupOrder(R) {
  const at = new Map();
  for (const p of R.provinces.filter((q) => q.used)) for (const t of p.takeovers) at.set(t.group, Math.min(at.get(t.group) ?? Infinity, day(t.date)));
  return [...at].sort((a, b) => a[1] - b[1]).map(([g]) => g);
}
export const provincesWith = (R, g) => R.provinces.filter((p) => p.used && p.takeovers.some((t) => t.group === g)).length;
export const words = (n) => ['no', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] ?? String(n);
// Groups that took over almost everywhere, and those that took over in only a few provinces.
export const mainGroups = (R) => groupOrder(R).filter((g) => provincesWith(R, g) > R.counts.provinces / 2);
export const localGroups = (R) => groupOrder(R).filter((g) => provincesWith(R, g) <= R.counts.provinces / 2);
// One row per takeover, for the timeline and its data table.
export const takeoverRows = (R) => R.provinces.filter((p) => p.used).flatMap((p) => p.takeovers.map((t) => ({
  province: p.name, group: t.group, name: variantName(t.group), date: t.date, interpolated: t.fine, from: t.from,
})));
// Provinces that reached the minimum for the primary comparison, as a sentence fragment.
export const provinceList = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const MEASURES = [
  { key: 'hit', label: 'Takeover between neighbouring peaks', note: 'primary' },
  { key: 'shift', label: 'Same, peaks shifted in time', note: 'control' },
  { key: 'sw', label: 'Different dominant lineage at the two peaks', note: 'check' },
  { key: 'after120', label: 'A peak within 120 d of a takeover', note: 'post hoc' },
];
const MEASURE_COLS = [
  { key: 'measure', label: 'Measure' }, { key: 'n', label: 'Observations' }, { key: 'obs', label: 'Observed' }, { key: 'exp', label: 'Expected by chance' },
  { key: 'exc', label: 'Excess (points)' }, { key: 'ciP', label: '95% CI, provinces' }, { key: 'ciS', label: '95% CI, sites' }, { key: 'norm', label: 'Share of room above chance' },
];
export const measureRows = (R, id) => {
  const m = byId(R, id);
  return MEASURES.map(({ key, label, note }) => ({
    measure: `${label} (${note})`, n: String(m[key].n), obs: pct(m[key].observed), exp: pct(m[key].expected),
    exc: points(m[key].excess), ciP: pointRange(m[key].byProvince.ci), ciS: pointRange(m[key].ciSite), norm: num(m[key].norm, 2),
    cls: key === 'hit' ? 'analysis-pass' : '',
  }));
};

const LABEL_COLS = [
  { key: 'name', label: 'Dominant lineage at the peak' }, { key: 'reml', label: 'Waves, REML spline' }, { key: 'loess', label: 'Waves, 196-day LOESS' },
  { key: 'median', label: 'Median peak date' }, { key: 'span', label: 'First to last peak' }, { key: 'share', label: 'Median share of sequences' },
];
export function labelRows(R) {
  const [A, B] = [byId(R, 'reml'), byId(R, 'loess')];
  const find = (m, g) => m.labels.find((o) => o.group === g);
  const groups = [...new Set([...A.labels, ...B.labels].map((o) => o.group))];
  return groups.map((g) => ({ g, a: find(A, g), b: find(B, g) })).sort((x, y) => (y.a?.n ?? 0) + (y.b?.n ?? 0) - (x.a?.n ?? 0) - (x.b?.n ?? 0))
    .map(({ g, a, b }) => ({
      name: variantName(g), reml: String(a?.n ?? 0), loess: String(b?.n ?? 0),
      median: a ? dateText(a.median) : dateText(b.median), span: a ? `${a.range[0]} to ${a.range[1]}` : `${b.range[0]} to ${b.range[1]}`,
      share: pct(a ? a.share : b.share),
    }));
}

const TAKEOVER_COLS = [
  { key: 'name', label: 'Lineage group' }, { key: 'n', label: 'Site\u2013takeover pairs' },
  { key: 'rHit', label: 'Peak within 120 d, spline' }, { key: 'rChance', label: 'By chance, spline' }, { key: 'rLag', label: 'Median lag (d), spline' },
  { key: 'lHit', label: 'Peak within 120 d, LOESS' }, { key: 'lChance', label: 'By chance, LOESS' }, { key: 'lLag', label: 'Median lag (d), LOESS' },
];
export function takeoverEffectRows(R) {
  const [A, B] = [byId(R, 'reml'), byId(R, 'loess')];
  return A.byTakeover.map((o) => {
    const b = B.byTakeover.find((q) => q.group === o.group) || {};
    return {
      name: variantName(o.group), n: String(o.n), rHit: pct(o.hit), rChance: pct(o.chance), rLag: o.lag == null ? '\u2013' : num(o.lag, 0),
      lHit: pct(b.hit), lChance: pct(b.chance), lLag: b.lag == null ? '\u2013' : num(b.lag, 0),
      cls: o.hit > o.chance ? 'analysis-pass' : '',
    };
  });
}

const SENS_COLS = [
  { key: 'name', label: 'Variation' }, { key: 'note', label: 'What changed' }, { key: 'sites', label: 'Sites' },
  { key: 'reml', label: 'Excess, spline (points)' }, { key: 'loess', label: 'Excess, LOESS (points)' }, { key: 'diff', label: 'Difference, provinces (95% CI)' },
];
export const sensRows = (R) => R.sensitivity.map((s) => ({
  name: s.name, note: s.note, sites: String(s.sites), reml: points(s.reml.excess), loess: points(s.loess.excess),
  diff: s.byProvince.n > 1 ? `${points(s.byProvince.mean)} (${pointRange(s.byProvince.ci)})` : points(s.byProvince.mean),
  cls: s.name === 'Pre-specified rule' ? 'analysis-base' : '',
}));

const PROV_COLS = [
  { key: 'name', label: 'Province' }, { key: 'sites', label: 'Sites' }, { key: 'takeovers', label: 'Takeovers' },
  { key: 'rw', label: 'Waves, spline' }, { key: 'lw', label: 'Waves, LOESS' },
  { key: 'rx', label: 'Excess, spline (points)' }, { key: 'lx', label: 'Excess, LOESS (points)' },
];
export const provinceRows = (R) => R.byProvince.map((q) => ({
  name: q.name, sites: String(q.sites), takeovers: String(q.takeovers), rw: String(q.ways.reml.waves), lw: String(q.ways.loess.waves),
  rx: q.ways.reml.n ? points(q.ways.reml.excess) : '\u2013', lx: q.ways.loess.n ? points(q.ways.loess.excess) : '\u2013',
}));

// ─── Charts ──────────────────────────────────────────────────────────────────
const base = (height) => ({ width: 'container', height, autosize: { type: 'fit', contains: 'padding' } });
// More groups than palette colours: the colours repeat, so the mark's shape says which round it is.
const SHAPES = ['circle', 'square', 'triangle-up'];
const legend = { orient: 'bottom', labelLimit: 0, columns: 4 };
const colour = (R) => { const g = groupOrder(R); return { field: 'name', type: 'nominal', title: null, scale: { domain: g.map(variantName), range: g.map((_, i) => PALETTE[i % PALETTE.length]) }, legend }; };
const shape = (R) => { const g = groupOrder(R); return { field: 'name', type: 'nominal', title: null, scale: { domain: g.map(variantName), range: g.map((_, i) => SHAPES[Math.floor(i / PALETTE.length) % SHAPES.length]) }, legend }; };

export function timelineSpec(R) {
  const rows = takeoverRows(R), provinces = [...new Set(rows.map((d) => d.province))].sort();
  return {
    ...base(40 + 26 * provinces.length), description: 'Date on which each lineage group reached half of weekly clinical sequences, by province',
    data: { values: rows },
    layer: [
      { mark: { type: 'line', color: GREY, strokeWidth: 1, opacity: 0.6 }, encoding: { x: { field: 'date', type: 'temporal' }, y: { field: 'province', type: 'nominal' }, detail: { field: 'province' } } },
      {
        mark: { type: 'point', filled: true, size: 110, stroke: '#ffffff', strokeWidth: 1, opacity: 1 },
        encoding: {
          x: { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', axis: { title: null, format: '%b %Y', labelOverlap: true, tickCount: 8 } },
          y: { field: 'province', type: 'nominal', sort: provinces, axis: { title: null, labelLimit: 0 } },
          color: colour(R), shape: shape(R),
          tooltip: [{ field: 'province', title: 'Province' }, { field: 'name', title: 'Lineage group' }, { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', format: '%b %d, %Y', title: 'Reached 50%' }, { field: 'from', title: 'Share the week before', format: '.0%' }],
        },
      },
    ],
  };
}

const NAMES = { reml: 'REML spline', loess: '196-day LOESS' };
export const excessRows = (R) => MEASURES.flatMap(({ key, label, note }) => ['reml', 'loess'].map((id) => {
  const m = byId(R, id)[key];
  return { measure: `${label} (${note})`, method: NAMES[id], excess: 100 * m.byProvince.mean, lo: 100 * m.byProvince.ci[0], hi: 100 * m.byProvince.ci[1], n: m.byProvince.n };
}));
export function excessSpec(R) {
  const rows = excessRows(R), order = [...new Set(rows.map((d) => d.measure))];
  const y = { field: 'measure', type: 'nominal', sort: order, axis: { title: null, labelLimit: 0 }, scale: { padding: 0.4 } };
  const colr = { field: 'method', type: 'nominal', title: null, scale: { domain: Object.values(NAMES), range: [PALETTE[0], PALETTE[1]] }, legend: { orient: 'bottom', labelLimit: 0 } };
  const yOff = { field: 'method', type: 'nominal', scale: { domain: Object.values(NAMES) } };
  return {
    ...base(60 + 64 * order.length), description: 'Excess over chance of each measure, mean over provinces with 95% confidence intervals',
    data: { values: rows },
    layer: [
      { mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { x: { datum: 0, type: 'quantitative' } } },
      { mark: { type: 'rule', strokeWidth: 2 }, encoding: { y, yOffset: yOff, x: { field: 'lo', type: 'quantitative', title: 'Excess over chance (percentage points)' }, x2: { field: 'hi' }, color: colr } },
      {
        mark: { type: 'point', filled: true, size: 110, stroke: '#ffffff', strokeWidth: 1, opacity: 1 },
        encoding: {
          y, yOffset: yOff, x: { field: 'excess', type: 'quantitative' }, color: colr,
          tooltip: [{ field: 'measure', title: 'Measure' }, { field: 'method', title: 'Method' }, { field: 'excess', title: 'Excess (points)', format: '.1f' }, { field: 'lo', title: 'Lower 95%', format: '.1f' }, { field: 'hi', title: 'Upper 95%', format: '.1f' }, { field: 'n', title: 'Provinces' }],
        },
      },
    ],
  };
}

export function exampleSpec(E, narrow) {
  const names = [NAMES.reml, NAMES.loess];
  const color = { field: 'm', type: 'nominal', title: null, scale: { domain: names, range: [PALETTE[0], PALETTE[1]] }, legend: { orient: 'bottom', symbolType: 'stroke', symbolStrokeWidth: 3, labelLimit: 0 } };
  const x = { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', axis: { title: null, format: '%b %Y', labelOverlap: true, tickCount: narrow ? 4 : 8 } };
  const y = (field) => ({ field, type: 'quantitative', title: narrow ? 'Viral load, log scale' : `Viral load, ${E.unit}, log scale`, scale: { type: 'log' }, axis: { tickCount: 5 } });
  const dayFmt = { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', format: '%b %d, %Y' };
  const pair = [E.ways.reml, E.ways.loess];
  const marks = E.takeovers.map((t) => ({ date: t.date, name: short(t.group) }));
  return {
    ...base(430), description: `SARS-CoV-2 at ${E.site}: samples, two trends with their wave peaks, and the dates on which each lineage group took over in ${E.province}`,
    layer: [
      { data: { values: marks }, mark: { type: 'rule', color: INK, strokeDash: [3, 3], opacity: 0.7 }, encoding: { x, tooltip: [{ field: 'name', title: 'Took over' }, { ...dayFmt, title: 'Date' }] } },
      { data: { values: marks }, mark: { type: 'text', align: 'left', dx: 3, dy: -4, y: 'height', color: INK, fontSize: 10 }, encoding: { x, text: { field: 'name' } } },
      { data: { values: E.dates.map((date, i) => ({ date, v: E.y[i] })).filter((d) => d.v > 0) }, mark: { type: 'point', filled: true, size: 14, color: GREY, opacity: 0.6 }, encoding: { x, y: y('v'), tooltip: [{ ...dayFmt, title: 'Sample' }, { field: 'v', title: 'Viral load', format: '.3~g' }] } },
      { data: { values: pair.flatMap((p, k) => E.dates.map((date, i) => ({ date, v: p.trend[i], m: names[k] }))).filter((d) => d.v > 0) }, mark: { type: 'line', interpolate: 'monotone', strokeWidth: 2.5 }, encoding: { x, y: y('v'), color } },
      { data: { values: pair.flatMap((p, k) => p.waves.map((w) => ({ date: w.date, v: w.height, m: names[k], label: short(w.label) }))) }, mark: { type: 'point', shape: 'diamond', size: 150, filled: true, stroke: '#ffffff', strokeWidth: 1, opacity: 1 }, encoding: { x, y: y('v'), color, tooltip: [{ ...dayFmt, title: 'Peak' }, { field: 'm', title: 'Trend' }, { field: 'label', title: 'Dominant lineage' }] } },
    ],
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;

export function markup(R, entry) {
  const A = byId(R, 'reml'), B = byId(R, 'loess'), C = R.compare, N = R.counts, S = R.source, E = R.example;
  const date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/variant-takeovers`;
  const big = A.byTakeover.filter((o) => o.hit > o.chance + 0.1).map((o) => short(o.group));
  const weak = A.byTakeover.filter((o) => o.n >= 20 && o.hit < o.chance).map((o) => short(o.group));
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Wastewater snapshot ${date}; ${N.sites} sites in ${N.provinces} provinces, checked against ${N.takeovers} lineage takeovers dated from ${S.sequences.toLocaleString('en-CA')} clinical genomes.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('vt-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> The methods that date SARS-CoV-2 waves in wastewater have been compared with each other on simulated series, where the true waves are known because they were put there, and against clinical test positivity, whose peaks form long plateaus. Neither is an independent record of what the virus did.',
    '<strong>Objective.</strong> To use clinical genome sequencing as that independent record: to label each detected wave with the lineage dominant at its peak, and to test whether the dates on which one lineage replaced another fall between neighbouring waves more often than chance, with the REML spline now recommended for SARS-CoV-2 and with the 196-day LOESS it replaced.',
    `<strong>Methods.</strong> Weekly counts of clinical genomes by province and lineage group (${S.sequences.toLocaleString('en-CA')} sequences, ${S.from} to ${S.to}, no individual records) gave a takeover date for each group: the week its share of weekly sequences first reached ${pct(R.settings.high)} having been below ${pct(R.settings.low)}. Waves were detected at ${N.sites} sites with both methods. For every pair of neighbouring peaks, whether a takeover fell between them was compared with the chance of that happening for an interval of the same length placed at random in the same window. Provinces, not sites, were the unit of inference.`,
    `<strong>Results.</strong> ${N.takeovers} takeovers were dated between ${N.period[0]} and ${N.period[1]}; in no province did a later group take over before an earlier one. The spline found ${A.waves} waves (${A.perSite} per site) and the LOESS ${B.waves} (${B.perSite}); ${pct(A.majority)} and ${pct(B.majority)} of them fell in a week in which one lineage held a majority. A takeover lay between neighbouring peaks for ${pct(A.hit.observed)} of the spline's ${A.hit.n} intervals against ${pct(A.hit.expected)} expected (excess ${points(A.hit.excess)} points; province mean ${points(A.hit.byProvince.mean)}, 95% CI ${pointRange(A.hit.byProvince.ci)}), and for ${pct(B.hit.observed)} of the LOESS's ${B.hit.n} intervals against ${pct(B.hit.expected)} (excess ${points(B.hit.excess)}; province mean ${points(B.hit.byProvince.mean)}, ${pointRange(B.hit.byProvince.ci)}). The difference between the methods was ${points(C.hit.byProvince.mean)} points in favour of the spline (95% CI ${pointRange(C.hit.byProvince.ci)}; ${C.hit.byProvince.pos} of ${C.hit.byProvince.n} provinces, sign test P = ${num(C.hit.byProvince.p, 2)}).`,
    '<strong>Conclusions.</strong> Waves found by either method coincide with lineage replacement more often than chance, which is evidence that both detect real epidemiological events rather than noise. The marker does not separate the two methods: the extra waves the spline finds are neither confirmed nor contradicted by it. Nothing here argues for changing the method recommended for SARS-CoV-2, and the dashboard was not changed.')}
    <div class="hero-cards analysis-tiles">
      ${tile('Takeovers dated', String(N.takeovers), `in ${N.provinces} provinces between ${N.period[0]} and ${N.period[1]}, in the same order wherever they occurred.`)}
      ${tile('Waves separated by a takeover', pct(A.hit.observed), `of the spline's intervals between neighbouring peaks, against ${pct(A.hit.expected)} expected by chance.`)}
      ${tile('Excess over chance', `${points(A.hit.byProvince.mean)} points`, `for the spline (95% CI ${pointRange(A.hit.byProvince.ci)}) and ${points(B.hit.byProvince.mean)} (${pointRange(B.hit.byProvince.ci)}) for the LOESS.`)}
      ${tile('Difference between methods', `${points(C.hit.byProvince.mean)} points`, `95% CI ${pointRange(C.hit.byProvince.ci)}. No difference was demonstrated.`)}
    </div>`)}
  ${section('vt-why', 'Why clinical sequencing is a useful check', '', `${text('SARS-CoV-2 has repeatedly been displaced by a new variant that spread faster than the one before it. Public health laboratories sequence a sample of positive clinical specimens, so the share of sequences belonging to each lineage over time is a record of those replacements that owes nothing to wastewater.')}${list('ul', [
    '<strong>It is independent.</strong> The sequences come from people who were tested in a clinic or hospital. No wastewater measurement enters them, so agreement between the two is not built in.',
    '<strong>It marks events, not levels.</strong> How many genomes are sequenced depends on laboratory capacity, which changed greatly over the period. The share of each lineage does not, which is why only the dates of replacement are used here and never the number of sequences as a measure of how many people were infected.',
    '<strong>It is not a gold standard.</strong> A new wave does not require a new variant, and a new variant does not always cause a separate wave. This check can therefore support a method, but cannot convict one.',
  ])}`)}
  ${section('vt-takeovers', 'When each lineage took over', `Date on which a group first held ${pct(R.settings.high)} of the week's clinical sequences in that province, having been below ${pct(R.settings.low)}. Weeks with fewer than ${R.settings.minWeek} sequences were skipped.`, `
    <div id="vt-timeline-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Order.</strong> ${words(mainGroups(R).length)} groups took over in most provinces, always in the same order: ${mainGroups(R).map((g) => esc(short(g))).join(', ')}. Within a province no later group ever took over before an earlier one, and dates differ between provinces by days to weeks. ${words(localGroups(R).length)} further groups took over in ${localGroups(R).reduce((n, g) => Math.max(n, provincesWith(R, g)), 0)} provinces or fewer (${localGroups(R).map((g) => esc(short(g))).join(', ')}), mostly in spring 2021, when several lineages circulated together and none held a clear majority.`,
    `<strong>Coverage.</strong> ${S.rows.toLocaleString('en-CA')} province-week-group rows cover ${S.weeks} weeks. ${pct(S.otherShare)} of sequences carry no lineage group, nearly all of them from 2020 and early 2021, and ${S.unplaced.toLocaleString('en-CA')} have no province; both were left out. Prince Edward Island was excluded because only ${R.provinces.find((p) => p.name === 'Prince Edward Island').weeks} of its weeks reached ${R.settings.minWeek} sequences and its takeovers did not follow the national order.`,
    `<strong>End of the record.</strong> No takeover is dated after ${N.period[1]}. From then on the groups in the file no longer distinguish the lineages in circulation, almost all of which are descendants of JN.1, so the analysis ends there although the wastewater record runs to 2026.`)}
    <div id="vt-takeovers-csv"></div>`)}
  ${section('vt-methods', 'Methods', '', text(
    '<strong>Sequence data.</strong> Weekly counts of clinical SARS-CoV-2 genomes by province and lineage group, aggregated before this analysis from a private copy of the Canadian metadata [1]. The groups are the Pango lineage calls [2] as recorded in that file, each lineage taken together with the descendants that have no group of their own. The table holds counts only: no individual records, and no field besides province, week, lineage group and counts. Shares were recomputed from the counts, and each week was dated at its midpoint.',
    `<strong>Provinces.</strong> A province entered the analysis with at least ${R.settings.minWeeks} weeks of at least ${R.settings.minWeek} sequences and at least ${R.settings.minTakeovers} takeovers: ${N.provinces} of ${N.provincesAll}. Its variant-informative window runs from its first takeover to its last.`,
    `<strong>Wastewater.</strong> The snapshot of ${date} was used, one series per named site, with at least 60 sampling dates over at least 365 d. Waves were found as in the <a href="?a=wave-characteristics">earlier analyses</a>: a peak of the daily trend rising and falling at least 2-fold and reaching at least 10% of the highest point, at least 28 d from either end of the record and from any gap longer than 21 d. The two methods are the ones now recommended: the REML spline [3] for SARS-CoV-2 (${A.setting}) and the LOESS [4] still used for influenza and RSV (${B.setting}).`,
    '<strong>True waves.</strong> None were defined. The true waves behind observed series are unknown, so detected peaks were compared with the dates of takeovers, and no share of missed or false waves can be given.',
    `<strong>Windows.</strong> Each site's window is the longest stretch of days lying both inside its province's variant-informative window and in the part of its record where a peak can be dated. Windows under ${R.settings.minWindow} d were dropped. Of ${N.sitesAll} sites, ${N.sites} remained (${N.drop.noProvince} in provinces without takeovers, ${N.drop.shortWindow} with too short a window, ${N.drop.noWindow} with no long enough stretch); the median window was ${N.windowDays} d and the ${N.sites} windows held ${N.siteTakeovers} site-takeover pairs.`,
    '<strong>Primary measure.</strong> For each pair of neighbouring peaks, whether at least one takeover of that province lay strictly between them. The chance value is the share of all whole-day positions of an interval of the same length within the site\'s window that would contain a takeover; it is calculated exactly, not simulated, and so accounts for the fact that a method whose waves are far apart has longer intervals and a better chance of catching a takeover in each.',
    '<strong>Control and checks.</strong> Three further measures are reported. Shifting a site\'s whole set of peaks by every whole number of days, wrapped around inside the window, keeps their spacing but destroys their position relative to the takeovers. Asking instead whether the dominant lineage differs at the two ends of an interval removes any dependence on the takeover rule. Asking whether a peak follows a takeover within 120 d (also 90 and 180 d) tests the opposite direction: whether each replacement got its own wave.',
    '<strong>Ceiling.</strong> The difference between the observed and the expected share cannot exceed one minus the expected share. Where chance is already near 1, as it is for a method with few, widely spaced waves, no large excess is possible. The share of that remaining room which each method captured is therefore reported beside the plain difference. Neither scale is neutral.',
    `<strong>Uncertainty.</strong> Sites in one province share its epidemic and its takeover dates, so they are not independent observations. Each province with at least ${R.settings.minUnit} observations contributes one value, and the mean of those values is reported with a 95% confidence interval from Student's t; the two methods are compared by the paired differences between provinces, with a sign test. The ${C.hit.byProvince.n} provinces that qualified for the primary comparison were ${provinceList(C.hit.byProvince.provinces)}. A bootstrap over sites (${R.settings.boot.toLocaleString('en-CA')} resamples) is shown beside it and is narrower than the data warrant.`,
    `<a href="${src}/README.md">Methods and reproduction (README)</a> · <a href="${src}/lib.mjs">Code</a> · <a href="${src}/lineage-weekly.csv">Weekly counts used</a>`))}
  ${section('vt-labels', 'Which lineage was dominant at each wave', 'Every detected wave carries the lineage group with the largest share of clinical sequences in the week nearest its peak. Both methods are shown.', `
    ${table(LABEL_COLS, labelRows(R))}
    ${text(
    `<strong>Labels are clear.</strong> Every wave could be labelled, and for ${pct(A.majority)} of the spline's waves (${pct(B.majority)} of the LOESS's) the leading group held a majority of that week's sequences, not merely a plurality. The exceptions are in spring 2021, when Alpha, Gamma and the lineages before them circulated together.`,
    '<strong>A label is not a cause.</strong> Several waves share a label because one lineage stayed dominant for a long time. The BA.5 group was dominant from July 2022 to February 2023, a period that contained two separate waves at many sites: one in late summer and one in the winter. A label says which virus was circulating, not what started the wave.')}
    <div id="vt-labels-csv"></div>`)}
  ${section('vt-test', 'Do takeovers fall between neighbouring waves?', 'Mean over provinces with 95% confidence intervals. Positive means that takeovers fell between waves more often than chance.', `
    <div id="vt-excess-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Both methods beat chance.</strong> With the spline, ${pct(A.hit.observed)} of ${A.hit.n} intervals between neighbouring peaks contained a takeover against ${pct(A.hit.expected)} expected, an excess of ${points(A.hit.byProvince.mean)} points over provinces (95% CI ${pointRange(A.hit.byProvince.ci)}). With the LOESS, ${pct(B.hit.observed)} of ${B.hit.n} intervals against ${pct(B.hit.expected)}, an excess of ${points(B.hit.byProvince.mean)} points (${pointRange(B.hit.byProvince.ci)}). Both intervals exclude zero, so the agreement is not a coincidence of timing.`,
    `<strong>Neither method is better.</strong> The paired difference between provinces was ${points(C.hit.byProvince.mean)} points in favour of the spline (95% CI ${pointRange(C.hit.byProvince.ci)}), with ${C.hit.byProvince.pos} of ${C.hit.byProvince.n} provinces favouring it (sign test P = ${num(C.hit.byProvince.p, 2)}). On the other scale the order reverses: the LOESS captured ${num(B.hit.norm, 2)} of the room above chance and the spline ${num(A.hit.norm, 2)}, because the LOESS's intervals are nearly twice as long (median ${num(B.medianInterval, 0)} d against ${num(A.medianInterval, 0)} d) and already contain a takeover ${pct(B.hit.expected)} of the time by chance. The two scales disagree, so no difference is claimed.`,
    `<strong>The control agrees.</strong> Moving each site's peaks in time, which keeps their spacing, gave an excess of ${points(A.shift.byProvince.mean)} points for the spline and ${points(B.shift.byProvince.mean)} for the LOESS (difference ${points(C.shift.byProvince.mean)}, 95% CI ${pointRange(C.shift.byProvince.ci)}). Replacing the takeover dates with the labels themselves gave ${points(A.sw.byProvince.mean)} and ${points(B.sw.byProvince.mean)} points, so the result does not rest on the exact takeover rule.`)}
    ${table(MEASURE_COLS, measureRows(R, 'reml'))}
    <p class="panel-subtitle">REML spline (above) and 196-day LOESS (below).</p>
    ${table(MEASURE_COLS, measureRows(R, 'loess'))}`)}
  ${section('vt-after', 'Did each takeover produce a wave?', 'Post hoc. Share of site\u2013takeover pairs with a detected peak in the 120 days after the takeover, against the chance of a peak in any 120-day stretch of the same window.', `
    ${text(
    `<strong>Overall.</strong> The spline had a peak within 120 d of ${pct(A.after120.observed)} of ${A.after120.n} pairs (chance ${pct(A.after120.expected)}) and the LOESS of ${pct(B.after120.observed)} (chance ${pct(B.after120.expected)}). The excesses over provinces were ${points(A.after120.byProvince.mean)} and ${points(B.after120.byProvince.mean)} points, so the spline detects a wave after far more takeovers in absolute terms but gains no more over its own higher chance level. The result depends on the window: at 90 d the excesses are ${points(A.after90.byProvince.mean)} and ${points(B.after90.byProvince.mean)} points, at 180 d ${points(A.after180.byProvince.mean)} and ${points(B.after180.byProvince.mean)}.`,
    `<strong>Timing.</strong> Where a peak followed within 120 d, the median delay was ${num(A.lag, 0)} d with the spline (middle half ${A.lagRange[0]}\u2013${A.lagRange[1]} d) and ${num(B.lag, 0)} d with the LOESS (${B.lagRange[0]}\u2013${B.lagRange[1]} d). A takeover therefore usually fell partway up the new wave rather than before it began, which is expected: a lineage reaches half of sequences while the epidemic it causes is already growing.`,
    `<strong>It depends on the lineage.</strong> ${big.length ? `${big.join(' and ')} were followed by a wave far more often than chance.` : ''} ${weak.length ? `${weak.join(', ')} were not: fewer sites had a peak in the following four months than random placement would give.` : ''} Delta took over in early summer 2021 but the wave it caused peaked in the autumn, more than 120 d later. Lineage replacement does not reliably produce a wastewater wave within four months, which is a limit of this measure rather than a fault of either method.`)}
    ${table(TAKEOVER_COLS, takeoverEffectRows(R))}`)}
  ${section('vt-example', 'Worked example: one site, two methods', `SARS-CoV-2 at ${esc(E.site)}, ${E.city}. Window ${E.window[0]} to ${E.window[1]}; the figure is drawn from ${E.drawn[0]} to ${E.drawn[1]}, ${E.margin} days either side, and shows ${E.samples.toLocaleString('en-CA')} of the site's ${E.all.toLocaleString('en-CA')} samples. Dots: samples (zeros not drawn). Lines: trends, fitted to the whole record. Diamonds: wave peaks. Dashed lines: takeovers in ${esc(E.province)}.`, `
    <div id="vt-example-chart" class="analysis-chart"></div>
    ${text(
    `<strong>What it shows.</strong> Inside the window the spline found ${E.ways.reml.waves.length} waves and the LOESS ${E.ways.loess.waves.length}; ${E.ways.reml.waves.length === E.ways.loess.waves.length ? `the two trends agreed closely at this site, although over all ${N.sites} sites the spline found ${A.waves} waves and the LOESS ${B.waves}` : `the extra spline peaks fall where the LOESS holds a single broad rise`}. Each diamond carries the lineage dominant at that date. The true waves at this site are unknown, so the example shows where the takeovers fall relative to the peaks, not which method is right.`,
    `<strong>Dates outside the window.</strong> Both trends were fitted to the site's whole record and the figure is cut to ${E.margin} days either side of the window, but only peaks inside the window were counted, because takeovers can be dated only while clinical sequencing distinguished the lineages.`)}`)}
  ${section('vt-provinces', 'By province', 'Waves and excess over chance for each province. The primary comparison used only provinces with at least five intervals.', `
    ${table(PROV_COLS, provinceRows(R))}
    ${text(`Ontario holds ${R.byProvince.find((q) => q.name === 'Ontario').sites} of the ${N.sites} sites. Leaving it out changes the difference between the methods from ${points(R.sensitivity[0].byProvince.mean)} to ${points(R.sensitivity.find((s) => s.name === 'Ontario excluded').byProvince.mean)} points.`)}`)}
  ${section('vt-sensitivity', 'Sensitivity analyses', 'The primary measure under other reasonable choices. Highlighted: the pre-specified rule.', `
    ${table(SENS_COLS, sensRows(R))}
    ${text(`The direction is stable except when a takeover is defined as ${pct(0.75)} of weekly sequences rather than ${pct(R.settings.high)}, which leaves fewer and later takeovers and reverses the sign. Restricting the analysis to the Omicron era, when waves followed each other most closely, gives the largest difference in favour of the spline (${points(R.sensitivity.find((s) => s.name === 'Omicron era only').byProvince.mean)} points), but its interval still includes zero.`)}
    <div id="vt-sensitivity-csv"></div>`)}
  ${section('vt-limits', 'Limitations', '', list('ul', [
    '<strong>Sequencing volume, not infections.</strong> How many genomes were sequenced depended on laboratory capacity, so the data give shares only. They cannot give wave sizes or true peak dates, and nothing here tests whether a method dates a wave correctly \u2014 only whether its waves are separated by lineage replacements.',
    '<strong>Not a gold standard.</strong> Waves occur without a new variant, as in the BA.5 era, and both methods are penalized for separating two such waves even where the separation is right.',
    '<strong>A missing takeover does not make a wave false.</strong> Nor does a takeover prove a wave: it can arrive partway up one that had already begun.',
    `<strong>The ceiling.</strong> The LOESS finds about half as many waves, so chance alone puts a takeover in ${pct(B.hit.expected)} of its intervals and no large excess is arithmetically possible. The normalised scale corrects for this but then favours it for the same reason.`,
    `<strong>Few independent units.</strong> Ontario holds most of the sites, and only ${C.hit.byProvince.n} provinces had enough intervals for the primary comparison. The intervals are wide and the sign test has little power, so a real difference of a few points would not have been detected.`,
    `<strong>Coarse groups after early 2024.</strong> The lineage groups stop distinguishing circulating lineages once JN.1 and its descendants dominate, so the analysis covers ${N.period[0]} to ${N.period[1]} and not the three later years of wastewater data. A parent group can also cross ${pct(R.settings.high)} after one of its own children, as XBB.1 did in 2023; that reflects how the groups are drawn, not a returning lineage.`,
    `<strong>Thin coverage.</strong> Sequencing fell from 2025. Prince Edward Island was excluded, and Newfoundland and Labrador, New Brunswick and Quebec contribute one or two sites each. ${S.unplaced.toLocaleString('en-CA')} sequences have no province.`,
    '<strong>Post hoc choices.</strong> Only the takeover rule and the primary measure were fixed before the results were seen. The time-shift control, the measure of a wave after a takeover, the normalised scale and the breakdown by lineage were added afterwards.',
  ]))}
  ${section('vt-recommend', 'Recommendations', '', list('ol', [
    '<strong>No change to the method.</strong> This check supports both methods against chance and separates neither. It gives no reason to revisit the REML spline recommended for SARS-CoV-2, nor to return to the 196-day LOESS.',
    '<strong>Use the labels, not the test.</strong> The lineage dominant at each wave is well determined and worth showing beside a SARS-CoV-2 wave; the comparison between methods is not precise enough to act on.',
    '<strong>Do not read wave size from sequence counts.</strong> Any later use of this table should take dates and shares only.',
    '<strong>If repeated.</strong> Detailed lineage names would extend the record past early 2024, where the broad groups stop separating lineages, and would roughly double the period available. More provinces with several sites would matter more than more sites in Ontario.',
    '<strong>Dashboard.</strong> No change is recommended.',
  ]))}
  ${section('vt-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  ${section('vt-glossary', 'Glossary', '', '<div id="vt-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the wastewater snapshot of ${date} and weekly clinical sequence counts to ${S.to}.</p>`;
}

export async function render(rootEl, R, entry) {
  rootEl.innerHTML = markup(R, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('vt-glossary-list'));
  dataTable($('vt-takeovers-csv'), [
    { key: 'province', label: 'Province' }, { key: 'name', label: 'Lineage group' }, { key: 'date', label: 'Week reaching 50%' },
    { key: 'interpolated', label: 'Interpolated crossing' }, { key: 'from', label: 'Share the week before' },
  ], takeoverRows(R).map((d) => ({ ...d, from: pct(d.from) })), { file: 'variant-takeovers-dates' });
  dataTable($('vt-labels-csv'), LABEL_COLS, labelRows(R), { file: 'variant-takeovers-labels' });
  dataTable($('vt-sensitivity-csv'), SENS_COLS, sensRows(R), { file: 'variant-takeovers-sensitivity' });
  const narrow = $('vt-example-chart').clientWidth < 600;
  await Promise.all([
    embed($('vt-timeline-chart'), timelineSpec(R)),
    embed($('vt-excess-chart'), excessSpec(R)),
    embed($('vt-example-chart'), exampleSpec(R.example, narrow)),
  ]);
}
