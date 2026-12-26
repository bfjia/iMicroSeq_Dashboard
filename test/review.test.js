// Numbers of the verification of 2026-12-26 that the analysis pages quote: they must agree with its result files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { REVIEW } from '../public/js/analysis-wave-characteristics.js';

const ROOT = join(import.meta.dirname, '..');
const json = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8')), text = (f) => readFileSync(join(ROOT, f), 'utf8'), D = 'analysis/review-2026-12-26/';
const pct = (v) => Math.round(100 * v), ends = (a) => [Math.min(...a), Math.max(...a)];
const runs = ['independent.json', 'independent-3.json'].flatMap((f) => Object.values(json(D + f).scenes));

test('verification: quoted ranges agree with the independent simulations', () => {
  const spline = runs.map((r) => 1 - r.methods.reml.vsLoess.est), win = runs.map((r) => r.methods.winner.vsReml.est - 1);
  assert.equal(runs.length, REVIEW.runs);
  assert.deepEqual(ends(spline).map(pct), REVIEW.spline);
  assert.equal(win.filter((v) => v > 0).length, REVIEW.winnerWorseRuns);
  assert.deepEqual(ends(win.filter((v) => v > 0)).map(pct), REVIEW.winnerWorse);
  assert.deepEqual(ends(win.filter((v) => v < 0).map((v) => -v)).map(pct), REVIEW.winnerBetter);
});

test('verification: weight of misleading records and midpoint', () => {
  const W = Object.entries(json(D + 'evolution.json').weight).map(([w, r]) => [100 * w, r]).sort((a, b) => a[0] - b[0]), i = W.findIndex(([, r]) => r <= 0.9), [[a, p], [b, q]] = [W[i - 1], W[i]];
  assert.equal(Math.round(a + ((b - a) * (p - 0.9)) / (p - q)), REVIEW.weight);
  const m = json(D + 'midpoint.json')['Influenza and RSV: LOESS 196 d']['ratio (95% CI)'].match(/[\d.]+/g).map(Number);
  m.forEach((v, k) => assert.ok(Math.abs(v - REVIEW.midpoint[k]) <= 0.0051, `${v}`));
});

test('wave characteristics: quoted width of the accepted range is that of the LOESS span analysis', () => {
  const width = json('public/analysis/loess-span/results.json').span.site.zoneWidthMedian;
  assert.ok(text('public/js/analysis-wave-characteristics.js').includes(`median width of the accepted range ${width}`));
});
