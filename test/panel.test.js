// Wave panel analysis: division of the data, agents, and the page's helpers and text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { load, split } from '../analysis/wave-panel/make.mjs';
import { AGENTS } from '../analysis/wave-panel/brief.mjs';
import { REFERENCES, voteRows, argumentRows, agreeRows, agentRows, shortRows, shortSetups, setupText, markup } from '../public/js/analysis-wave-panel.js';

const R = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'wave-panel', 'results.json'), 'utf8'));
const W = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'wave-panel', 'short-waves.json'), 'utf8'));
const D = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'wave-panel', 'true-waves.json'), 'utf8'));
const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);

test('data: parts share no series, and all series of a site and virus are in one part', () => {
  const D = load(), P = split(D.sites), all = P.flatMap((p) => p.idx), home = new Map();
  assert.equal(P.length, 50);
  assert.equal(new Set(all).size, D.sites.length);
  assert.equal(all.length, D.sites.length);
  P.forEach((p, n) => p.idx.forEach((i) => { const k = `${p.virus}|${D.sites[i].id}`; assert.equal(home.get(k) ?? n, n, k); home.set(k, n); }));
});

test('agents: 200 different people, each part seen by one of every group', () => {
  assert.equal(new Set(AGENTS.map((a) => a.role)).size, 200);
  assert.equal(new Set(AGENTS.map((a) => `${a.temper}|${a.habit}`)).size, 200);
  assert.equal(new Set(AGENTS.map((a) => `${a.part}|${a.group}`)).size, 200);
});

test('page: votes add up, text complete, references cited', () => {
  for (const t of Object.values(R.tally)) for (const by of [t.group, t.virus]) assert.equal(Object.values(by).map(total).reduce((a, b) => a + b), R.counts.finished);
  assert.equal(R.setups.reduce((n, s) => n + s.votes, 0), R.counts.finished);
  assert.equal(agentRows(R).length, R.counts.finished);
  assert.ok(R.setups.every((s) => !/undefined|NaN/.test(setupText(s.name))) && shortSetups(R).length > 8);
  const html = markup(R, W, D, { ranAt: R.ranAt }) + JSON.stringify([shortRows(W), voteRows(R), argumentRows(R, D), agreeRows(R), agentRows(R)]);
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});

test('true waves: the scores of the planned definition are the published ones, and the 1.5-fold verdict depends on the definition', () => {
  const B = (f) => JSON.parse(readFileSync(join(import.meta.dirname, '..', 'public', 'analysis', 'bayes-panel', f), 'utf8')), b = B('true-waves.json'), of = (S, n) => S.setups.find((s) => s.name === n), near = (p, q) => assert.ok(Math.abs(p - q) < 0.001, `${p} ${q}`);
  near(D.two.all.loessLow.est, R.tests.fold['logwin:196:0.003:1.5'].est);
  near(D.two.all.remlLow.est, R.tests.fold['reml:3:0.02:1.5'].est);
  near(D.two.all.remlVsLoess.est, of(R, 'reml:3:0.02:2').vsRef.est);
  near(b.two.all.remlLow.est, of(B('results.json'), 'reml:3:0.02:1.5').vsReml.est);
  assert.ok(D.two.all.loessLow.ci[0] > 1 && D.low.all.loessLow.ci[1] < 1 && b.two.all.remlLow.ci[0] > 1 && b.low.all.remlLow.ci[1] < 1);
  assert.equal(D.two.covid.remlVsLoess.est.toFixed(2), D.low.covid.remlVsLoess.est.toFixed(2)); // the page gives one number for both
});
