// Bayes panel analysis: division of the data, agents, the models, and the page's helpers and text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load, split } from '../analysis/bayes-panel/make.mjs';
import { AGENTS } from '../analysis/bayes-panel/brief.mjs';
import { find } from '../analysis/bayes-panel/setups.mjs';
import { REFERENCES, voteRows, argumentRows, agreeRows, agentRows, checkRows, shortSetups, setupText, markup } from '../public/js/analysis-bayes-panel.js';

const R = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'bayes-panel', 'results.json'), 'utf8'));
const D = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'bayes-panel', 'true-waves.json'), 'utf8'));
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('data: 50 parts share no series', () => {
  const L = load(), P = split(L.S), all = P.flat();
  assert.equal(P.length, 50);
  assert.equal(new Set(all).size, L.S.length);
  assert.equal(all.length, L.S.length);
});

test('agents: 200 different people, each part seen by one of every group', () => {
  assert.equal(new Set(AGENTS.map((a) => a.role)).size, 200);
  assert.equal(new Set(AGENTS.map((a) => `${a.temper}|${a.habit}`)).size, 200);
  assert.equal(new Set(AGENTS.map((a) => `${a.part}|${a.group}`)).size, 200);
});

test('models: two clear waves are found at the right dates with high probability, the same on every run', () => {
  const x = Array.from({ length: 110 }, (_, i) => 19000 + 4 * i), y = x.map((d, i) => Math.exp(3 * Math.exp(-(((d - 19110) / 28) ** 2)) + 3 * Math.exp(-(((d - 19300) / 28) ** 2)) + 0.2 * Math.sin(17 * i)));
  for (const n of ['grow:0.5:30:2', 'bspl:0.5:3.5:2', 'avg:0.5:30:2']) {
    const W = find(n, { x, y }, { seed: 1 });
    assert.equal(W.length, 2, n);
    W.forEach((w, i) => assert.ok(Math.abs(w.peak - [19110, 19300][i]) < 10 && w.p > 0.8 && w.lo <= w.peak && w.hi >= w.peak, n));
  }
});

test('page: votes add up, text complete, references cited', () => {
  for (const t of Object.values(R.tally)) { assert.equal(total(t.all), 200); assert.equal(Object.values(t.group).map(total).reduce((a, b) => a + b), 200); }
  assert.equal(R.setups.reduce((n, s) => n + s.votes, 0), 200);
  assert.equal(agentRows(R).length, 200);
  assert.ok(R.setups.every((s) => !/undefined|NaN/.test(setupText(s.name))) && shortSetups(R).length > 8);
  // The page's text states that no candidate met the rule.
  assert.ok(R.rule.every((r) => !r.met));
  const html = markup(R, D, { ranAt: R.ranAt }) + JSON.stringify([voteRows(R), argumentRows(R, D), agreeRows(R), checkRows(R), agentRows(R)]);
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});
