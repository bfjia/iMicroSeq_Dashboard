// Variant takeovers analysis: the takeover rule, the chance calculations, the cluster statistics, and the page.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  day, iso, parseWeekly, byProvince, takeovers, dominant, longestRun,
  chanceHit, chanceSwitch, shiftNull, excess, clusterMean, signTest, OTHER, NO_PROVINCE,
} from '../analysis/variant-takeovers/lib.mjs';
import {
  REFERENCES, VARIANTS, variantName, byId, points, groupOrder, takeoverRows, labelRows,
  measureRows, takeoverEffectRows, sensRows, provinceRows, excessRows, timelineSpec, excessSpec, exampleSpec, markup,
} from '../public/js/analysis-variant-takeovers.js';

const ROOT = join(import.meta.dirname, '..');
const R = JSON.parse(readFileSync(join(ROOT, 'public/analysis/variant-takeovers/results.json'), 'utf8'));
const CSV = readFileSync(join(ROOT, 'analysis/variant-takeovers/lineage-weekly.csv'), 'utf8');

test('weekly counts: groups partition each province-week, and no individual records are present', () => {
  const rows = parseWeekly(CSV);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['group', 'n', 'province', 'total', 'week']);
  const by = Object.groupBy(rows, (r) => `${r.province}|${r.week}`);
  for (const [k, rs] of Object.entries(by)) {
    assert.equal(rs.reduce((a, b) => a + b.n, 0), rs[0].total, k);     // counts add up to the week total
    assert.equal(new Set(rs.map((r) => r.group)).size, rs.length, k);  // each group once
  }
  assert.ok(rows.every((r) => r.n > 0 && Number.isInteger(r.n)));
  assert.equal(rows.filter((r) => r.province === NO_PROVINCE).length > 0, true);
});

test('takeover rule: needs a rise from below the low share, counts once, and ignores thin weeks', () => {
  const mk = (shares, total = 100) => byProvince(shares.flatMap(([w, g, s]) => [
    { province: 'X', week: day(w), group: g, n: Math.round(s * total), total },
    { province: 'X', week: day(w), group: OTHER, n: total - Math.round(s * total), total },
  ]), 10).X;
  // a straight rise: one takeover, dated at the first week at or above 50%
  const up = mk([['2021-01-07', 'A', 0.1], ['2021-01-14', 'A', 0.3], ['2021-01-21', 'A', 0.6], ['2021-01-28', 'A', 0.9]]);
  const T = takeovers(up);
  assert.equal(T.length, 1);
  assert.equal(iso(T[0].date), '2021-01-21');
  assert.ok(T[0].fine > day('2021-01-14') && T[0].fine <= day('2021-01-21')); // crossing interpolated inside the step
  // already dominant from the start: no takeover, because it was never rare
  assert.equal(takeovers(mk([['2021-01-07', 'A', 0.9], ['2021-01-14', 'A', 0.95]])).length, 0);
  // falls back below a quarter and returns: once by default, twice with repeat
  const twice = [['2021-01-07', 'A', 0.1], ['2021-01-14', 'A', 0.8], ['2021-01-21', 'A', 0.1], ['2021-01-28', 'A', 0.8]];
  assert.equal(takeovers(mk(twice)).length, 1);
  assert.equal(takeovers(mk(twice), { repeat: true }).length, 2);
  // a week under the minimum is skipped: the 60% week does not count
  const thin = byProvince([
    { province: 'X', week: day('2021-01-07'), group: 'A', n: 1, total: 10 }, { province: 'X', week: day('2021-01-07'), group: OTHER, n: 9, total: 10 },
    { province: 'X', week: day('2021-01-14'), group: 'A', n: 3, total: 5 }, { province: 'X', week: day('2021-01-14'), group: OTHER, n: 2, total: 5 },
    { province: 'X', week: day('2021-01-21'), group: 'A', n: 8, total: 10 }, { province: 'X', week: day('2021-01-21'), group: OTHER, n: 2, total: 10 },
  ], 10).X;
  assert.deepEqual(takeovers(thin).map((t) => iso(t.date)), ['2021-01-21']);
  // the unnamed group never takes over
  assert.equal(takeovers(mk([['2021-01-07', OTHER, 0.1], ['2021-01-14', OTHER, 0.9]])).length, 0);
});

test('dominant: the largest share in the nearest week with enough sequences, or nothing', () => {
  const P = byProvince([
    { province: 'X', week: day('2022-01-06'), group: 'A', n: 7, total: 10 }, { province: 'X', week: day('2022-01-06'), group: 'B', n: 3, total: 10 },
    { province: 'X', week: day('2022-02-03'), group: 'B', n: 9, total: 10 }, { province: 'X', week: day('2022-02-03'), group: 'A', n: 1, total: 10 },
  ], 10).X;
  assert.equal(dominant(P, day('2022-01-08')).group, 'A');
  assert.equal(dominant(P, day('2022-02-01')).group, 'B');
  assert.equal(dominant(P, day('2022-01-08')).share, 0.7);
  assert.equal(dominant(P, day('2022-06-01')), null); // no week within 21 days
});

test('chance: exact share of placements, rising with the length of the interval', () => {
  const T = [50];
  assert.equal(chanceHit(0, T, 0, 100), 0);
  assert.equal(chanceHit(100, T, 0, 100), 1);
  assert.ok(chanceHit(10, T, 0, 100) < chanceHit(30, T, 0, 100));
  assert.equal(chanceHit(200, T, 0, 100), null); // longer than the window
  // two takeovers close together are worth less than two far apart
  assert.ok(chanceHit(20, [40, 45], 0, 100) < chanceHit(20, [20, 80], 0, 100));
  // labels: a constant label can never switch; a label that changes once can
  assert.equal(chanceSwitch(20, () => 'A', 0, 100), 0);
  assert.ok(chanceSwitch(20, (d) => (d < 50 ? 'A' : 'B'), 0, 100) > 0);
  assert.equal(chanceSwitch(20, () => null, 0, 100), null);
});

test('time shift: keeps the spacing of the peaks and averages over every shift', () => {
  const S = shiftNull([10, 60, 110], [50, 100], 0, 200);
  assert.equal(S.n, 2);
  assert.equal(S.observed, 1);              // both gaps hold a takeover
  assert.ok(S.expected > 0 && S.expected < 1);
  assert.equal(shiftNull([10], [50], 0, 200), null); // one peak gives no interval
  assert.equal(shiftNull([10, 60], [], 0, 200).observed, 0);
});

test('longest run: the longest stretch of usable days inside the bounds', () => {
  assert.deepEqual(longestRun(0, 10, () => true), [0, 10]);
  assert.deepEqual(longestRun(0, 10, (d) => d !== 3), [4, 10]);
  assert.equal(longestRun(0, 10, () => false), null);
});

test('excess, cluster mean and sign test', () => {
  assert.deepEqual(excess([]), { n: 0, observed: null, expected: null, excess: null });
  const e = excess([{ hit: true, chance: 0.5 }, { hit: false, chance: 0.5 }, { hit: true, chance: null }]);
  assert.equal(e.n, 2);
  assert.equal(e.observed, 0.5);
  assert.equal(e.excess, 0);
  const c = clusterMean([1, 2, 3]);
  assert.equal(c.mean, 2);
  assert.ok(c.ci[0] < 2 && c.ci[1] > 2);
  assert.equal(clusterMean([5]).mean, 5);
  assert.equal(signTest([1, 1, 1, 1, 1]).p, 2 / 32);   // all five one way
  assert.equal(signTest([1, -1]).p, 1);
  assert.equal(signTest([0, 0]).p, null);
});

test('results: the analysis reproduces its own stated counts', () => {
  assert.equal(R.counts.takeovers, R.provinces.filter((p) => p.used).reduce((n, p) => n + p.takeovers.length, 0));
  assert.ok(R.provinces.filter((p) => p.used).every((p) => p.ordered));
  assert.equal(R.counts.sites, R.sites.length);
  assert.equal(R.counts.provinces, new Set(R.sites.map((s) => s.province)).size);
  for (const m of R.methods) {
    assert.equal(m.waves, R.sites.reduce((n, s) => n + s.waves[m.id], 0));
    assert.equal(m.unlabelled, 0);
    assert.equal(m.labels.reduce((n, o) => n + o.n, 0), m.waves);
    assert.ok(m.hit.observed >= 0 && m.hit.observed <= 1 && m.hit.expected > 0 && m.hit.expected < 1);
    assert.ok(Math.abs(m.hit.excess - (m.hit.observed - m.hit.expected)) < 1e-3);
  }
  // the spline finds more waves than the LOESS, and so has shorter intervals between them
  const A = byId(R, 'reml'), B = byId(R, 'loess');
  assert.ok(A.waves > B.waves && A.medianInterval < B.medianInterval);
  // every takeover named in a label or a breakdown is a group that really took over
  const groups = new Set(R.provinces.flatMap((p) => p.takeovers.map((t) => t.group)));
  for (const o of A.byTakeover) assert.ok(groups.has(o.group), o.group);
});

test('page: helpers cover the data, text complete, references cited', () => {
  assert.ok(Object.keys(VARIANTS).every((g) => /^[A-Z]+(\.\d+)*(-like)?$/.test(g)));
  assert.equal(variantName('B.1.1.7'), 'Alpha (B.1.1.7)');
  assert.equal(variantName('BA.1'), 'BA.1');
  assert.equal(points(0.0217), '+2.2');
  assert.equal(points(-0.0217), '\u22122.2');
  assert.equal(points(0), '0.0');
  const order = groupOrder(R);
  assert.equal(order[0], 'B.1.1.7');                      // Alpha first
  assert.equal(order.at(-1), 'JN.1*');                    // JN.1 last
  assert.ok(['BA.1', 'BA.2', 'BA.5'].every((g, i, a) => !i || order.indexOf(g) > order.indexOf(a[i - 1])));
  assert.equal(new Set(order).size, order.length);
  assert.equal(takeoverRows(R).length, R.counts.takeovers);
  assert.equal(provinceRows(R).length, R.byProvince.length);
  assert.equal(sensRows(R).length, R.sensitivity.length);
  assert.equal(takeoverEffectRows(R).length, byId(R, 'reml').byTakeover.length);
  assert.equal(measureRows(R, 'reml').length, 4);
  assert.ok(labelRows(R).length >= byId(R, 'reml').labels.length);
  assert.equal(excessRows(R).length, 8);
  const specs = JSON.stringify([timelineSpec(R), excessSpec(R), exampleSpec(R.example, false)]);
  assert.doesNotMatch(specs, /undefined|NaN/);
  const html = markup(R, { ranAt: R.ranAt })
    + JSON.stringify([takeoverRows(R), labelRows(R), measureRows(R, 'reml'), measureRows(R, 'loess'), takeoverEffectRows(R), sensRows(R), provinceRows(R)]);
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});

test('index: the analysis is listed first and its page module exists', () => {
  const list = JSON.parse(readFileSync(join(ROOT, 'public/analysis/index.json'), 'utf8'));
  assert.equal(list[0].id, 'variant-takeovers');
  assert.equal(list[0].title, R.title);
  assert.equal(new Set(list.map((a) => a.id)).size, list.length);
});
