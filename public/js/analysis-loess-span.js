// LOESS span analysis, page part (analysis.html?a=loess-span). Every number comes from public/analysis/loess-span/results.json,
// written by analysis/loess-span/run.mjs (method: analysis/loess-span/README.md). Nothing here is computed from live data.
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, OTHER_COLOR, SOURCE_URL, SARS2 } from './config.js';
import { embed, dataTable, getParam, setParams } from './charts.js';
import { getJSON } from './viral.js';

const DIR = 'analysis/loess-span/';
const KINDS = { site: 'Single site', combined: 'Combined (city or province)' };
const KIND_COLOR = { site: PALETTE[0], combined: PALETTE[1] };
const INK = '#52514e';
const ALL = 'All';

// ─── Pure helpers (exported for tests) ───────────────────────────────────────

export const median = (a) => {
  const s = a.filter(Number.isFinite).sort((p, q) => p - q);
  if (!s.length) return null;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
export const pct = (v, d = 1) => (v == null || !Number.isFinite(v) ? '–' : `${(v * 100).toFixed(d).replace(/\.0+$/, '')}%`);
export const signed = (v, d = 1) => (v > 0 ? `+${pct(v, d)}` : pct(v, d).replace('-', '−'));
const pts = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100).toFixed(1).replace(/\.0$/, '')}`; // percentage points
const times = (v) => (v == null ? '–' : `${Number(v).toFixed(2)}×`);

// Spans marked 1 in mask -> runs of neighbouring spans: [[first, last], ...].
export function zoneRanges(spans, mask) {
  const out = [];
  spans.forEach((v, i) => {
    if (!mask[i]) return;
    if (i > 0 && mask[i - 1]) out[out.length - 1][1] = v;
    else out.push([v, v]);
  });
  return out;
}
export const rangeText = (r) => r.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(' and ');
// "span 0.05", "spans 0.1 to 0.25", "spans 0.05 and 0.3 to 0.4"
export const spansText = (r) => `${r.length === 1 && r[0][0] === r[0][1] ? 'span' : 'spans'} ${rangeText(r)}`;
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Length of a series in days, first to last date.
export const seriesDays = (s) => Math.round((Date.parse(s.last) - Date.parse(s.first)) / 864e5);

export const LENGTH_BINS = [[0, 365, 'Under 1 year'], [365, 730, '1 to 2 years'], [730, 1095, '2 to 3 years'], [1095, Infinity, '3 years or more']];

// Per kind and length bin: how many series, and the median of each series' own best span and best window in days.
export function lengthBins(series, bins = LENGTH_BINS) {
  const out = [];
  for (const [lo, hi, bin] of bins) {
    for (const kind of Object.keys(KINDS)) {
      const ss = series.filter((s) => s.kind === kind && seriesDays(s) >= lo && seriesDays(s) < hi);
      if (ss.length) out.push({ bin, kind: KINDS[kind], series: ss.length, span: median(ss.map((s) => s.best)), window: median(ss.map((s) => s.bestWindow)) });
    }
  }
  return out;
}

// Key for one series in the URL: stable across reruns (no position).
export const seriesKey = (s) => [s.kind, s.id, s.organism, s.gene, s.unit].join('|');

// Name of a series in the menu: the place, plus the gene and unit only when needed to tell it from the others.
export function seriesNames(series) {
  const count = (f) => {
    const m = new Map();
    for (const s of series) m.set(f(s), (m.get(f(s)) || 0) + 1);
    return (s) => m.get(f(s));
  };
  const byPlace = count((s) => `${s.kind}|${s.label}|${s.organism}`);
  const byGene = count((s) => `${s.kind}|${s.label}|${s.organism}|${s.gene}`);
  return series.map((s) => {
    const gene = s.gene && s.gene !== '(blank)' ? s.gene : 'gene not provided';
    if (byPlace(s) === 1) return s.label;
    if (byGene(s) === 1) return `${s.label} (${gene})`;
    return `${s.label} (${gene}, ${s.unit})`;
  });
}

// The plain sentence under the "my site" chart.
export function siteSentence(s, spans, current) {
  const ranges = zoneRanges(spans, s.inZone);
  const cur = current[s.kind];
  const curIn = Boolean(s.inZone[spans.indexOf(cur)]);
  const parts = [
    `With ${s.dates} dates (${s.first} to ${s.last}), the span with the lowest held-out error here is ${s.best}.`,
    ranges.length === 1 && ranges[0][0] === ranges[0][1]
      ? 'No other span is within one standard error of it.'
      : `${cap(spansText(ranges))} are within one standard error of it: as good as the best, as far as this data can tell.`,
    curIn
      ? `The default for ${s.kind === 'site' ? 'one site' : 'combined sites'} (${cur}) is among them, so there is no objective reason to change it here.`
      : `The default for ${s.kind === 'site' ? 'one site' : 'combined sites'} (${cur}) is not: at this series, spans in the shaded range predict unseen data better.`,
  ];
  // Dashboard's curve is unstable when a local fit has 3 or 4 points (README).
  const small = spans.filter((v) => Math.round(v * s.dates) <= 4);
  if (small.length) parts.push(`With this few dates, span ${small.join(', ')} fits each point from only ${Math.max(3, Math.round(small[0] * s.dates))} neighbours, where the dashboard's curve becomes unstable.`);
  return parts.join(' ');
}

// ─── Checked against clinical peaks (peaks.json, written by analysis/loess-span/peaks.mjs) ──

export const VIRUSES = ['Influenza A', 'Influenza B', 'RSV', 'SARS-CoV-2'];

// One row per virus and span (up to maxSpan) for one kind of series. consistency: how much the lead or lag varies
// (median absolute deviation, days; null when the curve has no peak near the clinical one in half the pairs or more).
export function clinicalRows(P, kind, maxSpan = 1) {
  return P.results.filter((r) => r.kind === kind && r.virus !== 'All').flatMap((r) => r.rows
    .filter((x) => x.type === 'span' && x.value <= maxSpan)
    .map((x) => ({
      kind: KINDS[kind], virus: r.virus, span: x.value, consistency: x.consistency, cLo: x.consistencyCi?.[0] ?? null, cHi: x.consistencyCi?.[1] ?? null,
      medianOffset: x.medianOffset, medianAbs: x.medianAbs, lead7: x.shifted?.[1] ?? null, lead14: x.shifted?.[2] ?? null, lead21: x.shifted?.[3] ?? null,
      near: x.near, edge: x.edge, pairs: x.pairs,
    })));
}

// The fixed window in days with the steadiest lead or lag.
export const bestWindow = (r) => r.rows.filter((x) => x.type === 'window' && x.consistency != null).reduce((b, x) => (!b || x.consistency < b.consistency ? x : b), null);

const when = (d) => (d < 0 ? `${-d} days before` : d > 0 ? `${d} days after` : 'in the same week as');
const groupText = (spans, group) => spansText(zoneRanges(spans, spans.map((v) => (group.includes(v) ? 1 : 0))));

// Plain sentence for one virus and kind at the current default; the steadiest lead or lag is the main score.
export function clinicalSentence(r, current, spans) {
  const c = r.rows.find((x) => x.type === 'span' && x.value === current);
  const w = bestWindow(r);
  const lead = c.medianOffset == null ? '' : ` The wastewater peak comes a median ${when(c.medianOffset)} the clinical peak.`;
  return `${r.virus} (${r.pairs} season peaks at ${r.series} series):`
    + (r.currentSteady
      ? ` ${current} is among the steadiest (${groupText(spans, r.steadyGroup)}): its lead or lag varies by a median ${c.consistency} days.${lead}`
      : ` ${current} is not among the steadiest (${groupText(spans, r.steadyGroup)}): in ${pct(c.edge, 0)} of cases its curve has no peak near the clinical one, because it smooths whole waves away.`)
    + (w ? ` Steadiest fixed window: ${w.value} days (varies by ${w.consistency} days).` : '');
}

// Sensitivity: closest span once an expected lead of L days is allowed for.
export function leadText(r, current) {
  const parts = r.byLead.map((g) => `${g.lead ? `${-g.lead}-day lead` : 'no lead'}: ${g.best}`);
  const ins = r.byLead.filter((g) => g.currentIn).map((g) => (g.lead ? `a ${-g.lead}-day lead` : 'no lead'));
  const verdict = ins.length === r.byLead.length ? 'as close whatever the lead' : ins.length ? `as close only with ${ins.join(' or ')}` : 'not as close with any lead';
  return `${parts.join(', ')}. ${current} is ${verdict}.`;
}

// ─── Charts ──────────────────────────────────────────────────────────────────

const base = (height) => ({ width: 'container', height, autosize: { type: 'fit', contains: 'padding' } });
const spanX = { field: 'span', type: 'quantitative', title: 'LOESS span', scale: { domain: [0, 1] }, axis: { values: [0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1], labelOverlap: true } };
// Colour by kind of series, in fixed palette order; only the kinds in rows get a legend entry.
const kindColor = (rows) => {
  const present = Object.keys(KINDS).filter((k) => rows.some((r) => r.kind === KINDS[k]));
  return {
    field: 'kind', type: 'nominal', title: null,
    scale: { domain: present.map((k) => KINDS[k]), range: present.map((k) => KIND_COLOR[k]) },
    legend: { orient: 'bottom', direction: 'horizontal' },
  };
};

// One series: error relative to its best span, one-SE threshold, in-zone spans shaded, current default marked.
function siteSpec(s, spans, current) {
  const rows = spans.map((span, i) => ({ span, rel: s.rel[i], zone: s.inZone[i] ? 'As good as the best' : 'Worse than the best' }));
  const threshold = 1 + s.se;
  const top = Math.max(...s.rel, threshold);
  const log = top > 4;
  const y = { field: 'rel', type: 'quantitative', title: `Held-out error ÷ this series' best${log ? ' (log scale)' : ''}`, scale: log ? { type: 'log' } : { zero: false, nice: true } };
  const zones = zoneRanges(spans, s.inZone).map(([a, b]) => ({ a: a - 0.02, b: b + 0.02 }));
  const cur = current[s.kind];
  return {
    ...base(320),
    description: 'Held-out error of each LOESS span at the chosen series',
    layer: [
      { data: { values: zones }, mark: { type: 'rect', color: PALETTE[0], opacity: 0.1, clip: true }, encoding: { x: { field: 'a', type: 'quantitative', scale: spanX.scale }, x2: { field: 'b' } } },
      { data: { values: [{ t: threshold }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { y: { field: 't', type: 'quantitative' } } },
      { data: { values: [{ t: threshold, span: 1 }] }, mark: { type: 'text', align: 'right', baseline: 'bottom', dy: -3, color: INK, fontSize: 11 }, encoding: { x: { field: 'span', type: 'quantitative' }, y: { field: 't', type: 'quantitative' }, text: { value: 'one standard error above the best' } } },
      { data: { values: [{ span: cur }] }, mark: { type: 'rule', color: INK }, encoding: { x: { field: 'span', type: 'quantitative' } } },
      { data: { values: [{ span: cur }] }, mark: { type: 'text', align: 'left', baseline: 'top', dx: 4, y: 2, color: INK, fontSize: 11 }, encoding: { x: { field: 'span', type: 'quantitative' }, text: { value: `default ${cur}` } } },
      { data: { values: rows }, mark: { type: 'line', color: PALETTE[0] }, encoding: { x: spanX, y } },
      {
        data: { values: rows },
        mark: { type: 'point', filled: true, size: 70 },
        encoding: {
          x: spanX, y,
          color: { field: 'zone', type: 'nominal', title: null, scale: { domain: ['As good as the best', 'Worse than the best'], range: [PALETTE[0], OTHER_COLOR] }, legend: { orient: 'bottom', direction: 'horizontal' } },
          tooltip: [{ field: 'span', title: 'Span' }, { field: 'rel', title: 'Error ÷ best', format: '.3f' }, { field: 'zone', title: 'Verdict' }],
        },
      },
    ],
  };
}

// Several lines over span, one per kind, with the current defaults marked as dashed rules in each kind's colour.
function kindLines(rows, { field, title, format, current, height = 280 }) {
  const marks = current ? Object.entries(current).map(([k, span]) => ({ span, kind: KINDS[k], label: `default ${span}` })) : [];
  const color = kindColor(rows);
  return {
    ...base(height),
    description: title,
    layer: [
      ...(marks.length ? [{
        data: { values: marks }, mark: { type: 'rule', strokeDash: [4, 4] },
        encoding: { x: { field: 'span', type: 'quantitative' }, color, tooltip: [{ field: 'kind', title: 'Series' }, { field: 'label', title: 'Current' }] },
      }] : []),
      { data: { values: rows }, mark: { type: 'line' }, encoding: { x: spanX, y: { field, type: 'quantitative', title, axis: { format } }, color } },
      {
        data: { values: rows },
        mark: { type: 'point', filled: true },
        encoding: {
          x: spanX, y: { field, type: 'quantitative', axis: { format } }, color,
          tooltip: [{ field: 'kind', title: 'Series' }, { field: 'span', title: 'Span' }, { field, title, format }],
        },
      },
    ],
  };
}

// One value by span, one line per virus (palette order), current default marked. field: 'consistency' or 'medianOffset'.
function virusLines(rows, current, title, field) {
  const x = { ...spanX, scale: { domain: [0, 0.5] }, axis: { values: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5], labelOverlap: true } };
  const color = { field: 'virus', type: 'nominal', title: null, scale: { domain: VIRUSES, range: VIRUSES.map((_, i) => PALETTE[i]) }, legend: { orient: 'bottom', direction: 'horizontal' } };
  const y = field === 'consistency'
    ? { field, type: 'quantitative', title: 'Lead or lag varies by (days)' }
    : { field, type: 'quantitative', title: 'Median offset (days)' };
  return {
    ...base(260),
    description: title,
    title: { text: title, fontSize: 12, fontWeight: 500, color: INK },
    layer: [
      { data: { values: [{ span: current }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { x: { field: 'span', type: 'quantitative' } } },
      { data: { values: [{ span: current }] }, mark: { type: 'text', align: 'left', baseline: 'top', dx: 4, y: 2, color: INK, fontSize: 11 }, encoding: { x: { field: 'span', type: 'quantitative' }, text: { value: `default ${current}` } } },
      { data: { values: rows }, mark: { type: 'line' }, encoding: { x, y, color } },
      {
        data: { values: rows },
        mark: { type: 'point', filled: true },
        encoding: {
          x, y, color,
          tooltip: [{ field: 'virus', title: 'Virus' }, { field: 'span', title: 'Span' }, { field: 'consistency', title: 'Lead or lag varies by (days)' },
            { field: 'cLo', title: '95% interval from' }, { field: 'cHi', title: 'to' }, { field: 'medianOffset', title: 'Median offset (− = wastewater first)' },
            { field: 'medianAbs', title: 'Peak off by (days, no lead allowed)' }, { field: 'edge', title: 'No peak near the clinical one', format: '.0%' }, { field: 'pairs', title: 'Season peaks' }],
        },
      },
    ],
  };
}

// Grouped bars by series-length bin, one bar per kind.
function binBars(rows, field, title) {
  return {
    ...base(240),
    description: title,
    data: { values: rows },
    mark: { type: 'bar' },
    encoding: {
      x: { field: 'bin', type: 'nominal', title: 'Series length', sort: LENGTH_BINS.map((b) => b[2]), axis: { labelAngle: 0, labelLimit: 120 } },
      xOffset: { field: 'kind', type: 'nominal', sort: Object.values(KINDS) },
      y: { field, type: 'quantitative', title },
      color: kindColor(rows),
      tooltip: [{ field: 'kind', title: 'Series' }, { field: 'bin', title: 'Length' }, { field: 'series', title: 'Series in bin' }, { field, title }],
    },
  };
}

// ─── Page ────────────────────────────────────────────────────────────────────

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function section(id, title, sub, body) {
  return `<section class="panel panel-wide analysis-section" id="${id}">
    <header class="panel-header"><h2>${title}</h2></header>
    ${sub ? `<p class="panel-subtitle">${sub}</p>` : ''}
    ${body}
  </section>`;
}

// Open table; columns of words are left-aligned, numbers right-aligned.
const TEXT_COLS = new Set(['kind', 'organism', 'label', 'setting', 'block', 'verdict', 'virus', 'group', 'inBest', 'window', 'note']);
function table(columns, rows) {
  const cls = (c) => (TEXT_COLS.has(c.key) ? '' : ' class="num"');
  return `<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${columns.map((c) => `<th${cls(c)}>${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${columns.map((c) => `<td${cls(c)}>${esc(r[c.key] ?? '–')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}

function tiles(R) {
  const site = R.span.site, comb = R.span.combined;
  const alt = R.benchmarks.site.filter((b) => b.method !== 'loess2').sort((a, b) => a.medianRatio - b.medianRatio)[0];
  const passed = Object.values(R.benchmarks).flat().filter((b) => b.passes);
  const pick = (k, sp) => (sp.tied ? R.current[k] : sp.recommended);
  const tile = (label, value, sub) => `<article class="hero-card"><div class="hero-label">${label}</div><div class="hero-value">${value}</div><div class="analysis-tile-sub">${sub}</div></article>`;
  const close = (sp) => spansText(zoneRanges(R.settings.spans, sp.curve.map((p) => p.inZone >= sp.recommendedInZone - 0.02)));
  const kindSub = (k, sp) => (sp.recommended === R.current[k]
    ? `Keep the current default: as good as the best span in ${pct(sp.currentInZone)} of ${R.counts[k]} series. ${cap(close(sp))} are within 2 points of it.`
    : `${sp.recommended} is as good as the best in ${pct(sp.recommendedInZone)} of ${R.counts[k]} series, the current ${R.current[k]} in ${pct(sp.currentInZone)}. `
      + `Difference ${pts(sp.diff)} points (95% interval ${pts(sp.diffCi[0])} to ${pts(sp.diffCi[1])})${sp.tied ? ': a tie, so keep ' + R.current[k] : ''}.`);
  return `<div class="hero-cards analysis-tiles">
    ${tile('One site', pick('site', site), kindSub('site', site))}
    ${tile('Combined sites', pick('combined', comb), kindSub('combined', comb))}
    ${tile('Smoother', passed.length ? `Consider ${esc(passed[0].label)}` : 'LOESS stays',
      passed.length ? `${esc(passed[0].label)} passes the bar set in advance.`
        : `No alternative passes the bar set in advance. Closest: ${esc(alt.label.toLowerCase())}, ${pct(1 - alt.medianRatio)} lower median error, at least 10% better in ${pct(alt.shareBetter10, 0)} of series.`)}
    ${tile('Equally good spans', site.zoneWidthMedian,
      `Median width of the range of spans that are as good as the best at one site. At most sites, "span X or Y?" has no objective answer.`)}
  </div>`;
}

function markup(R, entry) {
  const S = R.settings;
  return `
  <header class="explore-header">
    <div class="explore-kicker">
      <span class="explore-badge">Analysis</span>
      <h2 class="explore-kicker-text">${esc(R.title)}</h2>
    </div>
    <p class="explore-subtitle">Data as of ${new Date(R.dataAsOf).toISOString().slice(0, 10)}: ${R.counts.series} viral load series (${R.counts.site} single sites, ${R.counts.combined} cities or provinces combined), each with at least ${S.minDates} dates.
      Each span is scored on how well the curve predicts ${S.block}-day blocks of data it was not shown.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
  </header>
  ${tiles(R)}
  ${section('ls-site', 'Span X or Y at my site?', 'Pick a series to see how well each span predicts data it has not seen there. Spans in the shaded range cannot be told apart.', `
    <div class="axis-selects analysis-controls">
      <label class="field-select"><span class="label">Organism</span><select id="ls-organism"></select></label>
      <label class="field-select analysis-series-select"><span class="label">Series</span><select id="ls-series"></select></label>
    </div>
    <div id="ls-site-chart" class="analysis-chart"></div>
    <p class="analysis-text" id="ls-site-text" role="status"></p>
    <div id="ls-site-table"></div>`)}
  ${section('ls-all', 'Across all series', 'Left: share of series where each span is as good as that series\' best span (higher is better). Right: median held-out error ÷ the lowest any smoother reached on each series (lower is better).', `
    <div class="analysis-pair">
      <div id="ls-share-chart" class="analysis-chart"></div>
      <div id="ls-median-chart" class="analysis-chart"></div>
    </div>
    <p class="analysis-text" id="ls-all-text"></p>
    <div id="ls-all-table"></div>`)}
  ${section('ls-window', 'A span is a share of the points, not a length of time', 'A span of 0.2 means each point is fitted from the nearest 20% of that series\' dates: a few weeks at a new site, many months at one that has reported for years.', `
    <div class="analysis-pair">
      <div id="ls-bin-span" class="analysis-chart"></div>
      <div id="ls-bin-window" class="analysis-chart"></div>
    </div>
    <p class="analysis-text" id="ls-window-text"></p>
    <div id="ls-bin-table"></div>
    <h3 class="analysis-h3">By organism</h3>
    <div id="ls-org-table"></div>`)}
  ${section('ls-peaks', 'Peaks and the latest weeks', 'Left: simulated series with a known true curve. Right: how much the trend at a date moves once more data arrive.', `
    <div class="analysis-pair">
      <div id="ls-peak-chart" class="analysis-chart"></div>
      <div id="ls-rev-chart" class="analysis-chart"></div>
    </div>
    <p class="analysis-text" id="ls-peaks-text"></p>
    <div id="ls-peaks-table"></div>`)}
  ${section('ls-clinical', 'Checked against clinical peaks', 'When does the wastewater trend peak, compared with the week of highest test positivity in the same province (PHAC laboratory surveillance, 2023-24 to 2025-26)? Wastewater is known to peak before clinical data, so a good span is one whose lead or lag is steady, not one that lands on the clinical week. Lower is steadier; a gap in a line means the curve has no peak near the clinical one in half the seasons or more.', `
    <div class="analysis-pair">
      <div id="ls-clin-site" class="analysis-chart"></div>
      <div id="ls-clin-combined" class="analysis-chart"></div>
    </div>
    <div class="analysis-text" id="ls-clin-text"></div>
    <div id="ls-clin-table"></div>
    <h3 class="analysis-h3">Does a bigger span move the peak later?</h3>
    <div class="analysis-pair">
      <div id="ls-clin-off-site" class="analysis-chart"></div>
      <div id="ls-clin-off-combined" class="analysis-chart"></div>
    </div>
    <div class="analysis-text" id="ls-clin-off-text"></div>
    <h3 class="analysis-h3">Allowing for an expected lead</h3>
    <div class="analysis-text" id="ls-clin-lead-text"></div>
    <div id="ls-clin-lead-table"></div>
    <div id="ls-clin-pairs"></div>`)}
  ${section('ls-bench', 'Other smoothers', `Each at the one setting that works best across all series, against LOESS at its own best span. Bar for switching, set before the results: at least ${pct(S.switchGain, 0)} lower held-out error in more than ${pct(S.switchShare, 0)} of series, and no worse at peaks.`, `
    <h3 class="analysis-h3">${KINDS.site}</h3><div id="ls-bench-site"></div>
    <h3 class="analysis-h3">${KINDS.combined}</h3><div id="ls-bench-combined"></div>
    <p class="analysis-text" id="ls-bench-text"></p>`)}
  ${section('ls-how', 'How it was measured', '', `<div class="analysis-method" id="ls-method"></div>`)}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot ${esc(R.snapshot)}.</p>`;
}

// Section "Checked against clinical peaks": its own file, so the rest of the page shows if it is missing.
async function clinical($, R, entry) {
  let P;
  try {
    P = await getJSON(`${DIR}peaks.json?v=${encodeURIComponent(entry.ranAt)}`);
  } catch {
    $('ls-clinical').hidden = true;
    return;
  }
  const spans = R.settings.spans;
  const site = clinicalRows(P, 'site', 0.5), comb = clinicalRows(P, 'combined', 0.5);
  const ps = [
    embed($('ls-clin-site'), virusLines(site, P.current.site, KINDS.site, 'consistency')), embed($('ls-clin-combined'), virusLines(comb, P.current.combined, KINDS.combined, 'consistency')),
    embed($('ls-clin-off-site'), virusLines(site, P.current.site, KINDS.site, 'medianOffset')), embed($('ls-clin-off-combined'), virusLines(comb, P.current.combined, KINDS.combined, 'medianOffset')),
  ];
  const viruses = (kind) => P.results.filter((r) => r.kind === kind && r.virus !== 'All');
  const text = (kind) => viruses(kind).map((r) => `<li>${esc(clinicalSentence(r, P.current[kind], spans))}</li>`).join('');
  $('ls-clin-text').innerHTML = `<p><strong>${KINDS.site}</strong></p><ul>${text('site')}</ul><p><strong>${KINDS.combined}</strong></p><ul>${text('combined')}</ul>
    <p>Clinical peaks are province-wide (Prairies and Atlantic as regions for influenza and RSV), while a sewershed is one city or part of one, so some variation is expected even for a perfect curve.
    Rules: <a href="${SOURCE_URL}/blob/main/analysis/loess-span/PEAKS.md">PEAKS.md</a>.</p>`;
  const cols = [{ key: 'kind', label: 'Series' }, { key: 'virus', label: 'Virus' }, { key: 'pairs', label: 'Season peaks' }, { key: 'series', label: 'Series' },
    { key: 'best', label: 'Steadiest span' }, { key: 'group', label: 'As steady (95% interval)' }, { key: 'inBest', label: 'Default among them' },
    { key: 'spread', label: 'Varies by at default (days)' }, { key: 'offset', label: 'Median offset at default (days)' }, { key: 'edge', label: 'No peak near' }, { key: 'window', label: 'Steadiest window' }];
  const rows = P.results.map((r) => {
    const c = r.rows.find((x) => x.type === 'span' && x.value === P.current[r.kind]);
    const w = bestWindow(r);
    return {
      kind: KINDS[r.kind], virus: r.virus, pairs: r.pairs, series: r.series, best: r.steadiest ?? '–',
      group: rangeText(zoneRanges(spans, spans.map((v) => (r.steadyGroup.includes(v) ? 1 : 0)))), inBest: r.currentSteady ? 'Yes' : 'No',
      spread: c.consistency ?? 'no peak', offset: c.medianOffset, edge: pct(c.edge, 0), window: w ? `${w.value} days (${w.consistency})` : '–',
      cls: r.currentSteady ? '' : 'analysis-flag',
    };
  });
  $('ls-clin-table').innerHTML = `${table(cols, rows)}<div id="ls-clin-csv"></div>`;
  dataTable($('ls-clin-csv'), [...cols.slice(0, 2), { key: 'span', label: 'Span' }, { key: 'consistency', label: 'Varies by (days)' }, { key: 'cLo', label: '95% interval from' }, { key: 'cHi', label: 'to' },
    { key: 'medianOffset', label: 'Median offset (days)' }, { key: 'medianAbs', label: 'Off by, no lead (days)' }, { key: 'lead7', label: 'Off by, 7-day lead' }, { key: 'lead14', label: 'Off by, 14-day lead' },
    { key: 'lead21', label: 'Off by, 21-day lead' }, { key: 'near', label: 'Within 14 days' }, { key: 'edge', label: 'No peak near' }, { key: 'pairs', label: 'Season peaks' }],
  [...clinicalRows(P, 'site'), ...clinicalRows(P, 'combined')], { file: 'loess-span-clinical', title: 'Show every span as a data table' });
  // (c) How the median offset moves with the span, among the spans most series could use (0.05 to 0.3).
  const move = (r) => {
    const v = r.rows.filter((x) => x.type === 'span' && x.value <= 0.3).map((x) => x.medianOffset);
    const d = (n) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
    return `${d(Math.min(...v))} to ${d(Math.max(...v))}`;
  };
  $('ls-clin-off-text').innerHTML = `<p>Median offset across spans 0.05 to 0.3 (single site; combined):</p><ul>${viruses('site').map((r) => {
    const k = viruses('combined').find((x) => x.virus === r.virus);
    return `<li>${esc(r.virus)}: ${move(r)} days; ${k ? move(k) : '–'} days.</li>`;
  }).join('')}</ul><p>Negative means wastewater first. For influenza and RSV the offset moves by about a week at most across these spans, and not always in the same direction, so the lead or lag comes from the data, not from the smoothing. For SARS-CoV-2, larger spans push the offset later because they lose the wave peak.</p>`;
  // (b) Sensitivity to an expected lead.
  $('ls-clin-lead-text').innerHTML = '<p>Scored as days off after subtracting an expected wastewater lead of 0, 7, 14 or 21 days. The closest span for each lead:</p>';
  const leadCols = [{ key: 'kind', label: 'Series' }, { key: 'virus', label: 'Virus' }, ...[0, 1, 2, 3].map((k) => ({ key: `l${k}`, label: ['No lead', '7-day lead', '14-day lead', '21-day lead'][k] })), { key: 'note', label: 'Default' }];
  $('ls-clin-lead-table').innerHTML = table(leadCols, P.results.filter((r) => r.virus !== 'All').map((r) => ({
    kind: KINDS[r.kind], virus: r.virus, ...Object.fromEntries(r.byLead.map((g, k) => [`l${k}`, `${g.best}${g.currentIn ? '' : ' *'}`])),
    note: leadText(r, P.current[r.kind]).split('. ').at(-1), cls: r.byLead.every((g) => g.currentIn) ? '' : 'analysis-flag',
  }))) + '<p class="analysis-text">* the default is not as close as this span (outside its 95% interval).</p>';
  dataTable($('ls-clin-pairs'), [{ key: 'kind', label: 'Series' }, { key: 'label', label: 'Place' }, { key: 'virus', label: 'Virus' }, { key: 'gene', label: 'Gene' }, { key: 'unit', label: 'Unit' },
    { key: 'geo', label: 'Clinical data from' }, { key: 'season', label: 'Season' }, { key: 'clinical', label: 'Clinical peak' }, { key: 'offset', label: 'Offset at default (days)' }],
  P.pairsAtDefault.map((p) => ({ ...p, kind: KINDS[p.kind] })), { file: 'loess-span-clinical-pairs', title: 'Show every season peak at the default span' });
  await Promise.all(ps);
}

export async function render(rootEl, R, entry) {
  rootEl.innerHTML = markup(R, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  const spans = R.settings.spans;
  const draws = [];

  // (b) My site.
  const names = seriesNames(R.series);
  const all = R.series.map((s, i) => ({ ...s, name: names[i], key: seriesKey(s) }));
  const organisms = [...new Set(all.map((s) => s.organism))].sort((a, b) => all.filter((s) => s.organism === b).length - all.filter((s) => s.organism === a).length);
  const orgEl = $('ls-organism'), serEl = $('ls-series');
  orgEl.append(new Option(ALL, ALL), ...organisms.map((o) => new Option(o, o)));
  const wantKey = getParam('series');
  const wanted = all.find((s) => s.key === wantKey);
  orgEl.value = organisms.includes(getParam('organism')) ? getParam('organism') : wanted ? wanted.organism : ALL;
  const fillSeries = (keep) => {
    const org = orgEl.value;
    const list = all.filter((s) => org === ALL || s.organism === org);
    serEl.replaceChildren();
    for (const kind of Object.keys(KINDS)) {
      const g = document.createElement('optgroup');
      g.label = KINDS[kind];
      for (const s of list.filter((x) => x.kind === kind).sort((a, b) => a.province.localeCompare(b.province) || a.name.localeCompare(b.name))) {
        g.append(new Option(org === ALL ? `${s.name} · ${s.organism}` : s.name, s.key));
      }
      if (g.children.length) serEl.append(g);
    }
    // Default: the single site with the most dates, SARS-CoV-2 first when all organisms are listed
    // (a combined series if the organism has no single site).
    const rank = (s) => [s.kind === 'site', org !== ALL || s.organism === SARS2, s.dates];
    const better = (a, b) => { const p = rank(a), q = rank(b); return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; };
    const most = list.reduce((b, s) => (!b || better(s, b) > 0 ? s : b), null);
    serEl.value = list.some((s) => s.key === keep) ? keep : most?.key ?? '';
  };
  const showSite = async () => {
    const s = all.find((x) => x.key === serEl.value);
    setParams({ organism: orgEl.value === ALL ? null : orgEl.value, series: s ? s.key : null });
    if (!s) return;
    $('ls-site-text').textContent = siteSentence(s, spans, R.current)
      + ` Best fixed window for this series: ${s.bestWindow} days.`;
    dataTable($('ls-site-table'), [{ key: 'span', label: 'Span' }, { key: 'rel', label: 'Held-out error ÷ best' }, { key: 'zone', label: 'As good as the best' }],
      spans.map((span, i) => ({ span, rel: s.rel[i], zone: s.inZone[i] ? 'yes' : 'no' })), { file: 'loess-span-series' });
    await embed($('ls-site-chart'), siteSpec(s, spans, R.current));
  };
  fillSeries(wanted?.key);
  orgEl.onchange = () => { fillSeries(serEl.value); showSite(); };
  serEl.onchange = showSite;
  draws.push(showSite());

  // (c) Across all series.
  const kinds = Object.keys(R.span);
  const curveRows = kinds.flatMap((k) => R.span[k].curve.map((p) => ({ kind: KINDS[k], span: p.value, inZone: p.inZone, median: p.median, p25: p.p25, p75: p.p75, p90: p.p90 })));
  draws.push(embed($('ls-share-chart'), kindLines(curveRows, { field: 'inZone', title: 'Share as good as the best', format: '.0%', current: R.current })));
  draws.push(embed($('ls-median-chart'), kindLines(curveRows, { field: 'median', title: 'Median error ÷ lowest reached', format: '.2f', current: R.current })));
  $('ls-all-text').textContent = kinds.map((k) => {
    const sp = R.span[k];
    const near = zoneRanges(spans, sp.curve.map((p) => p.inZone >= sp.recommendedInZone - 0.02));
    return `${KINDS[k]}: ${spansText(near)} ${near.length === 1 && near[0][0] === near[0][1] ? 'has' : 'are within 2 points of'} the top share; `
      + `the lowest median error is at ${sp.lowestMedian}.`;
  }).join(' ') + ' Small differences between neighbouring spans are within the noise.';
  dataTable($('ls-all-table'), [{ key: 'kind', label: 'Series' }, { key: 'span', label: 'Span' }, { key: 'inZone', label: 'Share as good as the best' },
    { key: 'median', label: 'Median relative error' }, { key: 'p25', label: '25th percentile' }, { key: 'p75', label: '75th percentile' }, { key: 'p90', label: '90th percentile' }],
  curveRows, { file: 'loess-span-all-series' });

  // (d) Share of points versus length of time.
  const bins = lengthBins(R.series);
  draws.push(embed($('ls-bin-span'), binBars(bins, 'span', 'Median best span')));
  draws.push(embed($('ls-bin-window'), binBars(bins, 'window', 'Median best window (days)')));
  const W = R.window.site, WC = R.window.combined;
  $('ls-window-text').textContent = `As series get longer, their best span shrinks (rank correlation with length ${W.spanVsLength} at single sites, ${WC.spanVsLength} combined), `
    + `while their best window in days barely changes (${W.windowVsLength} and ${WC.windowVsLength}). `
    + `If every single-site series used one span (best: ${W.bestSpan}), the median error would be ${times(W.spanRel.median)} each series' lowest, and ${times(W.spanRel.p90)} at the worst 10% of series. `
    + `One fixed window of ${W.bestWindow} days instead: ${times(W.windowRel.median)} and ${times(W.windowRel.p90)}, better than the fixed span in ${pct(W.windowBetterShare, 0)} of series. `
    + `So the amount of smoothing that works is really a length of time, about ${W.bestWindow} days. Switching the dashboard to a window in days would be a separate decision; the dashboard is unchanged.`;
  dataTable($('ls-bin-table'), [{ key: 'kind', label: 'Series' }, { key: 'bin', label: 'Length' }, { key: 'series', label: 'Series' }, { key: 'span', label: 'Median best span' }, { key: 'window', label: 'Median best window (days)' }],
    bins, { file: 'loess-span-by-length' });
  const orgRows = kinds.flatMap((k) => R.span[k].byOrganism.map((o) => ({
    kind: KINDS[k], organism: o.organism, series: o.series, days: Math.round(o.days), recommended: o.recommended,
    share: pct(o.inZone[spans.indexOf(o.recommended)], 0), lowest: o.lowestMedian, window: o.bestWindow, cls: o.series < 10 ? 'analysis-few' : '',
  })));
  const orgCols = [{ key: 'kind', label: 'Series' }, { key: 'organism', label: 'Organism' }, { key: 'series', label: 'Series' }, { key: 'days', label: 'Median length (days)' },
    { key: 'recommended', label: 'Span as good as the best most often' }, { key: 'share', label: 'In what share' }, { key: 'lowest', label: 'Span with lowest median error' }, { key: 'window', label: 'Best window (days)' }];
  $('ls-org-table').innerHTML = `${table(orgCols, orgRows)}<p class="analysis-note">Grey rows: fewer than 10 series, too few to go by.</p><div id="ls-org-csv"></div>`;
  dataTable($('ls-org-csv'), orgCols, orgRows, { file: 'loess-span-by-organism', title: 'Show as data table' });

  // (e) Peaks (simulation) and the latest weeks (revision).
  const sim = R.sim;
  const peakRows = sim.curve.map((p) => ({ kind: KINDS.site, span: p.span, peakDays: p.peakDays, peakHeight: p.peakHeight == null ? null : Math.exp(p.peakHeight) - 1, rmse: p.rmse }));
  const revRows = R.revision.map((p) => ({ kind: KINDS.site, span: p.span, revision: p.median }));
  draws.push(embed($('ls-peak-chart'), kindLines(peakRows, { field: 'peakDays', title: 'Peak date off (days)', format: '.0f', current: { site: R.current.site } })));
  draws.push(embed($('ls-rev-chart'), kindLines(revRows, { field: 'revision', title: 'Latest trend moves (÷ mean)', format: '.0%', current: { site: R.current.site } })));
  const at = (rows, span, f) => rows.find((p) => p.span === span)?.[f];
  const bestPeak = sim.curve.reduce((b, p) => (p.peakDays < b.peakDays ? p : b));
  const wide = sim.curve.filter((p) => p.span >= 0.5).map((p) => p.peakDays);
  const revs = R.revision.map((p) => p.median);
  $('ls-peaks-text').textContent = `In ${sim.series} simulated series (${sim.peaks} peaks) with the dates and noise of real SARS-CoV-2, influenza and RSV sites, `
    + `the peak date was off by a median ${bestPeak.peakDays} days at span ${bestPeak.span}, the closest of any span; ${at(peakRows, 0.05, 'peakDays')} days at 0.05, and ${Math.min(...wide)} to ${Math.max(...wide)} days at 0.5 and above. `
    + `Picking each series' span by held-out error came within ${pct(sim.cvRegretMedian - 1, 0)} of the truly best span's error at the median series (${pct(sim.cvRegretP90 - 1, 0)} at the 90th percentile). `
    + `The latest weeks are uncertain at every span: once ${R.settings.revisionDays / 7} more weeks of data arrive, the trend at the last date moves by a median ${pct(at(revRows, R.current.site, 'revision'), 0)} of the series mean at ${R.current.site} `
    + `(${pct(Math.min(...revs), 0)} to ${pct(Math.max(...revs), 0)} across spans).`;
  dataTable($('ls-peaks-table'), [{ key: 'span', label: 'Span' }, { key: 'peakDays', label: 'Peak date off by (days)' }, { key: 'peakHeight', label: 'Peak height off by (share)' },
    { key: 'rmse', label: 'Error vs true curve (÷ mean)' }, { key: 'revision', label: 'Latest trend moves (÷ mean)' }],
  peakRows.map((p) => ({ ...p, peakHeight: p.peakHeight == null ? null : Number(p.peakHeight.toFixed(3)), revision: at(revRows, p.span, 'revision') })), { file: 'loess-span-peaks' });

  // (e2) Checked against clinical peaks.
  draws.push(clinical($, R, entry));

  // (f) Benchmarks.
  const benchCols = (k) => [{ key: 'label', label: 'Smoother' }, { key: 'setting', label: 'Best setting' }, { key: 'ratio', label: 'Median error vs LOESS' },
    { key: 'share', label: 'Series ≥10% better' }, { key: 'log', label: 'Log-scale error vs LOESS' }, { key: 'rev', label: 'Latest trend moves' },
    ...(k === 'site' ? [{ key: 'peakDays', label: 'Peak date off (days, sim.)' }, { key: 'peakHeight', label: 'Peak height off (sim.)' }] : []), { key: 'verdict', label: 'Passes the bar' }];
  const setting = (b) => (b.param === 'span' ? `span ${b.setting}` : b.param.includes('days') ? `${b.setting} days` : `${b.param} ${b.setting}`);
  const benchRows = (k) => R.benchmarks[k].map((b) => ({
    label: b.label, setting: setting(b), ratio: b.method === 'loess2' ? 'baseline' : signed(b.medianRatio - 1), share: b.method === 'loess2' ? '–' : pct(b.shareBetter10, 0),
    log: b.method === 'loess2' ? 'baseline' : signed(b.medianRatioLog - 1), rev: pct(b.revision, 0),
    peakDays: b.sim?.peakDays, peakHeight: b.sim ? pct(Math.exp(b.sim.peakHeight) - 1, 0) : null,
    verdict: b.method === 'loess2' ? '–' : b.passes ? 'Yes' : 'No', cls: b.passes ? 'analysis-pass' : b.method === 'loess2' ? 'analysis-base' : '',
  }));
  for (const k of kinds) {
    const el = $(`ls-bench-${k}`);
    el.innerHTML = `${table(benchCols(k), benchRows(k))}<div id="ls-bench-${k}-csv"></div>`;
    dataTable($(`ls-bench-${k}-csv`), benchCols(k), benchRows(k), { file: `loess-span-benchmarks-${k}`, title: 'Show as data table' });
  }
  const logB = R.benchmarks.site.find((b) => b.method === 'log');
  $('ls-bench-text').textContent = `Negative is better than LOESS. `
    + (logB ? `LOESS on the log scale has much lower error measured on the log scale (${signed(logB.medianRatioLog - 1, 0)}), which suits fold changes, but gets peak heights further off (${pct(Math.exp(logB.sim.peakHeight) - 1, 0)} vs ${pct(Math.exp(R.benchmarks.site[0].sim.peakHeight) - 1, 0)}). ` : '')
    + 'Peak columns come from the simulation, single sites only.';

  // (g) Method.
  const blockRows = R.blocks.site.map((b, i) => ({ block: b.block === 1 ? '1 day (ordinary)' : `${b.block} days`, site: b.recommended, combined: R.blocks.combined?.[i]?.recommended, regret: pct(sim.blocks[i].regretMedian - 1, 0) }));
  const mode = (counts) => spans[counts.indexOf(Math.max(...counts))];
  const rep = R.replicate;
  $('ls-method').innerHTML = `
    <p><strong>Held-out error.</strong> For each series, the dates are cut into ${R.settings.block}-day blocks dealt into ${R.settings.folds} folds. Each fold in turn is hidden, the curve is fitted on the rest with the dashboard's own LOESS (degree 2), and the squared error on the hidden dates is added up.
      Blocks rather than single dates, because neighbouring samples are alike and hiding one date at a time rewards curves that chase noise.
      A span is "as good as the best" when its error is within one standard error (across folds) of the lowest.
      The recommended default is the span that is as good as the best in the most series; a paired bootstrap over series says whether it beats the current default or ties with it.</p>
    <p><strong>Block size.</strong> The recommended span with other block sizes, and how close each block size's choice came to the truly best span in the simulation (median extra error):</p>
    ${table([{ key: 'block', label: 'Block' }, { key: 'site', label: KINDS.site }, { key: 'combined', label: KINDS.combined }, { key: 'regret', label: 'Extra error (sim.)' }], blockRows)}
    <p><strong>Simulation.</strong> ${sim.series} single-site series of SARS-CoV-2, influenza A and B and RSV with at least 100 dates were re-created with a known true curve (waves yearly for flu and RSV, every 3 to 7 months for SARS-CoV-2) at the same dates,
      with noise as large as each series' own (median log spread ${sim.sigmaMedian}), correlated from one sample to the next as in the real data (median ${sim.rhoMedian}), and occasional spikes.</p>
    <p><strong>Textbook selectors.</strong> GCV and AICc, which assume independent noise, most often pick ${mode(R.span.site.gcvCounts)} and ${mode(R.span.site.aiccCounts)} at single sites: smaller than held-out blocks pick. Shown in the series CSV for reference, not used.</p>
    <p><strong>Replicates.</strong> ${rep.series} single-site series have two or more values on at least 30 dates. Fitting on one value per date and scoring on another picks 0.05 in ${pct(rep.bestCounts[0] / rep.series, 0)} of them:
      replicates share their sample's noise, so they measure lab precision, not the trend. Not used for the recommendation.</p>
    <p><strong>Caveats.</strong> Errors are on the data's own scale, so peaks weigh most. Series with fewer than ${R.settings.minDates} dates or ${R.settings.minNonzero} values above 0 are left out.
      Combined series are the city and province means the dashboard draws. With few dates, the smallest spans fit each point from 3 or 4 neighbours, where the dashboard's curve becomes unstable.
      The data is frozen at ${new Date(R.dataAsOf).toISOString().slice(0, 10)} and the analysis is not rerun with the dashboard.</p>
    <p><a href="${DIR}series.csv" download>Every series' results (CSV)</a> · <a href="${SOURCE_URL}/blob/main/analysis/loess-span/README.md">Method and how to rerun (README)</a></p>`;

  await Promise.all(draws);
}
