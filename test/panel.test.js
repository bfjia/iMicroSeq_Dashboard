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
  const html = markup(R, W, { ranAt: R.ranAt }) + JSON.stringify([shortRows(W), voteRows(R), argumentRows(R), agreeRows(R), agentRows(R)]);
  assert.doesNotMatch(html, /NaN|undefined|null\b|Invalid|Infinity|\$\{/);
  for (let i = 1; i <= REFERENCES.length; i++) assert.ok(html.includes(`[${i}]`), `reference ${i} not cited`);
});
