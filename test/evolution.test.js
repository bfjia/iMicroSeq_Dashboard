// Evolution analysis: agents, the restricted process, the decision rule, and the page's helpers and text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS, ROUNDS } from '../analysis/evolution/brief.mjs';
import { REFERENCES, voteRows, argumentRows, agentRows, forgerRows, checkRows, familyRows, finderRow, stepForgeries, markup } from '../public/js/analysis-evolution.js';

const R = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'evolution', 'results.json'), 'utf8'));
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0), finder = (id) => R.finders.find((f) => f.id === id);

test('agents: 200 different people, 160 finders in four rounds and 40 forgers, half against each target', () => {
  assert.equal(AGENTS.length, 200);
  assert.equal(new Set(AGENTS.map((a) => a.id)).size, 200);
  assert.equal(new Set(AGENTS.map((a) => a.role)).size, 200);
  assert.deepEqual(ROUNDS.map((r) => r.n), [80, 40, 24, 16]);
  assert.equal(R.agents.length, 160);
  assert.deepEqual(['spline', 'champion'].map((t) => R.forgeries.filter((f) => f.target === t).length), [20, 20]);
});

test('results: tallies add up and the decision follows the rule in the plan', () => {
  for (const [k, t] of Object.entries(R.tally)) assert.equal(total(t.all), k === 'kind' || k === 'trust' ? 40 : 160, k);
  const g = ['ordinary', 'close', 'regional', 'forged'], w = finder(R.champion.id), r = finder('reml');
  assert.equal(R.rule.met, R.rule.est <= 0.9 && R.rule.ci[1] < 1 && g.every((k) => R.rule.groups[k].est <= 1));
  assert.ok(Math.abs(w.error / r.error - R.rule.est) < 0.002);
  for (const f of [w, r]) assert.ok(Math.abs((f.ordinary + f.close + f.regional + f.forged) / 4 - f.error) < 0.02);
});

test('page: the text agrees with the results', () => {
  const C = R.checks, id = R.champion.id;
  assert.ok(R.rule.met && finder(id).vsReml3.est > 0.9 && finder('own').vsReml.est > 0.9, 'rule met only with misleading records and neighbours');
  assert.ok(C[id].lag.ci[1] < C.reml.lag.est && C.own.lag.est > C[id].lag.est, 'neighbours blur timing');
  assert.ok(R.groups[id].champion.est > 1 && R.groups[id].ordinary.ci[1] > 1);
  assert.ok(R.rounds.slice(1).every((r) => r.better === r.submitted));
  assert.equal(stepForgeries(R).length, 7);
  assert.equal(R.family.at(-1).family, 'shape');
  assert.deepEqual(R.family.slice(0, 2).map((f) => f.family).sort(), ['decision', 'noise']);
});

test('page: complete text, every reference cited', () => {
  const html = markup(R, { ranAt: R.ranAt }) + JSON.stringify([voteRows(R), argumentRows(R), agentRows(R), forgerRows(R), checkRows(R), familyRows(R), R.finders.map(finderRow(R))]
    .map((L) => L.map(({ idea, a, b, mode, ...o }) => o))); // empty in round 2 to 4, and not shown
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});
