// SARS-CoV-2 waves analysis: simulated regions, scoring, and the page's helpers and text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { load, world, judge, peersOf } from '../analysis/sars-cov-2-waves/world.mjs';
import { NAMES, REFERENCES, counts, reality, ownFor, ratioAt, rows, markup } from '../public/js/analysis-sars-cov-2-waves.js';

const ROOT = join(import.meta.dirname, '..');
const R = JSON.parse(readFileSync(join(ROOT, 'public/analysis/sars-cov-2-waves/results.json'), 'utf8'));

test('simulated regions: repeatable, neighbours from the same region, a perfect answer scores 0 and none 21 d per wave', () => {
  const D = load(), W = world(D, 'data', 'C1', 0, 1), again = world(D, 'data', 'C1', 0, 1);
  assert.deepEqual(W[0].y, again[0].y);
  for (const s of W) assert.ok(s.peers.length <= 8 && s.peers.every((k) => W[k].region === s.region && W[k] !== s));
  const s = W.find((v) => v.truth.some((t) => t.ok)), all = judge(s, s.truth), none = judge(s, []);
  assert.equal(all.cost, 0);
  assert.equal(none.cost, 21 * none.n);
  assert.equal(peersOf(W, s).length, s.peers.length);
  assert.notDeepEqual(world(D, 'data', 'C1', 0, 1, 1)[0].y, W[0].y); // waves of the site's own
});

test('page: every method has a name, criteria add up, text complete, references cited', () => {
  const N = counts(R), T = reality(R);
  assert.ok(R.methods.every((m) => NAMES[m.id]));
  assert.equal(N.near + N.single, N.kept);
  assert.ok(R.methods.every((m) => m.met === m.rule.every(Boolean)));
  assert.equal(rows(R).length, R.methods.length);
  assert.equal(ownFor(R, 1), 0);
  assert.equal(ratioAt(R, 'current', 0.3), 1);
  assert.ok(T.own <= T.worst && T.ratio <= T.ratioWorst);
  const html = markup(R, { ranAt: R.ranAt });
  assert.doesNotMatch(html, /NaN|undefined|null|Invalid|Infinity/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});

test('every method named as kept is in the repository', () => {
  for (const m of R.methods) if (/^m\d/.test(m.id)) assert.ok(existsSync(join(ROOT, `analysis/sars-cov-2-waves/survivors/${m.id}.mjs`)), m.id);
});
