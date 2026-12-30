// Variant takeovers & clinical Ct/JSD validation: rules, chance/shift null, clinical helpers, privacy checks, and page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  day, iso, parseClades, parseClinical, byProvince, clinicalByProvince, takeovers, isOrdered, dominant,
  ctWindow, ctRebound, jsdAt, seqSurge, longestRun, chanceHit, chanceSwitch, shiftNull,
  excess, clusterMean, signTest, spearman, OTHER, NO_PROVINCE,
} from '../analysis/variant-takeovers/lib.mjs';
import {
  REFERENCES, VARIANTS, variantName, byId, points, groupOrder, takeoverRows, labelRows,
  methodCompRows, measureRows, clinicalRows, samplingRows, takeoverEffectRows, sensRows, provinceRows,
  excessRows, timelineSpec, ctProfileSpec, excessSpec, exampleSpec, markup,
} from '../public/js/analysis-variant-takeovers.js';

const ROOT = join(import.meta.dirname, '..');
const R = JSON.parse(readFileSync(join(ROOT, 'public/analysis/variant-takeovers/results.json'), 'utf8'));
const CLADE_CSV = readFileSync(join(ROOT, 'analysis/variant-takeovers/clade-weekly.csv'), 'utf8');
const CLIN_CSV = readFileSync(join(ROOT, 'analysis/variant-takeovers/clinical-weekly.csv'), 'utf8');

test('weekly clade & clinical tables: partition each province-week, suppress small Ct cells, no individual records', () => {
  const rows = parseClades(CLADE_CSV);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['baseN', 'baseTotal', 'group', 'n', 'province', 'total', 'week']);
  const by = Object.groupBy(rows, (r) => `${r.province}|${r.week}`);
  for (const [k, rs] of Object.entries(by)) {
    assert.equal(rs.reduce((a, b) => a + b.n, 0), rs[0].total, k);
    assert.equal(rs.reduce((a, b) => a + b.baseN, 0), rs[0].baseTotal, k);
    assert.equal(new Set(rs.map((r) => r.group)).size, rs.length, k);
  }
  assert.ok(rows.every((r) => r.n > 0 && Number.isInteger(r.n) && r.baseN >= 0 && r.baseN <= r.n));
  assert.equal(rows.filter((r) => r.province === NO_PROVINCE).length > 0, true);

  const clin = parseClinical(CLIN_CSV);
  assert.deepEqual(Object.keys(clin[0]).sort(), ['baselineN', 'ctMean', 'ctN', 'ctSd', 'jsd', 'province', 'week']);
  // Privacy suppression: Ct statistics must be absent whenever ctN < 10
  for (const r of clin) {
    if (r.ctMean != null) assert.ok(r.ctN >= 10 && r.ctMean > 5 && r.ctMean < 45);
    else assert.equal(r.ctN, 0);
    if (r.jsd != null) assert.ok(r.jsd >= 0 && r.jsd <= 1.0001);
  }
});

test('takeover rule: needs rise from below low share, counts once, ignores thin weeks, supports baseline filter', () => {
  const mk = (shares, total = 100) => byProvince(shares.flatMap(([w, g, s]) => [
    { province: 'X', week: day(w), group: g, n: Math.round(s * total), baseN: Math.round(s * total), total, baseTotal: total },
    { province: 'X', week: day(w), group: OTHER, n: total - Math.round(s * total), baseN: total - Math.round(s * total), total, baseTotal: total },
  ]), 10).X;
  const up = mk([['2021-01-07', 'A', 0.1], ['2021-01-14', 'A', 0.3], ['2021-01-21', 'A', 0.6], ['2021-01-28', 'A', 0.9]]);
  const T = takeovers(up);
  assert.equal(T.length, 1);
  assert.equal(iso(T[0].date), '2021-01-21');
  assert.ok(T[0].fine > day('2021-01-14') && T[0].fine <= day('2021-01-21'));
  assert.equal(takeovers(mk([['2021-01-07', 'A', 0.9], ['2021-01-14', 'A', 0.95]])).length, 0);
  const twice = [['2021-01-07', 'A', 0.1], ['2021-01-14', 'A', 0.8], ['2021-01-21', 'A', 0.1], ['2021-01-28', 'A', 0.8]];
  assert.equal(takeovers(mk(twice)).length, 1);
  assert.equal(takeovers(mk(twice), { repeat: true }).length, 2);
  assert.equal(takeovers(mk([['2021-01-07', OTHER, 0.1], ['2021-01-14', OTHER, 0.9]])).length, 0);
});

test('dominant: largest share in nearest week within window', () => {
  const P = byProvince([
    { province: 'X', week: day('2022-01-06'), group: 'A', n: 7, baseN: 7, total: 10, baseTotal: 10 },
    { province: 'X', week: day('2022-01-06'), group: 'B', n: 3, baseN: 3, total: 10, baseTotal: 10 },
    { province: 'X', week: day('2022-02-03'), group: 'B', n: 9, baseN: 9, total: 10, baseTotal: 10 },
    { province: 'X', week: day('2022-02-03'), group: 'A', n: 1, baseN: 1, total: 10, baseTotal: 10 },
  ], 10).X;
  assert.equal(dominant(P, day('2022-01-08')).group, 'A');
  assert.equal(dominant(P, day('2022-02-01')).group, 'B');
  assert.equal(dominant(P, day('2022-06-01')), null);
});

test('clinical weekly helpers: Ct rebound, JSD lookup, baseline surge', () => {
  const rows = [
    { week: 100, jsd: 0.4, ctN: 20, ctMean: 19.0, baselineN: 10 },
    { week: 120, jsd: 0.6, ctN: 20, ctMean: 19.5, baselineN: 20 },
    { week: 150, jsd: 0.1, ctN: 20, ctMean: 21.0, baselineN: 50 },
    { week: 170, jsd: 0.1, ctN: 20, ctMean: 21.5, baselineN: 10 },
  ];
  assert.ok(Math.abs(ctWindow(rows, 90, 130, 15) - 19.25) < 1e-9);
  assert.ok(ctRebound(rows, 140, 15) > 1.5);
  assert.equal(jsdAt(rows, 118, 14), 0.6);
  assert.equal(jsdAt(rows, 300, 14), null);
  assert.equal(seqSurge(rows, 150), null); // fewer than 12 weeks in ±84 d
});

test('chance & time shift: preserves exact interior interval lengths without introducing a boundary gap', () => {
  assert.equal(chanceHit(0, [50], 0, 100), 0);
  assert.equal(chanceHit(100, [50], 0, 100), 1);
  assert.ok(chanceHit(10, [50], 0, 100) < chanceHit(30, [50], 0, 100));
  assert.equal(chanceSwitch(20, () => 'A', 0, 100), 0);
  assert.ok(chanceSwitch(20, (d) => (d < 50 ? 'A' : 'B'), 0, 100) > 0);
  const one = shiftNull([10, 30], [100], 0, 200);
  assert.equal(one.observed, 0);
  assert.ok(Math.abs(one.expected - 19 / 200) < 1e-12, `expected 19/200, got ${one.expected}`);
  assert.equal(shiftNull([10], [50], 0, 200), null);
});

test('isOrdered, longestRun, excess, clusterMean, signTest, spearman', () => {
  const rank = new Map([['Alpha', 0], ['Delta', 1], ['BA.1*', 2], ['BA.2*', 3]]);
  assert.equal(isOrdered([{ group: 'Alpha' }, { group: 'Local' }, { group: 'BA.1*' }, { group: 'BA.2*' }], rank), true);
  assert.equal(isOrdered([{ group: 'BA.1*' }, { group: 'BA.2*' }, { group: 'Delta' }], rank), false);
  assert.deepEqual(longestRun(0, 10, (d) => d !== 3), [4, 10]);
  assert.equal(excess([{ hit: true, chance: 0.5 }, { hit: false, chance: 0.5 }]).excess, 0);
  assert.equal(clusterMean([1, 2, 3]).mean, 2);
  assert.equal(signTest([1, 1, 1, 1, 1]).p, 2 / 32);
  assert.ok(Math.abs(spearman([1, 2, 3, 4], [10, 20, 30, 40]) - 1) < 1e-9);
});

test('results: counts consistent, extended through 2026, discordant waves and sampling checks present', () => {
  assert.equal(R.counts.takeovers, R.provinces.filter((p) => p.used).reduce((n, p) => n + p.takeovers.length, 0));
  assert.ok(R.counts.period[1] >= '2026-01-01', `expected takeovers through 2026, got ${R.counts.period[1]}`);
  assert.equal(R.provinces.find((p) => p.name === 'Prince Edward Island').ordered, false);
  assert.ok(R.synchrony.medianSd > 0 && R.synchrony.groups.length >= 12);
  assert.equal(R.counts.sites, R.sites.length);
  assert.equal(R.methods.length, 4);
  for (const m of R.methods) {
    assert.equal(m.waves, R.sites.reduce((n, s) => n + s.waves[m.id], 0));
    assert.ok(m.unlabelled <= 1);
    assert.equal(m.labels.reduce((n, o) => n + o.n, 0) + m.unlabelled, m.waves);
    assert.ok(Math.abs(m.hit.excess - (m.hit.observed - m.hit.expected)) < 1e-3);
  }
  assert.equal(byId(R, 'reml').unlabelled, 0);
  assert.equal(byId(R, 'loess').unlabelled, 0);
  const ex = R.clinical.discordant.find((d) => d.id === 'extra_reml');
  assert.ok(ex.waves > 200 && ex.ct.excess > 0.15 && ex.jsd.excess > 0.08);
  assert.equal(R.sampling.methods.length, 4);
  assert.ok(R.sampling.methods.find((m) => m.id === 'reml').changeShare < -0.2);
});

test('page: helpers cover the data, charts valid, text complete, references cited', () => {
  assert.equal(variantName('B.1.1.7'), 'Alpha (B.1.1.7)');
  assert.equal(variantName('KP.3.1.1*'), 'KP.3.1.1*');
  assert.equal(points(0.0217), '+2.2');
  assert.equal(points(-0.0217), '\u22122.2');
  assert.equal(methodCompRows(R).length, 4);
  assert.equal(clinicalRows(R).length, 8);
  assert.equal(samplingRows(R).length, 4);
  assert.equal(takeoverRows(R).length, R.counts.takeovers);
  assert.equal(provinceRows(R).length, R.byProvince.length);
  assert.equal(sensRows(R).length, R.sensitivity.length);
  assert.equal(measureRows(R, 'reml').length, 5);
  assert.equal(excessRows(R).length, 10);
  const specs = JSON.stringify([timelineSpec(R), ctProfileSpec(R), excessSpec(R), exampleSpec(R.example, false)]);
  assert.doesNotMatch(specs, /undefined|NaN/);
  const html = markup(R, { ranAt: R.ranAt })
    + JSON.stringify([methodCompRows(R), clinicalRows(R), samplingRows(R), takeoverRows(R), labelRows(R), measureRows(R, 'reml'), measureRows(R, 'loess'), takeoverEffectRows(R), sensRows(R), provinceRows(R)]);
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});

test('index: variant-takeovers is listed first and matches results title', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'public/analysis/index.json'), 'utf8'));
  assert.equal(list[0].id, 'variant-takeovers');
  assert.equal(list[0].title, R.title);
  assert.equal(new Set(list.map((a) => a.id)).size, list.length);
});
