// Beta page's second peak method (public/js/vote.js): same waves as the winner of the evolution analysis, whose code the
// analysis scored, and the same choice of other sites.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { H, build } from '../analysis/evolution/arena.mjs';
import { votePeaks, voteWaves, votePeers, canVote } from '../public/js/vote.js';
import { peersFile } from '../scripts/build-viral-loads.mjs';
import { viralSpec, betaSpec } from '../public/js/viral.js';
import { SARS2 } from '../public/js/config.js';

const R = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'evolution', 'results.json'), 'utf8'));
const winner = build(R.champion.code);
const DAY = 86400000, START = 19000, iso = (n) => new Date(n * DAY).toISOString().slice(0, 10);

// Noisy series of waves `every` days apart; floor: share of samples at the detection limit.
function series(seed, { days = 700, step = 4, every = 110, lag = 0, noise = 0.5, floor = 0 } = {}) {
  const r = H.rng(seed), x = [], y = [];
  for (let t = Math.floor(r() * 20); t <= days; t += step + Math.floor(r() * 3)) {
    let v = 0.05;
    for (let c = 60 + lag; c < days + 60; c += every) v += Math.exp(-0.5 * ((t - c) / 16) ** 2);
    x.push(START + t);
    y.push(r() < floor ? 20 : Math.max(floor ? 20 : 0, 1000 * v * Math.exp(noise * H.gauss(r))));
  }
  return { x, y };
}
const rows = ({ x, y }) => x.map((d, i) => ({ date: iso(d), value: y[i] }));

test('votePeaks: same days as the winner of the analysis, with and without other sites', () => {
  const peers = [2, 3, 4].map((s) => series(s, { lag: 5 * s, step: s + 1 }));
  let found = 0;
  for (const [s, p] of [[series(1), []], [series(1), peers], [series(5, { every: 80, noise: 0.8 }), peers.slice(0, 1)], [series(6, { step: 7, floor: 0.2 }), peers], [series(7, { days: 400, every: 170 }), []]]) {
    const want = winner()([...s.x], [...s.y], { peers: p, slopes: null }, H), got = votePeaks(s.x, s.y, p);
    assert.equal(got.length, want.length);
    got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-6, `${v} ${want[i]}`));
    found += got.length;
  }
  assert.ok(found >= 15);
});

test('voteWaves: nothing for short or empty series, none near the ends of the data', () => {
  const s = series(1);
  assert.ok(canVote(rows(s)));
  const w = voteWaves(rows(s), []);
  assert.ok(w.length >= 3 && w.every((p) => p.height > 0 && p.date >= iso(s.x[0] + 28) && p.date <= iso(s.x.at(-1) - 28)));
  assert.deepEqual(voteWaves(rows(series(1, { days: 300 })), []), []);
  assert.deepEqual(voteWaves(rows(s).map((r) => ({ ...r, value: 0 })), []), []);
  assert.deepEqual(voteWaves([], []), []);
});

test('votePeers: at most 8 sites of the same province with 180 shared days, longest overlap first', () => {
  const S = Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, province: i === 11 ? 'B' : 'A', rows: rows(series(i + 1, { days: 400 + 20 * i })) }));
  S.push({ id: 'late', province: 'A', rows: S[0].rows.map((r) => ({ ...r, date: iso(Date.parse(r.date) / DAY + 700) })) });
  const P = votePeers(S);
  assert.equal(P.s0.length, 8);
  assert.ok(!P.s0.includes('s0') && !P.s0.includes('s11') && !P.s0.includes('late'));
  assert.deepEqual([P.s11, P.late], [[], []]);
  assert.equal(P.s10[0], 's9');
});

test('peersFile: named sites with SARS-CoV-2 only', () => {
  const leaf = (s) => ({ [SARS2]: { N1: { u: { d: s.x.map(iso), v: s.y.map((v) => [v]) } } } });
  const site = (n, id) => ({ n, id, t: { [SARS2]: { N1: ['u'] } } });
  const index = { p: [{ n: 'A', c: [{ s: [site('One', 'one'), site('Two', 'two'), site('(blank)', 'blank'), { n: 'Flu', id: 'flu', t: {} }] }] }] };
  const files = new Map(['one', 'two', 'blank'].map((id, i) => [`site/${id}.json`, leaf(series(i + 1))]));
  assert.deepEqual(peersFile(index, files), { one: ['two'], two: ['one'] });
});

test('betaSpec: the second method adds its marks under the hover layer', () => {
  const v = rows(series(1)).map((r) => ({ ...r, valueSmooth: r.value })), make = () => viralSpec(v, { unit: 'u', yTitle: 'u', single: true });
  const spec = betaSpec(make(), { peaks: [], recent: null, old: false, votes: [{ date: v[9].date, height: 1, text: '' }] });
  assert.equal(spec.layer.length, make().layer.length + 3);
  assert.equal(spec.layer.at(-1).params[0].name, 'hover');
});
