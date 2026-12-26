// Recount of the agents' answers and of what the pages say about how the agents worked. Usage: node analysis/review-2026-12-26/votes.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..'), J = (f) => JSON.parse(readFileSync(join(ROOT, f), 'utf8'));
const count = (L, f) => Object.fromEntries(Object.entries(Object.groupBy(L, f)).map(([k, v]) => [k, v.length])), same = (a, b) => Object.keys({ ...a, ...b }).every((k) => a[k] === b?.[k]), med = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return (s[(n - 1) >> 1] + s[n >> 1]) / 2; };
const Q = { 'wave-panel': ['dashboard', 'family', 'outcome', 'scope', 'compare'], 'bayes-panel': ['bayes', 'value', 'neighbours', 'close', 'counts'], evolution: ['helped', 'switch', 'limit', 'neighbours', 'close', 'kind', 'trust'] };
for (const [p, keys] of Object.entries(Q)) {
  const A = J(`analysis/${p}/answers.json`), R = J(`public/analysis/${p}/results.json`), T = R.tally;
  console.log(`== ${p}: ${A.length} agents, ${A.filter((a) => a.answer).length} answers, ${new Set(A.map((a) => `${a.temper}|${a.habit}`)).size} combinations of temperament and habit, models ${[...new Set(A.map((a) => String(a.models)))]}`);
  for (const k of keys) { const L = A.filter((a) => a.answer?.[k] != null), c = count(L, (a) => a.answer[k]); console.log(`  ${k}: ${JSON.stringify(c)} ${same(c, T[k]?.all ?? {}) ? 'as published' : `PUBLISHED ${JSON.stringify(T[k]?.all)}`}`); }
  const runs = A.map((a) => a.runs ?? a.attempts), conf = A.map((a) => a.answer?.confidence).filter((v) => v != null), ev = A.flatMap((a) => [[a.from, 1], [a.to, -1]]).filter((e) => e[0]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let now = 0, most = 0; for (const [, d] of ev) most = Math.max(most, now += d);
  console.log(`  runs: median ${med(runs)}, over 20: ${runs.filter((v) => v > 20).length}, over 30: ${runs.filter((v) => v > 30).length}, sum ${runs.reduce((a, b) => a + b, 0)}; confidence ${med(conf)}; most at once ${most}; from ${ev[0]?.[0]} to ${ev.at(-1)?.[0]}; published ${JSON.stringify(R.counts)}`);
  if (A[0].part) { const P = Object.values(Object.groupBy(A, (a) => a.part)); console.log(`  parts ${P.length}, each with one agent of every group: ${P.every((v) => v.length === 4 && new Set(v.map((a) => a.group)).size === 4)}`); }
  // Commands in the records that mention a results file, a plan, a page or another agent's folder.
  const odd = A.filter((a) => a.odd?.length); console.log(`  records with a command outside the rules: ${odd.length}`); for (const a of odd) for (const c of a.odd) console.log(`    ${a.id}: ${c.replace(/\s+/g, ' ').slice(0, 1500)}`);
}
