// Evolution of wave finders analysis, page part (analysis.html?a=evolution). Every number comes from
// public/analysis/evolution/results.json, written by analysis/evolution/exam.mjs (method: README.md).
// Browser globals are only touched inside functions, so the pure helpers import fine in Node.
import { PALETTE, SOURCE_URL } from './config.js';
import { embed, dataTable } from './charts.js';
import { define, glossaryList, howTo } from './glossary.js';
import { num, pct, range, esc, section, text, REVIEW, reviewLink } from './analysis-wave-characteristics.js';

const INK = '#52514e';

// Plain text (no links: no domain names in code).
export const REFERENCES = [
  'Eilers PHC. A perfect smoother. Anal Chem. 2003;75(14):3631–3636.',
  'Rahmathullah AS, García-Fernández ÁF, Svensson L. Generalized optimal sub-pattern assignment metric. 20th International Conference on Information Fusion; 2017. arXiv:1601.05585.',
  'Romera-Paredes B, Barekatain M, Novikov A, et al. Mathematical discoveries from program search with large language models. Nature. 2024;625:468–475.',
  'Breiman L. Bagging predictors. Mach Learn. 1996;24:123–140.',
  'Silberzahn R, Uhlmann EL, Martin DP, et al. Many analysts, one data set: making transparent how variations in analytic choices affect results. Adv Methods Pract Psychol Sci. 2018;1(3):337–356.',
];

// ─── Pure helpers (exported for tests) ───────────────────────────────────────
const est = (b, d = 2) => `${num(b.est, d)} (95% CI ${range(b.ci, d)})`;
const estIn = (b, d = 2) => `${num(b.est, d)}, 95% CI ${range(b.ci, d)}`; // within parentheses
const lower = (b) => pct(1 - b.est);
export const nameOf = (R, id) => ({ reml: 'Reference: REML spline', loess: 'LOESS, log scale, 196 d', near: 'Bayesian neighbour model, p ≥ 0.6', own: 'Winner without neighbouring sites (post hoc)', [R.champion.id]: `Winner: ${R.champion.name} (${R.champion.id})` })[id] ?? `${R.finders.find((f) => f.id === id).name} (${id})`;
const finder = (R, id) => R.finders.find((f) => f.id === id);
const FAMILY = { growth: 'Growth rates', shape: 'Wave shapes', scale: 'Several time scales', noise: 'Noise first', neighbours: 'Neighbouring sites', timing: 'Event timing', games: 'Games and rivals', market: 'Markets and votes', decision: 'Decision rules', chance: 'Random sampling' };
const familyName = (f) => FAMILY[f] ?? f;
const FORGED = { spline: 'REML spline', champion: 'Winner' };
// Records in which the neighbouring sites have waves at other times than the site itself.
const STEP = ['T162', 'T172', 'T174', 'T186', 'T192', 'T196', 'T200'];

const ANSWERS = {
  helped: ['Did the starting idea, or the combination of two parents, help?', { yes: 'Yes', partly: 'Partly', no: 'No' }],
  switch: ['Is the agent\'s own method worth switching to from the REML spline?', { yes: 'Yes', tie: 'No clear difference', no: 'No' }],
  limit: ['What limits accuracy most?', { noise: 'Noise of the measurements', sampling: 'Too few samples', overlap: 'Overlap of waves', definition: 'Definition of a wave', method: 'The method' }],
  neighbours: ['Should neighbouring sites inform the waves of a site?', { yes: 'Yes', conditions: 'Under conditions', no: 'No' }],
  close: ['Can waves less than 100 d apart be counted?', { yes: 'Yes', some: 'Some of them', no: 'No' }],
  kind: ['What do misleading records mostly cause? (forgers)', { false: 'False waves', missed: 'Missed waves', dates: 'Wrong dates' }],
  trust: ['Can automatic wave counts be used without a human check? (forgers)', { yes: 'Yes', conditions: 'Under conditions', no: 'No' }],
};
// One row per question: majority, minorities, and the result on unseen data.
export function voteRows(R) {
  const C = R.checks, id = R.champion.id, b = C[id], r = C.reml, last = R.rounds[3], S = R.secondary[id];
  const check = {
    helped: `Supported. The median error ratio of new methods to the REML spline fell from ${num(R.rounds[0].median, 2)} in round 1 to ${num(R.rounds[1].median, 2)} in round 2, and changed little afterwards (${num(R.rounds[2].median, 2)} and ${num(last.median, 2)}).`,
    switch: `Supported by the decision rule: the winner had ${lower(R.rule)} lower error. The gain was ${lower(finder(R, id).vsReml3)} without the misleading records, and it was not confirmed on independent epidemics (see Further checks).`,
    limit: `Supported. With daily samples of low noise, the error of the REML spline on ordinary waves fell from ${num(r.dense.usual.ordinary)} to ${num(r.dense.ordinary)} d. This test changed noise and sampling together and cannot separate them.`,
    neighbours: `Conditions are needed. Neighbours gave most of the gain (ratio ${num(R.rule.est, 2)} with and ${num(finder(R, 'own').vsReml.est, 2)} without them), but the winner then retained only ${pct(b.lag.est)} of a site's true lead or lag.`,
    close: `Supported. Of waves 90 d apart, the winner found ${pct(b.distance[90].sens)} and the REML spline ${pct(r.distance[90].sens)}.`,
    kind: `Supported for records made against the spline. On all misleading records, the winner had ${num(S.generators.FS.est, 2)} times the error of the spline where the spline was the target, and ${num(S.generators.FC.est, 2)} times where the winner was.`,
    trust: `Supported. The error of the winner on misleading records was ${num(finder(R, id).forged)} d, against ${num(finder(R, id).ordinary)} d on ordinary waves.`,
  };
  return Object.entries(ANSWERS).map(([k, [q, names]]) => {
    const n = k === 'kind' || k === 'trust' ? R.counts.forgers : R.counts.finders, share = (v) => `${v} of ${n} (${pct(v / n)})`, [first, ...rest] = Object.entries(R.tally[k].all).sort((a, b) => b[1] - a[1]);
    return { q, major: `${names[first[0]]}: ${share(first[1])}`, minor: rest.map(([a, v]) => `${names[a]}: ${share(v)}`).join('; ') || 'None', check: check[k] };
  });
}
export const stepForgeries = (R) => R.forgeries.filter((f) => STEP.includes(f.id));
// Arguments of minorities and of agents whose methods were dropped, with a test of each on unseen data.
export function argumentRows(R) {
  const id = R.champion.id, w = finder(R, id), own = finder(R, 'own'), C = R.checks, S = R.secondary[id], O = R.secondary.own, T = R.tally, step = stepForgeries(R), one = finder(R, R.rounds[0].best.id), fam = R.family.at(-1), lean = R.finders.filter((f) => /^T/.test(f.id)).sort((a, b) => a.ms - b.ms)[0];
  return [
    { a: 'The new methods are no better than the spline for ordinary waves.', by: 'Most agents of rounds 3 and 4, as the main objection to their own method', r: `Error ratio of the winner to the REML spline for ordinary waves: ${est(R.groups[id].ordinary)}. The gain came from close waves (${num(R.groups[id].close.est, 2)}), regional waves (${num(R.groups[id].regional.est, 2)}) and misleading records (${num(R.groups[id].forged.est, 2)}).`, v: 'Supported' },
    { a: 'The gain depends on the neighbouring sites.', by: `Agents of all rounds, including several that answered "yes" to the use of neighbours`, r: `Without neighbour data, the ratio of the winner was ${est(own.vsReml)} instead of ${num(w.vsReml.est, 2)}, which is below the required 10% gain.`, v: 'Supported' },
    { a: 'Neighbours should be used only after a check that they rise and fall together with the site.', by: `${T.neighbours.all.conditions} finder writers asked for conditions; ${step.length} forgers built records on this weakness`, r: `In the records of these ${step.length} forgers, neighbouring sites had waves at other times than the site. The winner had a higher error than the spline in ${step.filter((f) => f.best > f.reml).length} of ${step.length}. It also moved wave dates towards those of the neighbours: ${pct(C[id].lag.est)} of the true lead or lag was retained (95% CI ${range(C[id].lag.ci.map((v) => 100 * v), 0)}%), against ${pct(C.own.lag.est)} without neighbours.`, v: 'Supported' },
    { a: 'Combining methods adds little; reported gains are luck from repeated attempts.', by: 'Many agents of rounds 3 and 4, on their own method', r: `Partly. The best method of round 1 had a ratio of ${num(one.vsReml.est, 2)} in the final exam, against ${num(w.vsReml.est, 2)} for the winner, so combination helped. After round 2, however, the gain stopped, and practice results were too favourable in every round (round 4: median ratio ${num(R.rounds[3].practice, 2)} in practice, ${num(R.rounds[3].unseen, 2)} on unseen series).`, v: 'Partly supported' },
    { a: 'Complex statistical samplers are unnecessary; a simple vote does as well.', by: 'Agents given the task to simplify, and several others in rounds 3 and 4', r: `The fastest method of the final pool (${lean.name}, ${num(lean.ms, 0)} ms per series) had a ratio of ${num(lean.vsReml.est, 2)}, against ${num(w.vsReml.est, 2)} for the winner (${num(w.ms, 0)} ms).`, v: 'Largely supported' },
    { a: 'The score rewards silence: reporting nothing scores 21 d.', by: `About ${R.agents.filter((a) => /silence|reporting nothing|nothing scores/i.test(`${a.why} ${a.against} ${a.unusual}`)).length} agents`, r: `With twice the penalty for missed and false waves, the ratio of the winner was ${est(S.double)}. The conclusion did not change. The winner still missed ${pct(1 - w.sens)} of true waves.`, v: 'Not supported as an objection to the result' },
    { a: 'The winner finds waves in noise.', by: 'Raised by agents whose sensitive methods reported many false waves', r: `In series of noise only, the winner reported ${num(C[id].noise, 2)} waves per year, against ${num(C.reml.noise, 2)} with the REML spline and ${num(C.loess.noise, 2)} with the 196-day LOESS.`, v: 'Supported' },
    { a: 'Automatic wave counts should not be used at all without a human check.', by: `${T.trust.all.no} of ${R.counts.forgers} forgers`, r: `The other ${T.trust.all.conditions} accepted them under conditions, and none without conditions. Most asked for correction by flow or a faecal marker and for comparison with neighbouring sites.`, v: 'Not testable on simulated series' },
    { a: 'Waves have a typical shape that a method should search for.', by: `The ${fam.n} agents that started from ideas on ${familyName(fam.family).toLowerCase()}`, r: `This family had the highest median ratio in round 1 (${num(fam.median, 2)}); ${fam.kept} of its ${fam.n} methods was kept, and ${fam.late || 'none'} of the ${R.rounds[3].agents} methods of round 4 descended from it.`, v: 'Not supported' },
    { a: 'The misleading records are unfair, because their distortions are timed to the waves.', by: `Almost all ${R.counts.forgers} forgers, as the main objection to their own records`, r: `The records inflate the gain. Without those made against the spline, the ratio of the winner was ${est(S.championForgeriesOnly)}; without any, ${est(w.vsReml3)}.`, v: 'Supported' },
  ];
}
const grid = (cols, rows, wide = []) => `<div class="analysis-table-wrap"><table class="analysis-table"><thead><tr>${cols.map(([k, l]) => `<th${wide.includes(k) ? ' style="min-width:16rem"' : ''}>${esc(l)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${cols.map(([k]) => `<td style="vertical-align:top">${esc(r[k])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const ratioText = (b) => `${num(b.est, 2)} (${range(b.ci)})`;
const FINDER_COLS = [['name', 'Method'], ['error', 'Wave timing error (d)'], ['ratio', 'Ratio to REML spline (95% CI)'], ['ratio3', 'Ratio without misleading records (95% CI)'], ['ordinary', 'Ordinary waves (d)'], ['close', 'Close waves (d)'], ['regional', 'Regional waves (d)'], ['spline', 'Records made against the spline (d)'], ['champion', 'Records made against the winner (d)'], ['sens', 'Sensitivity'], ['ppv', 'PPV'], ['ms', 'Time per series (ms)']];
export const finderRow = (R) => (f) => ({ name: nameOf(R, f.id), error: num(f.error), ratio: f.id === 'reml' ? 'reference' : ratioText(f.vsReml), ratio3: f.id === 'reml' ? 'reference' : ratioText(f.vsReml3), ...Object.fromEntries(['ordinary', 'close', 'regional', 'spline', 'champion'].map((k) => [k, num(f[k])])), sens: pct(f.sens), ppv: pct(f.ppv), ms: num(f.ms, 0), cls: f.id === 'reml' ? 'analysis-base' : f.id === R.champion.id ? 'analysis-pass' : '' });
const KEY = (R) => [R.champion.id, 'own', 'near', 'loess', 'reml'];
const CHECK_COLS = [['name', 'Method'], ['observed', 'Winter wave found, observed series'], ['present', 'Replica with the wave'], ['absent', 'Replica without the wave'], ['noise', 'False waves per year in pure noise'], ['lag', 'True lead or lag retained (95% CI)'], ['half', 'Disagreement between half-samples, ratio to REML spline (95% CI)'], ['d90', 'Waves 90 d apart found'], ['d140', 'Waves 140 d apart found']];
export const checkRows = (R) => KEY(R).map((id) => { const c = R.checks[id]; return { name: nameOf(R, id), observed: pct(c.winter.observed), present: pct(c.winter.present), absent: num(100 * c.winter.absent) + '%', noise: num(c.noise, 2), lag: `${pct(c.lag.est)} (${range(c.lag.ci.map((v) => 100 * v), 0)}%)`, half: id === 'reml' ? 'reference' : ratioText(c.half.vsReml), d90: pct(c.distance[90].sens), d140: pct(c.distance[140].sens), cls: id === 'reml' ? 'analysis-base' : '' }; });
const FAMILY_COLS = [['family', 'Family of ideas'], ['median', 'Median ratio, round 1'], ['best', 'Lowest ratio, round 1'], ['better', 'Better than the spline'], ['kept', 'Kept after round 1'], ['late', 'Methods of round 4 descended from it (first parent)']];
export const familyRows = (R) => R.family.map((f) => ({ ...f, family: familyName(f.family), median: num(f.median, 2), best: num(f.best, 2), better: `${f.better} of ${f.n}`, kept: `${f.kept} of ${f.n}` }));

// ─── Charts ──────────────────────────────────────────────────────────────────
const BASE = { width: 'container', autosize: { type: 'fit', contains: 'padding' } };
const legend = { orient: 'bottom', labelLimit: 0, columns: 1 };
function roundSpec(R) {
  const rows = R.agents.map((a, i) => ({ x: a.round + ((i * 7) % 11 - 5) / 25, round: a.round, ratio: a.ratio, name: a.name, id: a.id, state: a.id === R.champion.id ? 'Winner' : a.kept ? 'Kept for the next round' : a.round === 4 ? 'Last round' : 'Dropped' })), med = R.rounds.map((r) => ({ x: r.round, ratio: r.median }));
  const x = { field: 'x', type: 'quantitative', title: 'Round', scale: { domain: [0.5, 4.5] }, axis: { values: [1, 2, 3, 4], format: 'd', grid: false } }, y = { field: 'ratio', type: 'quantitative', title: 'Error, ratio to REML spline (lower is better)', scale: { domain: [0.88, 1.06], zero: false } };
  return { ...BASE, height: 340, description: 'Error of every new method relative to the REML spline, by round', layer: [
    { data: { values: [{ y: 1 }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { y: { field: 'y', type: 'quantitative', scale: { zero: false } } } },
    { data: { values: rows }, mark: { type: 'point', filled: true, size: 60, opacity: 0.75, stroke: '#ffffff', strokeWidth: 0.5 }, encoding: { x, y, color: { field: 'state', type: 'nominal', title: null, scale: { domain: ['Winner', 'Kept for the next round', 'Last round', 'Dropped'], range: [PALETTE[1], PALETTE[0], PALETTE[2], '#a9a8a2'] }, legend }, tooltip: [{ field: 'name', title: 'Method' }, { field: 'id', title: 'Agent' }, { field: 'round', title: 'Round' }, { field: 'ratio', title: 'Ratio', format: '.3f' }] } },
    { data: { values: med }, mark: { type: 'tick', color: INK, thickness: 3, size: 70, orient: 'horizontal' }, encoding: { x, y, tooltip: [{ field: 'ratio', title: 'Median of the round', format: '.3f' }] } },
  ] };
}
const GROUPS = { ordinary: 'Ordinary waves', close: 'Close waves', regional: 'Regional waves', spline: 'Made against the spline', champion: 'Made against the winner' };
function groupSpec(R) {
  const shown = [[R.champion.id, 'Winner'], ['own', 'Winner without neighbours'], ['near', 'Bayesian neighbour model']], rows = shown.flatMap(([id, name]) => Object.entries(GROUPS).map(([g, label]) => ({ name, label, est: R.groups[id][g].est, lo: R.groups[id][g].ci[0], hi: R.groups[id][g].ci[1] })));
  const y = { field: 'label', type: 'nominal', title: null, sort: null, axis: { labelLimit: 0 } }, yOffset = { field: 'name', sort: null }, color = { field: 'name', type: 'nominal', title: null, sort: null, scale: { domain: shown.map((s) => s[1]), range: PALETTE.slice(0, 3) }, legend }, scale = { domain: [0.55, 1.1], zero: false, nice: false };
  return { ...BASE, height: 320, description: 'Error relative to the REML spline by type of series, three methods', layer: [
    { data: { values: [{ x: 1 }] }, mark: { type: 'rule', color: INK, strokeDash: [4, 4] }, encoding: { x: { field: 'x', type: 'quantitative', scale: { ...scale, zero: false } } } },
    { data: { values: rows }, mark: { type: 'rule', strokeWidth: 2 }, encoding: { y, yOffset, x: { field: 'lo', type: 'quantitative', scale, title: 'Error, ratio to REML spline (95% CI)' }, x2: { field: 'hi' }, color } },
    { data: { values: rows }, mark: { type: 'point', filled: true, size: 70, opacity: 1 }, encoding: { y, yOffset, x: { field: 'est', type: 'quantitative', scale }, color, tooltip: [{ field: 'name', title: 'Method' }, { field: 'label', title: 'Series' }, { field: 'est', title: 'Ratio', format: '.2f' }, { field: 'lo', title: '95% CI, from', format: '.2f' }, { field: 'hi', title: '95% CI, to', format: '.2f' }] } },
  ] };
}
function forgerySpec(R) {
  const rows = R.forgeries.map((f) => ({ reml: f.reml, best: f.best, name: f.name, how: f.how, target: `Made against the ${FORGED[f.target].replace('Winner', 'winner')}` })), top = Math.ceil(Math.max(...rows.flatMap((r) => [r.reml, r.best])) / 10) * 10, dom = { domain: [0, top] };
  return { ...BASE, height: 340, description: 'Error of the REML spline and of the winner on the records of each forger', layer: [
    { data: { values: [{ reml: 0, best: 0 }, { reml: top, best: top }] }, mark: { type: 'line', color: INK, strokeDash: [4, 4], strokeWidth: 1 }, encoding: { x: { field: 'reml', type: 'quantitative' }, y: { field: 'best', type: 'quantitative' } } },
    { data: { values: rows }, mark: { type: 'point', filled: true, size: 80, opacity: 0.8 }, encoding: { x: { field: 'reml', type: 'quantitative', title: 'Error of the REML spline (d)', scale: dom }, y: { field: 'best', type: 'quantitative', title: 'Error of the winner (d)', scale: dom }, color: { field: 'target', type: 'nominal', title: null, scale: { domain: ['Made against the REML spline', 'Made against the winner'], range: PALETTE.slice(0, 2) }, legend }, tooltip: [{ field: 'name', title: 'Record' }, { field: 'how', title: 'Content' }, { field: 'reml', title: 'REML spline (d)', format: '.1f' }, { field: 'best', title: 'Winner (d)', format: '.1f' }] } },
  ] };
}

// ─── Page ────────────────────────────────────────────────────────────────────
const tile = (l, v, s) => `<article class="hero-card"><div class="hero-label">${l}</div><div class="hero-value">${v}</div><div class="analysis-tile-sub">${s}</div></article>`;
const list = (tag, items) => `<div class="analysis-text"><${tag}>${items.map((t) => `<li>${t}</li>`).join('')}</${tag}></div>`;

export function markup(R, entry) {
  const N = R.counts, C = R.checks, id = R.champion.id, w = finder(R, id), own = finder(R, 'own'), near = finder(R, 'near'), reml = finder(R, 'reml'), G = R.groups[id], S = R.secondary[id], b = C[id], r = C.reml, [r1, r2, r3, r4] = R.rounds, n = (v) => v.toLocaleString('en-CA');
  const date = new Date(R.dataAsOf).toISOString().slice(0, 10), src = `${SOURCE_URL}/blob/main/analysis/evolution`, worse = (t) => R.forgeries.filter((f) => f.target === t && f.best < f.reml).length, of = (t) => R.forgeries.filter((f) => f.target === t).length, pool = R.finders.filter((f) => /^T/.test(f.id));
  return `
  <header class="explore-header">
    <div class="explore-kicker"><span class="explore-badge">Analysis</span><h2 class="explore-kicker-text">${esc(R.title)}</h2></div>
    <p class="explore-subtitle">Snapshot ${date}; ${N.series} SARS-CoV-2 series; ${N.finders} agents wrote methods and ${N.forgers} wrote misleading test records.</p>
    <p class="explore-subtitle">Proof of concept demonstration purposes only. Not for scientific interpretation.</p>
    ${howTo}
  </header>
  ${section('ev-abstract', 'Abstract', '', `${text(
    '<strong>Background.</strong> The REML spline proposed for SARS-CoV-2 in wastewater finds few waves that are less than 100 days apart. In a previous analysis, the best alternative had 4% lower error, below the 10% required for a change.',
    '<strong>Objective.</strong> To determine whether artificial intelligence (AI) agents that invent, combine and alter their own methods can find a better one.',
    `<strong>Methods.</strong> In four rounds, ${N.finders} agents wrote programs that find waves. After each round, all programs were scored on simulated series that no agent had seen; the best were kept and given to the next agents as parents. Another ${N.forgers} agents wrote realistic but misleading records, half against the spline and half against the winner. In a final exam on new series with ${n(N.waves)} known waves, the winner had to have at least 10% lower wave timing error than the spline and not be worse for any type of series.`,
    `<strong>Results.</strong> The winner, a vote among several methods, had ${lower(R.rule)} lower error than the REML spline (ratio ${estIn(R.rule)}) and met the decision rule. The gain was ${lower(w.vsReml3)} without the misleading records, and ${lower(own.vsReml)} when data from neighbouring sites were withheld. For ordinary waves, there was no clear difference (ratio ${estIn(G.ordinary)}). On records made against it, its error was slightly higher than that of the spline (${estIn(G.champion)}). With neighbour data, it retained only ${pct(b.lag.est)} of the true lead or lag of a site, against ${pct(r.lag.est)} with the spline.`,
    `<strong>Conclusions (updated ${REVIEW.date}).</strong> In the final exam, the winner found SARS-CoV-2 waves more accurately than the REML spline and met the pre-specified criterion for replacing it. This advantage was not confirmed in a later ${reviewLink('verification')}: on epidemics simulated independently of this analysis, the error of the winner was ${REVIEW.winnerWorse.join('–')}% higher than that of the spline in ${REVIEW.winnerWorseRuns} of ${REVIEW.runs} runs and ${REVIEW.winnerBetter.join('–')}% lower in the others. The winner also uses neighbouring sites, which blur differences in timing between sites. The REML spline therefore remains recommended for SARS-CoV-2. This analysis did not change the other analyses, the beta graphs or the dashboard.`)}
    <div class="hero-cards analysis-tiles">
      ${tile('Gain in the final exam', lower(R.rule), 'lower wave timing error than the REML spline; at least 10% was required.')}
      ${tile('Without misleading records', lower(w.vsReml3), 'lower error, on the three types of series used in the previous analysis.')}
      ${tile('Waves 90 d apart found', `${pct(r.distance[90].sens)} / ${pct(b.distance[90].sens)}`, 'by the REML spline / the winner.')}
      ${tile('Site timing retained', `${pct(r.lag.est)} / ${pct(b.lag.est)}`, 'of the true lead or lag of a site, by the REML spline / the winner.')}
    </div>`)}
  ${section('ev-methods', 'Methods', '', text(
    '<strong>Reference method.</strong> A penalized spline [1] is a smooth curve whose stiffness is estimated from each series by REML. Peaks of at least 2-fold prominence are reported as waves. This is the method currently proposed for SARS-CoV-2.',
    `<strong>Principle.</strong> Language models that repeatedly write and improve programs, with an automatic score to select the best, have found new solutions to mathematical problems [3]. The same principle was applied here: variation came from agents with different ideas, and selection from a score on data that they had not seen.`,
    `<strong>Rounds.</strong> In round 1, each of ${r1.agents} agents received a different starting idea from another field, in ten families of eight. The best methods were kept, together with some of the best from other families, so that the pool did not narrow to one idea. In rounds 2–4 (${r2.agents}, ${r3.agents} and ${r4.agents} agents), each agent received two surviving methods and one of four tasks: combine them, replace a central part, simplify, or repair the worst failures. The best method of the previous analysis, a Bayesian neighbour model, was added to the parents of round 2. The method with the lowest error after round 4 was the winner, and was not changed afterwards.`,
    `<strong>Agents.</strong> All ${N.finders + N.forgers} agents were run with one language model (Claude Sonnet 5.6), each with its own background, temperament and working habit, because different analysts can reach different conclusions from the same data [5]. Up to ${N.most} ran at once. Each could test up to 25 versions; together they made ${n(N.attempts)} attempts. Their commands were checked afterwards, and none had opened the results or other files of the project.`,
    `<strong>Data.</strong> True wave dates are unknown in observed series. Series with known waves were therefore simulated at the sampling dates, and with the noise, of ${N.series} observed series (snapshot of ${date}). There were three types: ordinary waves, close waves (70–100 d apart), and regional waves, most of which were shared between sites. Agents practised on series from half of the sites (${N.practised} of ${N.sites}); the exam used all sites and new random numbers.`,
    '<strong>True waves.</strong> A true wave was a peak of the simulated curve, before noise was added, that rose and fell at least 2-fold and reached ≥10% of the highest level. A smaller wave counted as false if it was reported, except in regional series, where waves of 1.2- to 2-fold were neither rewarded nor penalized. In misleading records, the true waves were those of the curve before the disturbance was applied.',
    `<strong>Misleading records.</strong> Real records can contain disturbances that simulations omit, such as dilution by meltwater or changes in the laboratory. Each forger therefore wrote a program that makes such records: ${of('spline')} aimed at the spline and ${of('champion')} at the winner. Records had to resemble observed series in five statistical properties, respect limits on epidemic growth and on the size of disturbances, and be solvable without noise. The agents that wrote methods never saw them.`,
    '<strong>Outcome and decision rule.</strong> The outcome was wave timing error (GOSPA metric [2]): the error in peak date of each detected wave plus 21 d for each missed or false wave, per true wave. It was averaged over four groups: ordinary, close, regional and misleading. The winner was to be proposed as a replacement if its error was ≥10% lower, the 95% CI of the ratio excluded 1, and the ratio was not above 1 in any group. Intervals were obtained by bootstrap over sites (2,000 resamples; 500–1,000 for further checks).',
    'The exam without neighbour data and the tests of the agents\' arguments were chosen after the results had been seen (post hoc).',
    `<a href="${src}/PLAN.md">Plan and deviations</a> · <a href="${src}/README.md">Reproduction (README)</a>`))}
  ${section('ev-rounds', 'Course of the evolution', 'Error of each new method on series that its author had not seen, relative to the REML spline (dashed line). Dark bars: median of the round.', `
    <div id="ev-round-chart" class="analysis-chart"></div>
    ${text(
    `<strong>Selection worked, then levelled off.</strong> In round 1, ${r1.better} of ${r1.submitted} methods had a lower error than the spline (${r1.sure} with a 95% CI below 1). In rounds 2–4, all ${r2.submitted + r3.submitted + r4.submitted} did. The median ratio was ${num(r1.median, 2)}, ${num(r2.median, 2)}, ${num(r3.median, 2)} and ${num(r4.median, 2)} in the four rounds, so that most of the gain was made by round 2. New series were used in each round, and small differences between rounds may be due to chance.`,
    `<strong>Practice results were too favourable.</strong> The median ratio in round 4 was ${num(r4.practice, 2)} on the agents' practice series and ${num(r4.unseen, 2)} on unseen series. Repeated attempts on the same data fit its chance features, which is why selection and exam used new data.`,
    '<strong>Ideas.</strong> The table shows how the ten families of starting ideas performed. Families that describe the noise or the decision to report a wave did best; those that search for a fixed wave shape did worst.')}
    ${grid(FAMILY_COLS, familyRows(R))}
    ${text(
    `<strong>The winner.</strong> ${esc(id)}, "${esc(R.champion.name)}", decides by vote. (1) The curve is fitted 75 times, at three stiffnesses, each time with the deviations of the samples randomly reversed in blocks of 14 days. Averaging over altered copies of the data makes unstable methods more reliable [4]. (2) A Bayesian growth model contributes 100 possible curves. (3) The REML spline and a curve blended with neighbouring sites add smaller votes. A wave is reported where votes within about 25 days reach 1.4 of a possible 2.7. Samples from neighbouring sites also enter the fitted curves directly.`)}`)}
  ${section('ev-exam', 'Final exam', 'New series that no agent had seen. Left: error relative to the REML spline (dashed line), by type of series. Right: each dot is the set of records of one forger; below the line, the winner was more accurate.', `
    <div class="analysis-pair"><div id="ev-group-chart" class="analysis-chart"></div><div id="ev-forgery-chart" class="analysis-chart"></div></div>
    ${text(
    `<strong>Decision rule.</strong> The winner met it: error ${num(w.error)} d against ${num(reml.error)} d, ratio ${est(R.rule)}. The ratios were ${est(G.ordinary)} for ordinary, ${est(G.close)} for close, ${est(G.regional)} for regional and ${est(G.forged)} for misleading records. The winner was not alone: ${pool.filter((f) => f.vsReml.est <= 0.9).length} of ${pool.length} methods written by agents had a ratio of 0.90 or less, and several had an error as low as that of the winner.`,
    `<strong>Dependence on the misleading records.</strong> On the three types of series used in the previous analysis, the ratio was ${est(w.vsReml3)}, a gain of ${lower(w.vsReml3)}. The Bayesian neighbour model had ${num(near.vsReml3.est, 2)} on the same series. The 10% criterion was therefore reached only with the misleading records, which were part of the plan and had a weight of 25%; a weight of at least about ${REVIEW.weight}% was needed. The ratio hardly changed when the ${N.broken} generators that failed a realism check on the new records were left out (${num(S.sound.est, 2)}), or on sites that the agents had not practised on (${num(S.newSites.est, 2)}).`,
    `<strong>Attacks.</strong> The winner had a lower error than the spline in the records of ${worse('spline')} of ${of('spline')} forgers that attacked the spline, and of ${worse('champion')} of ${of('champion')} that attacked the winner. The winner had its largest advantage where the measurements changed briefly and abruptly at one site but not at its neighbours. It had its largest disadvantage where neighbouring sites had waves at other times. With resampling of the forgers instead of the sites, the ratio on records made against the winner was ${est(S.generators.FC)}; it is therefore uncertain whether the winner would be worse on other records of this kind.`,
    `<strong>Influence of the neighbours.</strong> Without neighbour data, the ratio of the winner was ${est(own.vsReml)}. More than half of its gain therefore came from neighbouring sites.`)}
    ${grid(FINDER_COLS, KEY(R).map((k) => finderRow(R)(finder(R, k))), ['name'])}
    <div id="ev-finders-csv"></div>`)}
  ${section('ev-checks', 'Further checks', 'Checks that do not depend on the primary outcome.', `
    ${grid(CHECK_COLS, checkRows(R), ['name'])}
    ${text(
    `<strong>Close waves.</strong> The winner found ${pct(b.distance[70].sens)}, ${pct(b.distance[90].sens)} and ${pct(b.distance[110].sens)} of waves 70, 90 and 110 d apart, against ${pct(r.distance[70].sens)}, ${pct(r.distance[90].sens)} and ${pct(r.distance[110].sens)} with the REML spline. The weakness of the spline was reduced but not removed. These series had no neighbours.`,
    `<strong>Winter 2021–22 wave.</strong> The winner found this wave, when the Omicron variant spread, in ${pct(b.winter.observed)} of ${b.winter.n} observed series, against ${pct(r.winter.observed)}. In replicas without the wave, it was reported in ${num(100 * b.winter.absent)}%.`,
    `<strong>Timing of single sites.</strong> A site can have its waves earlier or later than its region. The winner retained ${pct(b.lag.est)} of this difference and the REML spline ${pct(r.lag.est)}. Without neighbours, the winner retained ${pct(C.own.lag.est)}. The good agreement between half-samples (ratio ${num(b.half.vsReml.est, 2)}) has the same cause: both halves used the same neighbours. Without them, the ratio was ${est(C.own.half.vsReml)}.`,
    `<strong>False waves.</strong> In series of noise only, the winner reported ${num(b.noise, 2)} waves per year and the REML spline ${num(r.noise, 2)}.`,
    `<strong>What remains to be gained.</strong> With daily samples of low noise, the errors of the spline and the winner were similar (${num(r.dense.ordinary)} and ${num(b.dense.ordinary)} d for ordinary waves), and less than half of those at the real sampling dates (${num(r.dense.usual.ordinary)} and ${num(b.dense.usual.ordinary)} d). Better data would therefore reduce the error more than a better method.`,
    `<strong>Independent epidemics (added ${REVIEW.date}).</strong> The series of the exam were simulated in the same way as those on which the methods had been developed, which may favour them. In the ${reviewLink('verification')}, epidemics therefore came from a transmission model with successive variants and waning immunity, which no agent had used. The winner had ${REVIEW.winnerBetter.join('–')}% lower error than the spline where waves were close together or the noise was that of PMMoV. It had ${REVIEW.winnerWorse.join('–')}% higher error where waves had the usual spacing and the noise was the scatter of observed samples around their trend: it then reported more false waves and moved dates towards those of other sites. Which case is closer to reality is not known.`)}`)}
  ${section('ev-votes', 'Majority and minority answers', 'Number and percentage of agents. The last column shows the result on series that no agent had seen.', grid([['q', 'Question'], ['major', 'Majority'], ['minor', 'Minority'], ['check', 'Result on unseen data']], voteRows(R), ['check']))}
  ${section('ev-minority', 'Minority and losing arguments', 'Arguments against the majority or the winner, including those of agents whose methods were dropped, each tested where possible.', grid([['a', 'Argument'], ['by', 'Raised by'], ['r', 'Result on unseen data'], ['v', 'Verdict']], argumentRows(R), ['r']))}
  ${section('ev-limits', 'Limitations', '', list('ul', [
    '<strong>Simulated waves.</strong> Accuracy was measured on simulated waves and may differ for observed waves, whose true dates are unknown.',
    `<strong>Weight of the misleading records.</strong> They formed one quarter of the primary outcome, and their disturbances were placed on purpose at the most harmful dates. How often such disturbances occur in real records is unknown. In most records made against the spline, the neighbouring sites were undisturbed, which favours methods that use neighbours.`,
    '<strong>Regional waves.</strong> The gain from neighbours depends on how many waves are shared between sites. Most were shared in the simulation.',
    '<strong>Votes are not independent evidence.</strong> All agents used one language model, one program and the same practice series. Later agents also inherited methods from earlier ones. Agents judged their own methods, which favours the answer that a change is worthwhile.',
    `<strong>One evolution.</strong> The tournament was run once. Another run would give another winner, probably with similar accuracy, because the best methods were nearly equal.`,
    '<strong>Post hoc tests.</strong> The tests of arguments were chosen after the answers had been read, and the intervals were not adjusted for multiple comparisons.',
    `<strong>Complexity.</strong> The winner needs about ${num(w.ms, 0)} ms per series, against ${num(reml.ms, 0)} ms for the REML spline, and has many settings that are difficult to justify individually.`,
  ]))}
  ${section('ev-recommend', 'Recommendations', '', list('ol', [
    `<strong>Finding waves (updated ${REVIEW.date}).</strong> The REML spline should be kept. The winner met the criterion, but only with the weight given to misleading records, and its advantage was not confirmed on independent epidemics. It may be shown beside the spline for trial.`,
    '<strong>Comparing dates between sites.</strong> The REML spline should be kept for this purpose. Methods that use neighbouring sites reduce real differences in timing.',
    '<strong>Neighbouring sites.</strong> A future version should use neighbours only where they rise and fall together with the site.',
    '<strong>Quality of the data.</strong> Correction for flow or a faecal marker, and a record of laboratory changes, would address the disturbances that misled both methods.',
  ]))}
  ${section('ev-agents', `Answers of all ${N.finders + N.forgers} agents`, 'Methods, misleading records and arguments, as written by the agents. These texts were not edited and may contain errors.', '<div id="ev-agents-csv"></div><div id="ev-forgers-csv"></div>')}
  ${section('ev-refs', 'References', '', `<ol class="analysis-text analysis-refs">${REFERENCES.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`)}
  ${section('ev-glossary', 'Glossary', '', '<div id="ev-glossary-list"></div>')}
  <p class="analysis-foot">Analysis run ${new Date(entry.ranAt).toISOString().slice(0, 10)} from the snapshot of ${date}.</p>`;
}

const MODE = ['Combine', 'Replace a part', 'Simplify', 'Repair'];
const cols = (L) => L.map(([key, label]) => ({ key, label }));
const AGENT_COLS = cols([['id', 'Agent'], ['round', 'Round'], ['role', 'Background'], ['family', 'Family of ideas'], ['start', 'Starting idea, or parents and task'], ['name', 'Method'], ['how', 'How it works'], ['ratio', 'Ratio to REML spline, unseen series'], ['kept', 'Kept'], ['helped', 'Idea helped'], ['switch', 'Worth switching to'], ['neighbours', 'Use neighbours'], ['close', 'Count close waves'], ['confidence', 'Confidence'], ['why', 'Main argument'], ['against', 'Strongest counter-argument'], ['unusual', 'Unusual finding']]);
export const agentRows = (R) => R.agents.map((a) => ({ ...a, family: familyName(a.family), start: a.a ? `${a.a} and ${a.b}: ${MODE[a.mode ?? 0].toLowerCase()}` : a.idea, ratio: num(a.ratio, 3), kept: a.id === R.champion.id ? 'Winner' : a.kept ? 'Yes' : 'No', ...Object.fromEntries(['helped', 'switch', 'neighbours', 'close'].map((k) => [k, ANSWERS[k][1][a[k]]])) }));
const FORGER_COLS = cols([['id', 'Agent'], ['role', 'Background'], ['target', 'Made against'], ['name', 'Record'], ['how', 'Content'], ['story', 'Real cause'], ['reml', 'Error, REML spline (d)'], ['best', 'Error, winner (d)'], ['kind', 'Main effect'], ['trust', 'Counts usable without a check'], ['defence', 'Defence'], ['confidence', 'Confidence'], ['why', 'Main argument'], ['against', 'Strongest counter-argument'], ['unusual', 'Unusual finding']]);
export const forgerRows = (R) => R.forgeries.map((f) => ({ ...f, target: FORGED[f.target], reml: num(f.reml), best: num(f.best), kind: ANSWERS.kind[1][f.kind], trust: ANSWERS.trust[1][f.trust] }));

export async function render(rootEl, R, entry) {
  rootEl.innerHTML = markup(R, entry);
  const $ = (id) => rootEl.querySelector(`#${id}`);
  define(rootEl);
  glossaryList(rootEl, $('ev-glossary-list'));
  dataTable($('ev-finders-csv'), cols(FINDER_COLS), R.finders.map(finderRow(R)), { title: 'Show all methods of the final exam', file: 'evolution-methods' });
  dataTable($('ev-agents-csv'), AGENT_COLS, agentRows(R), { title: `Show the ${R.counts.finders} methods`, file: 'evolution-methods-agents' });
  dataTable($('ev-forgers-csv'), FORGER_COLS, forgerRows(R), { title: `Show the ${R.counts.forgers} misleading records`, file: 'evolution-misleading-records' });
  await Promise.all([embed($('ev-round-chart'), roundSpec(R)), embed($('ev-group-chart'), groupSpec(R)), embed($('ev-forgery-chart'), forgerySpec(R))]);
}
