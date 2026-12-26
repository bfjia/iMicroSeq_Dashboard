// Evolution tournament: scores the finders of a round on selection series nobody has seen, keeps the best, and pairs them as
// parents for the next round. Rules: PLAN.md. Usage: node analysis/evolution/rounds.mjs 1   (after round 1; then 2, 3, 4)
//        node analysis/evolution/rounds.mjs status    (which agents have submitted)
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS, ROUNDS, MODES } from './brief.mjs';
import { HERE, ARENA, REML, BEST, SEED, run, summary, ratio, read, rng } from './arena.mjs';

const entry = (id) => read(`entries/${id}/final.json`), SLOW = 225;
// The best method of the bayes panel takes part from round 2 as one of the parents, written as a function.
export const GUEST = { id: 'T000', attempt: 0, attempts: 0, answer: { name: 'neighbour model of the earlier Bayesian study', how: 'Draws 100 possible curves from a growth model and a spline with uncertain stiffness; neighbours inform the growth rates; a wave needs 60% of the draws.', why: 'It had 4% lower error than the method to beat in the earlier study.', against: 'Slow, and most of its gain comes from regional series.' }, code: `(x, y, near, H) => {
  const s = near.slopes, g = H.grow(x, y, { days: 30, corr: 5, seed: 1, ...(s ? { slopes: s, weight: 0.8 } : {}) }), b = H.spline(x, y, { centre: 3.5, seed: 1 });
  return H.agree(H.peaksOf({ x0: x[0], draws: [...g.draws, ...b.draws] }, 2), 0.6);
}` };

async function close(k) {
  const mine = AGENTS.filter((a) => a.round === k), before = k > 1 ? read(`rounds/r${k - 1}.json`) : null;
  if (k === 1) { mkdirSync(join(HERE, 'entries', 'T000'), { recursive: true }); writeFileSync(join(HERE, 'entries', 'T000', 'final.json'), JSON.stringify(GUEST, null, 1)); }
  const pool = [...mine.map((a) => ({ id: a.id, family: a.family ?? before.next.find((n) => n.id === a.id).family, born: k })), ...(before ? before.kept : [])].filter((e) => entry(e.id)), missing = mine.filter((a) => !entry(a.id)).map((a) => a.id);
  const file = join(ARENA, `gate${k}.json`), jobs = pool.map((e) => ({ id: e.id, code: entry(e.id).code })), R = [];
  // Several short runs, so that one slow or broken finder cannot stop the others.
  for (let i = 0; i < jobs.length; i += 10) R.push(...await run(file, jobs.slice(i, i + 10), { children: 12, limit: 900e3 }));
  const ref = await run(file, [{ id: 'reml', name: REML }], { children: 12 }), by = Object.groupBy(R, (r) => r.job);
  const sort = (L) => L.sort((a, b) => a.job.localeCompare(b.job) || a.i - b.i);
  const table = pool.map((e) => { const L = sort(by[e.id]), s = summary(L), q = ratio(L, sort(ref)); return { ...e, name: entry(e.id).answer.name, ...s, ratio: q.est, ci: q.ci, slow: s.ms > SLOW }; }).sort((a, b) => a.error - b.error), able = table.filter((t) => !t.slow && t.id !== 'T000');
  const out = { round: k, ranAt: new Date().toISOString(), missing, reference: summary(ref), table };
  if (k < 4) {
    const { keep, other } = ROUNDS[k - 1], best = able.slice(0, keep), rest = able.slice(keep), extra = [];
    for (const t of rest) if (extra.length < other && ![...best, ...extra].some((b) => b.family === t.family)) extra.push(t); // families not yet present first
    for (const t of rest) if (extra.length < other && !extra.includes(t)) extra.push(t);
    out.kept = [...best, ...extra].map(({ id, family, born }) => ({ id, family, born }));
    if (k === 1) { const g = await run(file, [{ id: 'T000', code: GUEST.code }], { children: 12 }), q = ratio(sort(g), sort(ref)); out.guest = { ...summary(g), ratio: q.est, ci: q.ci }; out.kept.push({ id: 'T000', family: 'bayes', born: 0 }); }
    const r = rng(SEED + 100 * k), of = (id) => (id === 'T000' && k === 1 ? out.guest : table.find((t) => t.id === id)).ratio.toFixed(3), next = AGENTS.filter((a) => a.round === k + 1);
    out.next = next.map((a, j) => {
      const A = out.kept[j % out.kept.length], L = out.kept.filter((o) => o.id !== A.id), far = L.filter((o) => o.family !== A.family), from = far.length ? far : L, B = from[Math.floor(from.length * r() ** 1.5)]; // the better ones more often
      return { id: a.id, a: A.id, b: B.id, family: A.family, mode: (j + Math.floor(j / out.kept.length)) % MODES.length, ratio: { [A.id]: of(A.id), [B.id]: of(B.id) } };
    });
  } else {
    const w = able[0];
    writeFileSync(join(HERE, 'rounds', 'champion.json'), JSON.stringify({ id: w.id, family: w.family, code: entry(w.id).code, answer: entry(w.id).answer, train: read(`entries/${w.id}/train.json`) }));
    out.champion = w.id;
  }
  mkdirSync(join(HERE, 'rounds'), { recursive: true });
  writeFileSync(join(HERE, 'rounds', `r${k}.json`), JSON.stringify(out, null, 1));
  console.table(table.slice(0, 25).map((t) => ({ id: t.id, family: t.family, born: t.born, name: t.name.slice(0, 40), ratio: `${t.ratio.toFixed(3)} (${t.ci.map((v) => v.toFixed(2)).join('-')})`, ordinary: t.ordinary.toFixed(1), close: t.close.toFixed(1), regional: t.regional.toFixed(1), sens: t.sens.toFixed(2), ppv: t.ppv.toFixed(2), ms: t.ms.toFixed(0), kept: out.kept?.some((o) => o.id === t.id) ? 'yes' : '' })));
  console.log('reference', out.reference.error.toFixed(2), 'guest', out.guest?.ratio.toFixed(3), '| better than the reference:', table.filter((t) => t.ratio < 1).length, 'of', table.length, '| missing', missing.join(' ') || 'none', '| champion', out.champion ?? '-');
}
if (import.meta.filename === process.argv[1]) {
  if (process.argv[2] === 'status') for (const [k, L] of Object.entries(Object.groupBy(AGENTS, (a) => a.round ?? a.target))) { const open = L.filter((a) => !entry(a.id)); console.log(`${k}: ${L.length - open.length} of ${L.length} submitted; open: ${open.map((a) => a.id).join(' ') || 'none'}`); }
  else await close(Number(process.argv[2]));
}
