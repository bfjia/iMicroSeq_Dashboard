// Wave characteristics analysis: smoothers, wave detection, matching, and the page's helpers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { METHODS, waves, match, compare, covered, daily, whittaker } from '../analysis/wave-characteristics/lib.mjs';
import { floorShare } from '../analysis/wave-characteristics/sim.mjs';
import { ranked, byId, decisionText, settingText, signedNum, swarmCounts, CANDIDATES, REFERENCES } from '../public/js/analysis-wave-characteristics.js';

const R = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'wave-characteristics', 'results.json'), 'utf8'));
const bump = (t) => 0.02 + Math.exp(-0.5 * ((t - 150) / 20) ** 2) + 0.6 * Math.exp(-0.5 * ((t - 350) / 25) ** 2);

test('waves: two known waves, with peak date, half-rise crossings and duration', () => {
  const w = waves(daily(0, 500).map(bump), 0, 2);
  assert.deepEqual(w.map((v) => v.peak), [150, 350]);
  assert.ok(Math.abs(w[0].dur - 2 * 20 * Math.sqrt(2 * Math.LN2)) < 0.5, `${w[0].dur}`);
  assert.ok(Math.abs(w[0].mid - 150) < 0.2 && w[0].on25 < w[0].on50);
});

test('waves: prominence below the fold, small waves and a maximum on an end are not waves', () => {
  assert.equal(waves([1, 5, 4, 5.5, 1], 0, 2).length, 1); // dip of 4 between 5 and 5.5
  assert.equal(waves([1, 100, 1, 5, 1], 0, 2).length, 1); // second is 5% of the maximum
  assert.equal(waves([1, 2, 3, 4], 0, 2).length, 0);
  assert.equal(waves([0, 0, 0], 0, 2).length, 0);
});

test('match and compare: GOSPA cost, 21 d per missed or false wave', () => {
  assert.deepEqual(match([100, 200], [105, 300]), [[0, 0]]);
  const W = (...p) => p.map((peak) => ({ peak }));
  const c = compare(W(100, 200), W(105, 300));
  assert.deepEqual([c.cost, c.miss, c.extra, c.n], [5 + 21 + 21, 1, 1, 2]);
  assert.equal(compare(W(100, 200), W()).cost, 42);
  assert.equal(compare(W(100), W(105, 300), (d) => d < 250).cost, 5); // uncovered false wave left out
});

test('covered: ends of the record and gaps over 21 days', () => {
  const ok = covered([...daily(0, 100), ...daily(130, 300)]);
  assert.deepEqual([10, 50, 90, 120, 170, 290].map(ok), [false, true, false, false, true, false]);
});

test('every smoother at its chosen setting recovers noise-free waves sampled weekly', () => {
  const x = daily(0, 71).map((i) => 7 * i), y = x.map(bump);
  for (const [m, M] of Object.entries(METHODS)) {
    const c = byId(R, m), w = waves(M.fit(x, y, c.setting, c.kappa), 0, 2).map((v) => v.peak);
    assert.equal(w.length, 2, `${m}: ${w}`);
    assert.ok(Math.abs(w[0] - 150) <= 7 && Math.abs(w[1] - 350) <= 7, `${m}: ${w}`);
  }
});

test('whittaker: a straight line is unchanged by any penalty', () => {
  const x = [0, 3, 10, 20], f = whittaker(x, x.map((v) => 2 * v + 1), [1, 1, 1, 1], 0, 21, 1e4).f;
  f.forEach((v, i) => assert.ok(Math.abs(v - (2 * i + 1)) < 1e-3, `${i}: ${v}`));
});

test('floorShare: zeros or a repeated low constant are non-detects', () => {
  assert.equal(floorShare([0, 0, 1, 2]).share, 0.5);
  assert.deepEqual(floorShare([0.01, 0.01, 5, 6, 7, 8]), { floor: 0.01, share: 1 / 3 });
  assert.equal(floorShare(daily(1, 50)).share, 0);
});

test('page: results complete, sentences built from them, references cited in range', () => {
  assert.equal(ranked(R).length, R.methods.length);
  assert.ok(byId(R, R.bestLoess) && byId(R, 'span0.2'));
  assert.ok(decisionText(R).every((s) => !/NaN|undefined|–\)/.test(s)), decisionText(R).join(' '));
  assert.equal(settingText({ unit: 'log10 λ', setting: 4 }), 'log10 λ = 4');
  assert.equal(signedNum(-2.04), '−2.0');
  const src = readFileSync(join(import.meta.dirname, '..', 'public', 'js', 'analysis-wave-characteristics.js'), 'utf8');
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(src.includes(`[${i}]`), `reference ${i} not cited`);
});

test('screened methods: counts add up and every kept method has a name', () => {
  const W = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'wave-characteristics', 'swarm.json'), 'utf8')), n = swarmCounts(W);
  assert.equal(n.poor + n.rest + n.kept, n.tested);
  assert.ok(W.methods.every((m) => CANDIDATES[m.id]));
});
