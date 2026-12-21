import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { loessPredict, robustLoessPredict, blockFolds, oneSe, cvScore, rng } from '../analysis/loess-span/lib.mjs';
import { loess } from '../public/js/viral.js';
import { pick } from '../public/js/analysis.js';
import {
  zoneRanges, rangeText, spansText, lengthBins, seriesDays, seriesNames, seriesKey, siteSentence, median, pct, signed,
} from '../public/js/analysis-loess-span.js';

const ROOT = join(import.meta.dirname, '..');

// Sorted unique day numbers with uneven gaps, and noisy wave values.
function fakeSeries(n, seed) {
  const r = rng(seed);
  const x = [];
  for (let d = 0; x.length < n; d += 1 + Math.floor(r() * 9)) x.push(d);
  const y = x.map((d) => 100 + 80 * Math.sin(d / 40) + 30 * r());
  return { x, y };
}

test('loessPredict matches the dashboard loess() wherever each local fit has enough points (trend clamped at 0, as withTrend)', () => {
  for (const [n, span, seed] of [[60, 0.2, 1], [120, 0.1, 2], [45, 0.5, 3], [200, 0.05, 4], [80, 1, 5]]) {
    const { x, y } = fakeSeries(n, seed);
    const mine = loessPredict(x, y, x, { span }).fit;
    const theirs = loess(x, y, span).map((v) => Math.max(0, v));
    mine.forEach((v, i) => assert.ok(Math.abs(v - theirs[i]) <= 1e-6 * Math.max(1, Math.abs(theirs[i])), `n ${n} span ${span} at ${i}: ${v} vs ${theirs[i]}`));
  }
});

test('loessPredict: a date between two equally distant neighbours with all weights 0 gets their mean, not NaN', () => {
  const x = [0, 2, 4, 6, 8], y = [1, 3, 5, 7, 9];
  // Degree 1, 2 points per fit: at day 1 both neighbours sit exactly at the bandwidth (weight 0).
  assert.deepEqual([...loessPredict(x, y, [1], { span: 0.2, degree: 1 }).fit], [2]);
});

test('robustLoessPredict: finite at the smallest span (fits through the points leave nothing to down-weight)', () => {
  const { x, y } = fakeSeries(40, 7);
  const tr = x.filter((_, i) => i % 3), te = x.filter((_, i) => !(i % 3));
  const fit = robustLoessPredict(tr, y.filter((_, i) => i % 3), te, { span: 0.05 }).fit;
  assert.ok(fit.every(Number.isFinite));
});

test('blockFolds: 14-day blocks dealt to folds in turn, wrapping after k', () => {
  const x = Array.from({ length: 300 }, (_, i) => i + 5);
  const f = blockFolds(x, { block: 14, k: 10 });
  assert.equal(f[0], 0);
  assert.equal(f[13], 0);
  assert.equal(f[14], 1);
  assert.equal(f[139], 9);
  assert.equal(f[140], 0); // block 10 -> fold 0
});

test('cvScore: a perfect predictor scores 0, with one error value per fold', () => {
  const x = Array.from({ length: 100 }, (_, i) => i), y = x.map((v) => 2 * v + 1);
  const s = cvScore(x, y, blockFolds(x), (a, b, c) => c.map((v) => 2 * v + 1));
  assert.equal(s.mse, 0);
  assert.equal(s.se, 0);
});

test('oneSe: best setting and every setting within one standard error of it', () => {
  const z = oneSe([{ value: 0.1, mse: 12, se: 1 }, { value: 0.2, mse: 10, se: 1.5 }, { value: 0.3, mse: 11.5, se: 1 }, { value: 0.4, mse: 11.6, se: 1 }]);
  assert.equal(z.best, 0.2);
  assert.deepEqual(z.zone, [0.2, 0.3]);
  assert.deepEqual([...z.inZone], [0.2, 0.3]);
  // The zone's ends, even when a span inside them is out.
  assert.deepEqual(oneSe([{ value: 1, mse: 1, se: 0.5 }, { value: 2, mse: 3, se: 0 }, { value: 3, mse: 1.2, se: 0 }]).zone, [1, 3]);
});

test('zoneRanges, rangeText, spansText: runs of neighbouring spans in words', () => {
  const spans = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3];
  assert.deepEqual(zoneRanges(spans, [0, 1, 1, 0, 1, 0]), [[0.1, 0.15], [0.25, 0.25]]);
  assert.deepEqual(zoneRanges(spans, [1, 1, 1, 1, 1, 1]), [[0.05, 0.3]]);
  assert.deepEqual(zoneRanges(spans, [0, 0, 0, 0, 0, 0]), []);
  assert.equal(rangeText([[0.1, 0.15], [0.25, 0.25]]), '0.1 to 0.15 and 0.25');
  assert.equal(spansText([[0.05, 0.05]]), 'span 0.05');
  assert.equal(spansText([[0.1, 0.25]]), 'spans 0.1 to 0.25');
});

const S = (o) => ({ kind: 'site', id: 'a', label: 'A', province: 'P', organism: 'Flu', gene: '(blank)', unit: 'C/ml', dates: 100, first: '2024-01-01', last: '2024-12-31', best: 0.2, bestWindow: 140, ...o });

test('lengthBins: median best span and window per kind and length bin', () => {
  assert.equal(seriesDays(S({})), 365);
  const rows = lengthBins([
    S({ last: '2024-06-01', best: 0.4, bestWindow: 100 }), S({ last: '2024-07-01', best: 0.2, bestWindow: 120 }),
    S({ first: '2020-01-01', best: 0.05, bestWindow: 140 }), S({ kind: 'combined', first: '2023-01-02', best: 0.1, bestWindow: 84 }),
  ]);
  assert.deepEqual(rows, [
    { bin: 'Under 1 year', kind: 'Single site', series: 2, span: 0.30000000000000004, window: 110 },
    { bin: '1 to 2 years', kind: 'Combined (city or province)', series: 1, span: 0.1, window: 84 },
    { bin: '3 years or more', kind: 'Single site', series: 1, span: 0.05, window: 140 },
  ]);
});

test('seriesNames: gene and unit only when needed to tell series apart; keys are stable', () => {
  const list = [S({}), S({ organism: 'RSV' }), S({ gene: 'N1' }), S({ gene: 'N1', unit: 'C/L' })];
  assert.deepEqual(seriesNames(list), ['A (gene not provided)', 'A', 'A (N1, C/ml)', 'A (N1, C/L)']);
  assert.equal(seriesKey(list[2]), 'site|a|Flu|N1|C/ml');
});

test('siteSentence: says whether the default is in the zone, and warns when the smallest spans use too few points', () => {
  const spans = [0.05, 0.1, 0.2, 0.3];
  const inZ = siteSentence(S({ best: 0.1, inZone: [0, 1, 1, 0] }), spans, { site: 0.2, combined: 0.1 });
  assert.match(inZ, /Spans 0.1 to 0.2 are within one standard error/);
  assert.match(inZ, /\(0.2\) is among them/);
  assert.doesNotMatch(inZ, /unstable/); // 100 dates: 0.05 -> 5 points
  const out = siteSentence(S({ kind: 'combined', best: 0.3, inZone: [0, 0, 0, 1], dates: 60 }), spans, { site: 0.2, combined: 0.1 });
  assert.match(out, /No other span is within one standard error/);
  assert.match(out, /combined sites \(0.1\) is not/);
  assert.match(out, /span 0.05 fits each point from only 3 neighbours/);
});

test('median, pct, signed', () => {
  assert.equal(median([3, 1, 2, NaN]), 2);
  assert.equal(median([]), null);
  assert.equal(pct(0.728), '72.8%');
  assert.equal(pct(0.5, 0), '50%');
  assert.equal(signed(0.07), '+7%');
  assert.equal(signed(-0.047), '−4.7%');
});

test('analysis page: pick the asked analysis, else the first; ids must be safe module names', () => {
  const list = [{ id: 'loess-span' }, { id: 'other' }, { id: '../x' }];
  assert.equal(pick(list, 'other').id, 'other');
  assert.equal(pick(list, 'nope').id, 'loess-span');
  assert.equal(pick(list, '../x').id, 'loess-span');
  assert.equal(pick([], 'x'), null);
});

test('analysis page: every analysis listed has its page module and results file', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'public/analysis/index.json'), 'utf8'));
  assert.ok(list.length);
  for (const a of list) {
    assert.ok(existsSync(join(ROOT, `public/js/analysis-${a.id}.js`)), a.id);
    const r = JSON.parse(readFileSync(join(ROOT, `public/analysis/${a.id}/results.json`), 'utf8'));
    assert.equal(r.dataAsOf, a.dataAsOf);
    assert.ok(a.title && a.summary && a.ranAt);
  }
  // The span page reads one in-zone flag and one error per span for every series.
  const r = JSON.parse(readFileSync(join(ROOT, 'public/analysis/loess-span/results.json'), 'utf8'));
  for (const s of r.series) assert.ok(s.inZone.length === r.settings.spans.length && s.rel.length === r.settings.spans.length);
});
