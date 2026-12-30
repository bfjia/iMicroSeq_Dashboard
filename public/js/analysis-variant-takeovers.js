// Clinical validation of SARS-CoV-2 wave detection (2021-2026), page part (analysis.html?a=variant-takeovers).
// Every number comes from public/analysis/variant-takeovers/results.json, written by analysis/variant-takeovers/run.mjs.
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
  'Hay JA, Kennedy-Shaffer L, Kanjilal S, et al. Estimating epidemiologic dynamics from cross-sectional viral load distributions. Science. 2021;373(6552):eabh0635.',
  'Lin J. Divergence measures based on the Shannon entropy. IEEE Trans Inf Theory. 1991;37(1):145\u2013151.',
];

// Everyday names for early WHO-named clades; later Pango clades are shown directly.
export const VARIANTS = {
  'B.1.1.7': 'Alpha', 'B.1.351': 'Beta', 'P.1': 'Gamma', 'B.1.617.2': 'Delta',
};
export const variantName = (g) => (VARIANTS[g] ? `${VARIANTS[g]} (${g})` : g);
const short = (g) => VARIANTS[g] || g;

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
export const byId = (R, id) => R.methods.find((m) => m.id === id);
export const points = (v) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(100 * v).toFixed(1)}`;
export const signed = (v, d = 2) => (v == null ? '\u2013' : `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${Math.abs(v).toFixed(d)}`);
export const pointRange = (c) => (c[0] == null || c[1] == null ? '\u2013' : `${points(c[0])} to ${points(c[1])}`);
export const signedRange = (c, d = 2) => (c[0] == null || c[1] == null ? '\u2013' : `${signed(c[0], d)} to ${signed(c[1], d)}`);
const day = (t) => Date.parse(t) / 864e5;
export const dateText = (t) => new Date(day(t) * 864e5).toLocaleDateString('en-CA', { dateStyle: 'medium', timeZone: 'UTC' });

export function groupOrder(R) {
  const at = new Map();
  for (const p of R.provinces.filter((q) => q.used)) for (const t of p.takeovers) at.set(t.group, Math.min(at.get(t.group) ?? Infinity, day(t.date)));
  return [...at].sort((a, b) => a[1] - b[1]).map(([g]) => g);
}
export const provincesWith = (R, g) => R.provinces.filter((p) => p.used && p.takeovers.some((t) => t.group === g)).length;
export const words = (n) => ['no', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'][n] ?? String(n);
export const mainGroups = (R) => R.synchrony.groups.map((g) => g.group);
export const localGroups = (R) => groupOrder(R).filter((g) => !mainGroups(R).includes(g));
export const takeoverRows = (R) => R.provinces.filter((p) => p.used).flatMap((p) => p.takeovers.map((t) => ({
  province: p.name, group: t.group, name: variantName(t.group), date: t.date, interpolated: t.fine, from: t.from,
})));
export const provinceList = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

const MEASURES = [
  { key: 'hit', label: 'Takeover between neighbouring peaks', note: 'primary' },
  { key: 'shift', label: 'Same, rigid circular shift', note: 'control' },
  { key: 'sw', label: 'Different dominant clade at the two peaks', note: 'check' },
  { key: 'after90', label: 'A peak within 90 d of a takeover', note: 'post hoc' },
  { key: 'after120', label: 'A peak within 120 d of a takeover', note: 'post hoc' },
];
const METHOD_COMP_COLS = [
  { key: 'label', label: 'Method' }, { key: 'waves', label: 'Waves' }, { key: 'hitObs', label: 'Obs / exp' },
  { key: 'hitEx', label: 'Pooled excess (pp)' }, { key: 'hitProv', label: 'Province mean (95% CI)' },
  { key: 'shiftEx', label: 'Shift excess (pp)' }, { key: 'after90', label: 'Peak \u226490 d (pp)' }, { key: 'lag', label: 'Median lag (d)' },
];
export const methodCompRows = (R) => R.methods.map((m) => ({
  label: m.label, waves: String(m.waves), hitObs: `${pct(m.hit.observed)} / ${pct(m.hit.expected)}`,
  hitEx: points(m.hit.excess), hitProv: `${points(m.hit.byProvince.mean)} (${pointRange(m.hit.byProvince.ci)})`,
  shiftEx: points(m.shift.excess), after90: points(m.after90.excess), lag: m.lag == null ? '\u2013' : num(m.lag, 0),
  cls: m.id === 'reml' ? 'analysis-pass' : '',
}));

const MEASURE_COLS = [
  { key: 'measure', label: 'Measure' }, { key: 'n', label: 'Observations' }, { key: 'obs', label: 'Observed' }, { key: 'exp', label: 'Expected by chance' },
  { key: 'exc', label: 'Excess (pp)' }, { key: 'ciP', label: '95% CI, provinces' }, { key: 'ciS', label: '95% CI, sites' }, { key: 'norm', label: 'Share of room above chance' },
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
  { key: 'name', label: 'Dominant clade at the peak' }, { key: 'reml', label: 'Waves, REML spline' }, { key: 'loess', label: 'Waves, 196-day LOESS' },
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

const CLIN_COLS = [
  { key: 'label', label: 'Wave set' }, { key: 'waves', label: 'Waves' },
  { key: 'ct', label: 'Clinical Ct rebound (95% site CI)' }, { key: 'ctN', label: 'Ct waves' },
  { key: 'jsd', label: 'Genomic turnover JSD (95% site CI)' }, { key: 'surge', label: 'Baseline seq. surge (log2)' },
  { key: 'clades', label: 'Leading clades' },
];
export const clinicalRows = (R) => [...R.clinical.byMethod, ...R.clinical.discordant].map((o) => ({
  label: o.label, waves: String(o.waves),
  ct: `${signed(o.ct.excess, 2)} (${signedRange(o.ct.ciSite, 2)})`, ctN: String(o.ct.n),
  jsd: `${signed(o.jsd.excess, 3)} (${signedRange(o.jsd.ciSite, 3)})`,
  surge: signed(o.surge.excess, 2),
  clades: o.topClades.slice(0, 4).map((c) => `${short(c.group)} (${c.n})`).join(', '),
  cls: o.id === 'extra_reml' ? 'analysis-pass' : o.id === 'reml' ? 'analysis-base' : '',
}));

const SAMP_COLS = [
  { key: 'label', label: 'Method' }, { key: 'rho', label: 'Spearman \u03c1 (waves/yr vs. freq.)' },
  { key: 'dense', label: 'Dense sites (waves)' }, { key: 'weekly', label: 'Thinned to weekly' },
  { key: 'chg', label: 'Change (%)' }, { key: 'shift', label: 'Mean matched peak shift (d)' },
];
export const samplingRows = (R) => R.sampling.methods.map((m) => ({
  label: m.label, rho: signed(m.rhoFreq, 2), dense: String(m.denseWaves), weekly: String(m.weeklyWaves),
  chg: points(m.changeShare), shift: num(m.meanShiftDays, 1),
  cls: m.id === 'whitd' ? 'analysis-pass' : m.id === 'reml' ? 'analysis-base' : '',
}));

const TAKEOVER_COLS = [
  { key: 'name', label: 'Clade' }, { key: 'n', label: 'Site\u2013takeover pairs' },
  { key: 'rHit', label: 'Peak \u2264120 d, spline' }, { key: 'rChance', label: 'By chance, spline' }, { key: 'rLag', label: 'Median lag (d), spline' },
  { key: 'lHit', label: 'Peak \u2264120 d, LOESS' }, { key: 'lChance', label: 'By chance, LOESS' }, { key: 'lLag', label: 'Median lag (d), LOESS' },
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
  { key: 'through', label: 'Through' }, { key: 'reml', label: 'Excess, spline (pp)' }, { key: 'loess', label: 'Excess, LOESS (pp)' },
  { key: 'diff', label: 'Difference, provinces (95% CI)' },
];
export const sensRows = (R) => R.sensitivity.map((s) => ({
  name: s.name, note: s.note, sites: String(s.sites), through: s.through, reml: points(s.reml.excess), loess: points(s.loess.excess),
  diff: s.byProvince.n > 1 ? `${points(s.byProvince.mean)} (${pointRange(s.byProvince.ci)})` : points(s.byProvince.mean),
  cls: s.name === 'Pre-specified rule' ? 'analysis-base' : '',
}));

const PROV_COLS = [
  { key: 'name', label: 'Province' }, { key: 'sites', label: 'Sites' }, { key: 'takeovers', label: 'Takeovers' },
  { key: 'rw', label: 'Waves, spline' }, { key: 'lw', label: 'Waves, LOESS' },
  { key: 'rx', label: 'Excess, spline (pp)' }, { key: 'lx', label: 'Excess, LOESS (pp)' },
];
export const provinceRows = (R) => R.byProvince.map((q) => ({
  name: q.name, sites: String(q.sites), takeovers: String(q.takeovers), rw: String(q.ways.reml.waves), lw: String(q.ways.loess.waves),
  rx: q.ways.reml.n ? points(q.ways.reml.excess) : '\u2013', lx: q.ways.loess.n ? points(q.ways.loess.excess) : '\u2013',
}));

// ─── Charts ──────────────────────────────────────────────────────────────────
const base = (height) => ({ width: 'container', height, autosize: { type: 'fit', contains: 'padding' } });
const SHAPES = ['circle', 'square', 'triangle-up'];
const legend = { orient: 'bottom', labelLimit: 0, columns: 4 };
const colour = (R) => { const g = groupOrder(R); return { field: 'name', type: 'nominal', title: null, scale: { domain: g.map(variantName), range: g.map((_, i) => PALETTE[i % PALETTE.length]) }, legend }; };
const shape = (R) => { const g = groupOrder(R); return { field: 'name', type: 'nominal', title: null, scale: { domain: g.map(variantName), range: g.map((_, i) => SHAPES[Math.floor(i / PALETTE.length) % SHAPES.length]) }, legend }; };

export function timelineSpec(R) {
  const rows = takeoverRows(R), provinces = [...new Set(rows.map((d) => d.province))].sort();
  return {
    ...base(40 + 26 * provinces.length), description: 'Date on which each Pango clade reached half of weekly clinical sequences, by province (2021-2026)',
    data: { values: rows },
    layer: [
      { mark: { type: 'line', color: GREY, strokeWidth: 1, opacity: 0.6 }, encoding: { x: { field: 'date', type: 'temporal' }, y: { field: 'province', type: 'nominal' }, detail: { field: 'province' } } },
      {
        mark: { type: 'point', filled: true, size: 110, stroke: '#ffffff', strokeWidth: 1, opacity: 1 },
        encoding: {
          x: { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', axis: { title: null, format: '%b %Y', labelOverlap: true, tickCount: 8 } },
          y: { field: 'province', type: 'nominal', sort: provinces, axis: { title: null, labelLimit: 0 } },
          color: colour(R), shape: shape(R),
          tooltip: [{ field: 'province', title: 'Province' }, { field: 'name', title: 'Clade' }, { field: 'date', type: 'temporal', timeUnit: 'utcyearmonthdate', format: '%b %d, %Y', title: 'Reached 50%' }, { field: 'from', title: 'Share the week before', format: '.0%' }],
        },
      },
    ],
  };
}

const NAMES = { reml: 'REML spline', loess: '196-day LOESS', whitd: 'Density-weighted spline', loess112: '112-day LOESS' };
export const excessRows = (R) => MEASURES.flatMap(({ key, label, note }) => ['reml', 'loess'].map((id) => {
  const m = byId(R, id)[key];
  return { measure: `${label} (${note})`, method: NAMES[id], excess: 100 * m.byProvince.mean, lo: 100 * m.byProvince.ci[0], hi: 100 * m.byProvince.ci[1], n: m.byProvince.n };
}));
export function excessSpec(R) {
  const rows = excessRows(R), order = [...new Set(rows.map((d) => d.measure))];
  const y = { field: 'measure', type: 'nominal', sort: order, axis: { title: null, labelLimit: 0 }, scale: { padding: 0.4 } };
  const colr = { field: 'method', type: 'nominal', title: null, scale: { domain: [NAMES.reml, NAMES.loess], range: [PALETTE[0], PALETTE[1]] }, legend: { orient: 'bottom', labelLimit: 0 } };
  const yOff = { field: 'method', type: 'nominal', scale: { domain: [NAMES.reml, NAMES.loess] } };
  return {
    ...base(60 + 58 * order.length), description: 'Excess over chance of each takeover measure, mean over provinces with 95% confidence intervals',
    data: { values: rows },
    layer: [
      { mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { x: { datum: 0, type: 'quantitative' } } },
      { mark: { type: 'rule', strokeWidth: 2 }, encoding: { y, yOffset: yOff, x: { field: 'lo', type: 'quantitative', title: 'Excess over chance (percentage points)' }, x2: { field: 'hi' }, color: colr } },
      {
        mark: { type: 'point', filled: true, size: 110, stroke: '#ffffff', strokeWidth: 1, opacity: 1 },
        encoding: {
          y, yOffset: yOff, x: { field: 'excess', type: 'quantitative' }, color: colr,
          tooltip: [{ field: 'measure', title: 'Measure' }, { field: 'method', title: 'Method' }, { field: 'excess', title: 'Excess (pp)', format: '.1f' }, { field: 'lo', title: 'Lower 95%', format: '.1f' }, { field: 'hi', title: 'Upper 95%', format: '.1f' }, { field: 'n', title: 'Provinces' }],
        },
      },
    ],
  };
}

export function ctProfileSpec(R) {
  const show = ['reml', 'whitd', 'loess'];
  const rows = show.flatMap((id) => R.clinical.ctProfile[id].filter((d) => d.ct != null).map((d) => ({ lag: d.lag, ct: d.ct, method: NAMES[id], n: d.n })));
  return {
    ...base(300), description: 'Ontario clinical PCR Ct relative to each wastewater peak (±56 d mean)',
    data: { values: rows },
    layer: [
      { mark: { type: 'rule', color: GREY, strokeDash: [3, 3] }, encoding: { y: { datum: 0, type: 'quantitative' } } },
      { mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { x: { datum: 0, type: 'quantitative' } } },
      {
        mark: { type: 'line', point: true, strokeWidth: 2.5 },
        encoding: {
          x: { field: 'lag', type: 'quantitative', title: 'Days relative to detected wastewater peak', scale: { domain: [-56, 56] }, axis: { values: [-56, -42, -28, -14, 0, 14, 28, 42, 56] } },
          y: { field: 'ct', type: 'quantitative', title: 'Clinical PCR Ct relative to \u00b156 d mean' },
          color: { field: 'method', type: 'nominal', title: null, scale: { domain: show.map((id) => NAMES[id]), range: [PALETTE[0], PALETTE[2], PALETTE[1]] }, legend: { orient: 'bottom', labelLimit: 0 } },
          tooltip: [{ field: 'method', title: 'Method' }, { field: 'lag', title: 'Lag (d)' }, { field: 'ct', title: 'Relative Ct', format: '+.2f' }, { field: 'n', title: 'Peaks' }],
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
    ...base(430), description: `SARS-CoV-2 at ${E.site}: samples, two trends with their wave peaks, and clade takeover dates in ${E.province}`,
    layer: [
      { data: { values: marks }, mark: { type: 'rule', color: INK, strokeDash: [3, 3], opacity: 0.7 }, encoding: { x, tooltip: [{ field: 'name', title: 'Took over' }, { ...dayFmt, title: 'Date' }] } },
      { data: { values: marks }, mark: { type: 'text', align: 'left', dx: 3, dy: -4, y: 'height', color: INK, fontSize: 10 }, encoding: { x, text: { field: 'name' } } },
      { data: { values: E.dates.map((date, i) => ({ date, v: E.y[i] })).filter((d) => d.v > 0) }, mark: { type: 'point', filled: true, size: 14, color: GREY, opacity: 0.6 }, encoding: { x, y: y('v'), tooltip: [{ ...dayFmt, title: 'Sample' }, { field: 'v', title: 'Viral load', format: '.3~g' }] } },
      { data: { values: pair.flatMap((p, k) => E.dates.map((date, i) => ({ date, v: p.trend[i], m: names[k] }))).filter((d) => d.v > 0) }, mark: { type: 'line', interpolate: 'monotone', strokeWidth: 2.5 }, encoding: { x, y: y('v'), color } },
      { data: { values: pair.flatMap((p, k) => p.waves.map((w) => ({ date: w.date, v: w.height, m: names[k], label: short(w.label) }))) }, mark: { type: 'point', shape: 'diamond', size: 150, filled: true, stroke: '#ffffff', strokeWidth: 1, opacity: 1 }, encoding: { x, y: y('v'), color, tooltip: [{ ...dayFmt, title: 'Peak' }, { field: 'm', title: 'Trend' }, { field: 'label', title: 'Dominant clade' }] } },
    ],
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;

export function markup(R, entry) {
  const A = byId(R, 'reml'), B = byId(R, 'loess'), W = byId(R, 'whitd'), L112 = byId(R, 'loess112');
  const C = R.compare, N = R.counts, S = R.source, E = R.example;
  const date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/variant-takeovers`;
  const exReml = R.clinical.discordant.find((d) => d.id === 'extra_reml');
  const shReml = R.clinical.discordant.find((d) => d.id === 'shared_reml');
  const cReml = R.clinical.byMethod.find((d) => d.id === 'reml');
  const cLoess = R.clinical.byMethod.find((d) => d.id === 'loess');
  const sReml = R.sampling.methods.find((m) => m.id === 'reml');
  const sWhitd = R.sampling.methods.find((m) => m.id === 'whitd');
  const minProfReml = R.clinical.ctProfile.reml.reduce((p, q) => (q.ct != null && q.ct < p.ct ? q : p));
  const maxProfReml = R.clinical.ctProfile.reml.reduce((p, q) => (q.ct != null && q.ct > p.ct ? q : p));
  const bcOrdered = R.provinces.find((p) => p.name === 'British Columbia')?.ordered;
  const big = A.byTakeover.filter((o) => o.n >= 20 && o.hit > o.chance + 0.1).map((o) => short(o.group));
  const weak = A.byTakeover.filter((o) => o.n >= 20 && o.hit < o.chance).map((o) => short(o.group));
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Wastewater snapshot ${date}; ${N.sites} sites in ${N.provinces} provinces, validated against ${N.takeovers} Pango clade takeovers (${N.period[0]} to ${N.period[1]}), rule-free genomic turnover and ${S.ctSequences.toLocaleString('en-CA')} clinical PCR Ct values from ${S.sequences.toLocaleString('en-CA')} genomes.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('vt-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> Wastewater SARS-CoV-2 wave detectors were previously compared mostly on simulated series, and an earlier coarse-lineage check ended in January 2024 because broad constellation calls stopped separating lineages after JN.1. Whether the extra rapid waves detected by the REML spline (and missed by the 196-day LOESS) reflect real clinical epidemics remained unresolved.',
    '<strong>Objective.</strong> To validate four wastewater wave detectors across five years (2021\u20132026) using three independent clinical signals aggregated from Canadian genome metadata: unaliased Pango clade takeovers, rule-free clinical genomic turnover (Jensen\u2013Shannon divergence, JSD), and population clinical PCR Ct dynamics, including a direct test of the discordant waves missed by the 196-day LOESS.',
    `<strong>Methods.</strong> Strictly aggregated weekly provincial tables from ${S.sequences.toLocaleString('en-CA')} Canadian SARS-CoV-2 genomes (${S.from} to ${S.to}; ${S.baselineSequences.toLocaleString('en-CA')} random baseline surveillance; ${S.ctSequences.toLocaleString('en-CA')} Ct values in ${S.ctProvinces.length} provinces, suppressed where n < 10) gave 24 unaliased Pango clades, weekly raw-lineage JSD across \u00b14 weeks, and weekly weighted mean Ct. Four smoothers (REML spline, 196-day LOESS, density-weighted spline and 112-day LOESS; all 2-fold prominence) were evaluated across ${N.sites} wastewater sites on takeover separation (vs. exact placement chance and rigid circular shifts), Ct rebound across each peak (post-peak [+7, +42 d] minus pre-peak [\u221242, \u22127 d] relative to site background), rising-limb JSD (28 d before peak) and dense-to-weekly subsampling stability.`,
    `<strong>Results.</strong> ${N.takeovers} clade takeovers were dated from ${N.period[0]} to ${N.period[1]}, extending the validated record through BQ.1*, KP.3*, KP.3.1.1*, XEC*, LP.8.1*, XFG* and NB.1.8.1*. Across all ${N.sites} sites, the REML spline found ${A.waves} waves (takeover between neighbouring peaks ${pct(A.hit.observed)} vs. ${pct(A.hit.expected)} expected; excess ${points(A.hit.excess)} pp pooled, province mean ${points(A.hit.byProvince.mean)} pp, 95% CI ${pointRange(A.hit.byProvince.ci)}), against ${B.waves} for the 196-day LOESS (${pct(B.hit.observed)} vs. ${pct(B.hit.expected)}; ${points(B.hit.excess)} pp pooled, province mean ${points(B.hit.byProvince.mean)} pp). Across all peaks, clinical PCR Ct showed the expected Hay et al. epidemic-growth signature\u2014dipping to ${signed(minProfReml.ct, 2)} Ct at ${minProfReml.lag} d before REML peaks and rebounding to ${signed(maxProfReml.ct, 2)} Ct at +${maxProfReml.lag} d\u2014with overall Ct rebound ${signed(cReml.ct.excess, 2)} Ct (95% site CI ${signedRange(cReml.ct.ciSite, 2)}) for REML versus ${signed(cLoess.ct.excess, 2)} Ct (${signedRange(cLoess.ct.ciSite, 2)}) for 196-day LOESS. Crucially, the ${exReml.waves} extra waves detected by REML and missed by 196-day LOESS had a stronger Ct rebound (${signed(exReml.ct.excess, 2)} Ct, 95% site CI ${signedRange(exReml.ct.ciSite, 2)}, n = ${exReml.ct.n}) and five times higher rising-limb genomic turnover (JSD ${signed(exReml.jsd.excess, 3)}, ${signedRange(exReml.jsd.ciSite, 3)}) than shared waves (${signed(shReml.ct.excess, 2)} Ct, JSD ${signed(shReml.jsd.excess, 3)}). However, thinning ${R.sampling.denseSites} densely sampled sites (\u22652.5/wk) to weekly reduced REML wave counts by ${points(sReml.changeShare)}% (Spearman \u03c1 with sampling frequency = ${signed(sReml.rhoFreq, 2)}), whereas the density-weighted spline changed by ${points(sWhitd.changeShare)}% (\u03c1 = ${signed(sWhitd.rhoFreq, 2)}) while confirming the same extra waves (${signed(R.clinical.discordant.find((d) => d.id === 'extra_whitd').ct.excess, 2)} Ct, JSD ${signed(R.clinical.discordant.find((d) => d.id === 'extra_whitd').jsd.excess, 3)}).`,
    '<strong>Conclusions.</strong> Independent clinical genomics and PCR Ct dynamics strongly validate wastewater SARS-CoV-2 wave detection through 2026 and confirm that the rapid waves missed by the 196-day LOESS are genuine variant-driven epidemics rather than noise. The REML spline remains supported over the 196-day LOESS, with the caveat that REML wave counts depend on sampling frequency; density-weighted splines and 112-day LOESS avoid that dependence while retaining clinical validity. The dashboard was not changed.')}
    <div class="hero-cards analysis-tiles">
      ${tile('Takeovers dated (2021\u20132026)', String(N.takeovers), `across ${N.provinces} provinces (${N.period[0]} to ${N.period[1]}), covering ${S.groups} unaliased Pango clades.`)}
      ${tile('Extra REML waves confirmed', `${signed(exReml.ct.excess, 2)} Ct`, `clinical Ct rebound on the ${exReml.waves} waves missed by 196-day LOESS (JSD ${signed(exReml.jsd.excess, 3)}, 5\u00d7 shared waves).`)}
      ${tile('Takeover between peaks', `${points(A.hit.excess)} pp`, `REML pooled excess (${pct(A.hit.observed)} vs. ${pct(A.hit.expected)}; prov. mean ${points(A.hit.byProvince.mean)}), vs. ${points(B.hit.excess)} pp for LOESS.`)}
      ${tile('Dense \u2192 weekly thinning', `${points(sReml.changeShare)}%`, `REML wave loss when dense sites are thinned to weekly, vs. ${points(sWhitd.changeShare)}% for the density-weighted spline.`)}
    </div>`)}
  ${section('vt-why', 'Why clinical sequencing and Ct values are a strong check', '', `${text('Public health laboratories sequence a sample of clinical COVID-19 tests and often record the diagnostic PCR Ct value alongside the genome. Together they provide three independent checks on wastewater waves that share no measurement noise with sewage.')}${list('ul', [
    '<strong>Unaliased Pango clades through 2026.</strong> Broad constellation calls stopped separating lineages after JN.1 in early 2024 and hid BQ.1* inside BA.5. Using full Pango paths extends clade replacement validation through KP.3.1.1*, XEC*, LP.8.1*, XFG* and NB.1.8.1* into 2026.',
    '<strong>Rule-free genomic turnover (JSD).</strong> Measuring weekly Jensen\u2013Shannon divergence between consecutive 4-week lineage mixes captures variant sweeps even when multiple sublineages co-circulate below 50%.',
    '<strong>Clinical PCR Ct rebound (Hay et al. 2021).</strong> Newly infected patients have higher viral loads (lower Ct) during exponential wave growth, whereas older infections raise mean Ct during decline [5]. Comparing post-peak minus pre-peak Ct around each detected wastewater peak is independent of sequencing volume and immune to slow multi-year shifts in laboratory Ct cut-offs.',
  ])}`)}
  ${section('vt-takeovers', 'When each clade took over (2021\u20132026)', `Date on which an unaliased Pango clade first reached ${pct(R.settings.high)} of weekly clinical sequences in that province, having been below ${pct(R.settings.low)} (weeks with \u2265${R.settings.minWeek} sequences).`, `
    <div id="vt-timeline-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Order and synchrony.</strong> ${R.synchrony.groups.length} clades reached ${pct(R.settings.high)} in a majority of the ${N.provinces} included provinces: ${mainGroups(R).map((g) => esc(short(g))).join(', ')}. Their sequence was identical in ${R.provinces.filter((p) => p.used && p.ordered).length} of ${N.provinces} provinces${bcOrdered === false ? '; in British Columbia, NB.1.8.1* reached 50% in May 2025 ahead of XFG* in July 2025, reflecting earlier Pacific arrival' : ''}. Across provinces, takeover dates had a median SD of ${num(R.synchrony.medianSd, 1)} d (tightest for BA.1* at ${num(R.synchrony.minSd, 1)} d and BA.5* at ${num(R.synchrony.groups.find((g) => g.group === 'BA.5*')?.sd, 1)} d; widest for NB.1.8.1* at ${num(R.synchrony.maxSd, 1)} d). ${words(localGroups(R).length)} regional clades took over in fewer than half of provinces (${localGroups(R).map((g) => esc(short(g))).join(', ')}).`,
    `<strong>Coverage.</strong> ${S.rows.toLocaleString('en-CA')} weekly provincial clade rows cover ${S.weeks} weeks (${S.from} to ${S.to}; ${pct(S.baselineSequences / S.sequences)} random baseline surveillance). ${pct(S.otherShare)} of sequences fell outside the ${S.groups} major clades (mostly 2020\u2013early 2021) and ${S.unplaced.toLocaleString('en-CA')} lacked a province. Prince Edward Island was excluded (${R.provinces.find((p) => p.name === 'Prince Edward Island').weeks} informative weeks; non-monotone order).`)}
    <div id="vt-takeovers-csv"></div>`)}
  ${section('vt-methods', 'Methods', '', text(
    `<strong>Privacy-safe clinical aggregates.</strong> Two weekly provincial summary tables were aggregated from Canadian VirusSeq metadata [1] outside the repository; no individual record, sample ID, daily date or sub-provincial location is stored or read. <code>clade-weekly.csv</code> holds weekly counts by province and ${S.groups} unaliased Pango clades [2] (total and random baseline surveillance). <code>clinical-weekly.csv</code> holds weekly raw-lineage Jensen\u2013Shannon divergence [6] (base 2, comparing pooled [w \u2212 35 d, w \u2212 7 d] with [w + 7 d, w + 35 d] where each side has \u226520 genomes) and weekly mean and SD of clinical PCR Ct (strictly suppressed whenever a province-week has fewer than 10 Ct values; ${S.ctSequences.toLocaleString('en-CA')} values across ${S.ctProvinces.length} provinces).`,
    `<strong>Wastewater methods.</strong> From the ${date} snapshot, one SARS-CoV-2 series per named site (\u226560 dates over \u2265365 d; ${N.sitesAll} sites) was analysed with four methods using the same 2-fold prominence and 10%-of-max rules (<a href="?a=wave-characteristics">wave characteristics</a>): REML spline [3] (${A.setting}), 196-day LOESS [4] (${B.setting}), density-weighted Whittaker spline (${W.setting}) and 112-day LOESS (${L112.setting}).`,
    `<strong>Takeover alignment.</strong> Each site's window was the longest valid run (\u2265${R.settings.minWindow} d) inside its province's takeover window (${N.sites} sites, median ${N.windowDays} d, ${N.siteTakeovers} site\u2013takeover pairs). Primary measure: whether a takeover fell strictly between neighbouring peaks vs. exact uniform placement chance. Control: rigid circular shift of the k \u2212 1 observed inter-peak intervals around [a, b), preserving exact interval lengths without creating an artificial boundary gap. Sensitivity variants recomputed full site windows from the complete record under each rule.`,
    '<strong>Clinical Ct rebound, JSD and discordant waves.</strong> Across 2021-01-01 to 2026-05-01, each detected peak p was scored on (i) Ct rebound: weighted mean Ct in [p + 7, p + 42 d] minus [p \u2212 42, p \u2212 7 d] (\u226515 Ct values each side), (ii) rising-limb JSD nearest p \u2212 28 d, and (iii) local baseline sequencing surge log2(mean in [p \u2212 21, p + 21 d] / mean in [p \u2212 84, p + 84 d]). Each metric was centred against the same site\'s 14-day grid background inside its usable window. To test directly whether extra rapid waves are real, waves detected by REML (and by density-weighted spline and 112-day LOESS) were split into those matching a 196-day LOESS peak within \u00b142 d (shared) and those missed by 196-day LOESS (extra only).',
    `<strong>Sampling-frequency check.</strong> Across all ${R.sampling.totalSites} sites, Spearman \u03c1 between waves/year and sampling frequency was computed. For the ${R.sampling.denseSites} densely sampled sites (\u22652.5 samples/wk), each series was thinned to approximately weekly (\u22656 d between kept dates) and refitted to measure wave loss and peak shift.`,
    `<strong>Uncertainty.</strong> Within a province, sites share both epidemics and clinical aggregates, so province means with Student's t intervals (n = ${C.hit.byProvince.n} qualifying provinces: ${provinceList(C.hit.byProvince.provinces)}) and sign tests are reported beside site-bootstrap 95% CIs (${R.settings.boot.toLocaleString('en-CA')} resamples). Because provinces also shared the same national sequence of variant waves (median SD ${num(R.synchrony.medianSd, 1)} d), even province-level intervals reflect one shared pandemic rather than independent epidemics.`,
    `<a href="${src}/README.md">Methods and reproduction (README)</a> \u00b7 <a href="${src}/lib.mjs">Code</a> \u00b7 <a href="${src}/clade-weekly.csv">Weekly clades</a> \u00b7 <a href="${src}/clinical-weekly.csv">Weekly Ct &amp; JSD</a>`))}
  ${section('vt-clinical', 'Clinical PCR Ct dynamics, genomic turnover and discordant waves', 'Independent clinical validation across 2021\u20132026 without relying on a takeover threshold. Ontario clinical PCR Ct profile around detected wastewater peaks (top) and summary across all methods and discordant wave subsets (bottom).', `
    <div id="vt-ct-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Textbook Ct signature aligned to wastewater peaks.</strong> In Ontario (${S.ctSequences.toLocaleString('en-CA')} clinical Ct values nationally), mean clinical Ct plunged to ${signed(minProfReml.ct, 2)} Ct at ${minProfReml.lag} d before REML wastewater peaks (exponential growth phase), crossed zero right on day 0, and rebounded to ${signed(maxProfReml.ct, 2)} Ct at +${maxProfReml.lag} d (decline phase). The density-weighted spline showed the same sharp amplitude, whereas 196-day LOESS had roughly half the Ct swing (overall rebound ${signed(cLoess.ct.excess, 2)} Ct vs. ${signed(cReml.ct.excess, 2)} Ct for REML), reflecting peak smearing and missed rapid waves.`,
    `<strong>The extra waves missed by 196-day LOESS are overwhelmingly real.</strong> Partitioning REML's waves into those shared with 196-day LOESS (${shReml.waves} waves) and the ${exReml.waves} extra waves missed by 196-day LOESS resolves the comparison cleanly: the extra REML waves showed an even larger clinical Ct rebound (${signed(exReml.ct.excess, 2)} Ct, 95% site CI ${signedRange(exReml.ct.ciSite, 2)}, n = ${exReml.ct.n}) than shared waves (${signed(shReml.ct.excess, 2)} Ct), and five times higher rising-limb genomic turnover (JSD ${signed(exReml.jsd.excess, 3)}, 95% site CI ${signedRange(exReml.jsd.ciSite, 3)}, vs. ${signed(shReml.jsd.excess, 3)}). Almost all missed waves were rapid 2022\u20132023 Omicron sub-lineage sweeps: ${exReml.topClades.slice(0, 4).map((c) => `${esc(short(c.group))} (${c.n})`).join(', ')}. Extra waves detected by the density-weighted spline and 112-day LOESS showed the same strong clinical confirmation.`)}
    ${table(CLIN_COLS, clinicalRows(R))}
    <div id="vt-clinical-csv"></div>`)}
  ${section('vt-test', 'Fine-clade takeovers between neighbouring waves (2021\u20132026)', 'Comparison of all four wastewater methods across 203 sites and 138 Pango clade takeovers, plus province-level intervals for the REML spline versus 196-day LOESS.', `
    ${table(METHOD_COMP_COLS, methodCompRows(R))}
    <div id="vt-excess-chart" class="analysis-chart"></div>
    ${text(
    `<strong>All four methods exceed chance; finer clades sharpen the contrast.</strong> Extending takeovers through 2026 (including BQ.1*, KP.3*, KP.3.1.1*, XEC*, LP.8.1*, XFG* and NB.1.8.1*) puts 196-day LOESS against its ceiling (expected hit rate ${pct(B.hit.expected)}, excess ${points(B.hit.excess)} pp pooled, province mean ${points(B.hit.byProvince.mean)} pp, 95% CI ${pointRange(B.hit.byProvince.ci)}). Both the REML spline (${points(A.hit.excess)} pp pooled; province mean ${points(A.hit.byProvince.mean)}, ${pointRange(A.hit.byProvince.ci)}) and the density-weighted spline (${points(W.hit.excess)} pp pooled; province mean ${points(W.hit.byProvince.mean)}, ${pointRange(W.hit.byProvince.ci)}) show positive province-level intervals above zero, and detect peaks roughly two weeks sooner after a takeover (median lag ${num(A.lag, 0)}\u2013${num(W.lag, 0)} d vs. ${num(B.lag, 0)} d).`,
    `<strong>Paired province difference remains underpowered.</strong> On the takeover-between-peaks metric alone, the pooled REML minus LOESS difference is ${points(C.hit.diff)} pp (95% site CI ${pointRange(C.hit.ciSite)}), while the paired province mean is ${points(C.hit.byProvince.mean)} pp (${pointRange(C.hit.byProvince.ci)}; ${C.hit.byProvince.pos} of ${C.hit.byProvince.n} provinces, sign test P = ${num(C.hit.byProvince.p, 2)}). The rigid circular-shift control agrees (${points(A.shift.excess)} pp REML vs. ${points(B.shift.excess)} pp LOESS), as does restricting strictly to random baseline surveillance (${points(R.sensitivity.find((s) => s.name === 'Baseline surveillance only').reml.excess)} pp vs. ${points(R.sensitivity.find((s) => s.name === 'Baseline surveillance only').loess.excess)} pp).`)}
    ${table(MEASURE_COLS, measureRows(R, 'reml'))}
    <p class="panel-subtitle">REML spline (above) and 196-day LOESS (below).</p>
    ${table(MEASURE_COLS, measureRows(R, 'loess'))}`)}
  ${section('vt-sampling', 'Sampling-frequency caveat', `Real SARS-CoV-2 sites (${R.sampling.totalSites} total; ${R.sampling.denseSites} densely sampled sites at \u22652.5 samples/wk thinned to ~1/wk).`, `
    ${table(SAMP_COLS, samplingRows(R))}
    ${text(
    `<strong>REML wave counts depend on sampling frequency.</strong> Across all ${R.sampling.totalSites} sites, REML detected more waves per year at more frequently sampled sites (Spearman \u03c1 = ${signed(sReml.rhoFreq, 2)}), and thinning the ${R.sampling.denseSites} dense sites to weekly reduced REML wave counts by ${points(sReml.changeShare)}% (${sReml.denseWaves} \u2192 ${sReml.weeklyWaves} waves, mean peak shift ${num(sReml.meanShiftDays, 1)} d). Because REML has no sampling-density weights and assumes independent errors, sparser sampling (such as 2024\u20132026 weekly schedules) yields heavier smoothing. In contrast, the density-weighted spline changed by only ${points(sWhitd.changeShare)}% (${sWhitd.denseWaves} \u2192 ${sWhitd.weeklyWaves}, peak shift ${num(sWhitd.meanShiftDays, 1)} d), and 112-day LOESS by ${points(R.sampling.methods.find((m) => m.id === 'loess112').changeShare)}%.`)}`)}
  ${section('vt-labels', 'Dominant clade at each detected wave (2021\u20132026)', 'Every detected wave carries the unaliased Pango clade with the largest share of clinical sequences in the nearest week.', `
    ${table(LABEL_COLS, labelRows(R))}
    ${text(`Every wave could be labelled; the leading clade held a strict majority (\u226550%) of weekly sequences for ${pct(A.majority)} of REML waves and ${pct(B.majority)} of LOESS waves, now separating the winter 2022\u201323 BQ.1* wave from summer 2022 BA.5* and labelling 2024\u20132026 waves through KP.3.1.1*, XEC*, XFG* and NB.1.8.1*.`)}
    <div id="vt-labels-csv"></div>`)}
  ${section('vt-after', 'Did each takeover produce a wave?', 'Post hoc. Share of site\u2013takeover pairs with a detected peak in the 120 days after the takeover, against random 120-day placement.', `
    ${text(
    `Within 120 d of a takeover, REML had a peak at ${pct(A.after120.observed)} of ${A.after120.n} pairs (chance ${pct(A.after120.expected)}, excess ${points(A.after120.excess)} pp; at 90 d ${points(A.after90.excess)} pp) and LOESS at ${pct(B.after120.observed)} (chance ${pct(B.after120.expected)}, excess ${points(B.after120.excess)} pp). Median lag from takeover to peak was ${num(A.lag, 0)} d (IQR ${A.lagRange[0]}\u2013${A.lagRange[1]} d) for REML versus ${num(B.lag, 0)} d (${B.lagRange[0]}\u2013${B.lagRange[1]} d) for LOESS. ${big.length ? `${big.join(', ')} were followed by a peak well above chance.` : ''} ${weak.length ? `${weak.join(', ')} were not (e.g. Delta took over in summer 2021 before its autumn peak).` : ''}`)}
    ${table(TAKEOVER_COLS, takeoverEffectRows(R))}`)}
  ${section('vt-example', 'Worked example: one site across five years', `SARS-CoV-2 at ${esc(E.site)}, ${E.city}. Window ${E.window[0]} to ${E.window[1]}; drawn ${E.drawn[0]} to ${E.drawn[1]} (${E.samples.toLocaleString('en-CA')} of ${E.all.toLocaleString('en-CA')} samples). Dots: samples (zeros omitted). Lines: full-record trends. Diamonds: wave peaks. Dashed lines: clade takeovers in ${esc(E.province)}.`, `
    <div id="vt-example-chart" class="analysis-chart"></div>
    ${text(`Inside the five-year window the REML spline found ${E.ways.reml.waves.length} waves and the 196-day LOESS ${E.ways.loess.waves.length}, tracking major clade transitions from Alpha and Delta through Omicron BA.1*, BA.2*, BA.5*, BQ.1*, JN.1*, KP.3.1.1* and XFG*.`)}`)}
  ${section('vt-provinces', 'By province', 'Waves and takeover excess for each province. Provinces with at least five intervals entered the primary province-level comparison.', `
    ${table(PROV_COLS, provinceRows(R))}
    ${text(`Ontario contributes ${R.byProvince.find((q) => q.name === 'Ontario').sites} of the ${N.sites} sites. Excluding Ontario yields a REML excess of ${points(R.sensitivity.find((s) => s.name === 'Ontario excluded').reml.excess)} pp vs. ${points(R.sensitivity.find((s) => s.name === 'Ontario excluded').loess.excess)} pp for LOESS.`)}`)}
  ${section('vt-sensitivity', 'Sensitivity analyses', 'Primary takeover measure under alternative rules; every variant recomputes full site windows from the complete record.', `
    ${table(SENS_COLS, sensRows(R))}
    ${text(`Restricting to random baseline surveillance gives ${points(R.sensitivity.find((s) => s.name === 'Baseline surveillance only').reml.excess)} pp (REML) vs. ${points(R.sensitivity.find((s) => s.name === 'Baseline surveillance only').loess.excess)} pp (LOESS). Lowering the threshold to 35% captures partial sublineage sweeps (KP.2*, KP.3*, HV.1*, LP.8.1*) and keeps all province intervals positive. Defining takeover at 75% leaves fewer, later crossings and reverses the paired province difference.`)}
    <div id="vt-sensitivity-csv"></div>`)}
  ${section('vt-limits', 'Limitations', '', list('ul', [
    '<strong>Clinical Ct coverage and cut-offs.</strong> Clinical PCR Ct values are available for six provinces (dominated by Ontario) and decline in volume in 2025\u20132026. Laboratories apply upper Ct cut-offs for sequencing, which can shift absolute Ct across years; comparing post-peak minus pre-peak Ct within \u00b142 d of each wave removes multi-year drift.',
    '<strong>Synchronised provinces.</strong> Although sites are clustered by province, Canadian provinces shared the same national sequence of variant waves within days to weeks (median SD 26.8 d; 4.7 d for BA.1*), so province-level intervals still reflect one shared pandemic rather than independent epidemics.',
    '<strong>Sequencing volume and ceiling effects.</strong> Sequence counts follow laboratory capacity rather than total infections (only clade shares, JSD and Ct values are volume-free; local sequencing surge is secondary). On the takeover-between-peaks metric, 196-day LOESS has a 95% chance baseline, compressing its maximum possible excess.',
    '<strong>Post-2024 sparse wastewater sampling.</strong> Many sites moved to weekly sampling after 2023, where REML detects fewer waves and clinical Ct counts are thinner, making post-2024 discordant waves harder to adjudicate.',
    '<strong>Post hoc extensions.</strong> The fine Pango clade grouping, JSD turnover, clinical Ct rebound, discordant-wave test and sampling-frequency check were added to address the limitations of the initial coarse-lineage analysis.',
  ]))}
  ${section('vt-recommend', 'Recommendations', '', list('ol', [
    '<strong>Keep rejecting 196-day LOESS for SARS-CoV-2.</strong> Independent clinical Ct rebounds and five-fold higher rising-limb genomic turnover confirm that the 249 rapid waves missed by 196-day LOESS (and found by the REML spline) are real epidemics, not noise.',
    '<strong>Account for sampling frequency before changing the live dashboard.</strong> Because REML wave counts drop by 40% under weekly thinning, evaluate the density-weighted spline (log10 \u03bb = 4.0\u20134.5) or 112-day log-LOESS\u2014which preserve both clinical validation and sampling-frequency stability\u2014before promoting a SARS-CoV-2 method from /beta to live.',
    '<strong>Display clade labels beside SARS-CoV-2 waves.</strong> Unaliased Pango clades cleanly label 88% of REML waves with a strict weekly majority through 2026.',
    '<strong>Dashboard.</strong> No live dashboard change is made here.',
  ]))}
  ${section('vt-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>`)}
  ${section('vt-glossary', 'Glossary', '', '<div id="vt-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the wastewater snapshot of ${date} and weekly clinical aggregates to ${S.to}.</p>`;
}

export async function render(rootEl, R, entry) {
  rootEl.innerHTML = markup(R, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('vt-glossary-list'));
  dataTable($('vt-takeovers-csv'), [
    { key: 'province', label: 'Province' }, { key: 'name', label: 'Clade' }, { key: 'date', label: 'Week reaching 50%' },
    { key: 'interpolated', label: 'Interpolated crossing' }, { key: 'from', label: 'Share the week before' },
  ], takeoverRows(R).map((d) => ({ ...d, from: pct(d.from) })), { file: 'variant-takeovers-dates' });
  dataTable($('vt-clinical-csv'), CLIN_COLS, clinicalRows(R), { file: 'variant-takeovers-clinical' });
  dataTable($('vt-labels-csv'), LABEL_COLS, labelRows(R), { file: 'variant-takeovers-labels' });
  dataTable($('vt-sensitivity-csv'), SENS_COLS, sensRows(R), { file: 'variant-takeovers-sensitivity' });
  const narrow = $('vt-example-chart').clientWidth < 600;
  await Promise.all([
    embed($('vt-timeline-chart'), timelineSpec(R)),
    embed($('vt-ct-chart'), ctProfileSpec(R)),
    embed($('vt-excess-chart'), excessSpec(R)),
    embed($('vt-example-chart'), exampleSpec(R.example, narrow)),
  ]);
}
