// Evolution tournament: the only tool the agents were given. It scores their functions on the practice series, stores every
// attempt in entries/<agent>/ and counts them. Usage: node analysis/evolution/tool.mjs <agent, e.g. T017> <command>
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { AGENTS, parentsOf } from './brief.mjs';
import { HERE, ARENA, REML, build, run, summary, ratio, read, waves, waveList, H, copyOf, mean } from './arena.mjs';
import { forge, STREAM } from './forge.mjs';

const LIMIT = 25, SLOW = 150, f1 = (v, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : '-'), pc = (v) => f1(100 * v, 0);
const [id, cmd = 'help', ...args] = process.argv.slice(2), me = AGENTS.find((a) => a.id === id);
if (!me) { console.log('Unknown agent.'); process.exit(1); }
const DIR = join(HERE, 'entries', id), TRAIN = join(ARENA, 'train.json'), file = (n) => join(DIR, `try-${String(n).padStart(2, '0')}.js`);
mkdirSync(DIR, { recursive: true });
const tried = () => readdirSync(DIR).filter((f) => /^try-\d+\.js$/.test(f)).length, stdin = () => readFileSync(0, 'utf8').replace(/^\uFEFF/, ''), codeOf = (n) => { if (!existsSync(file(n))) throw new Error(`There is no attempt ${n}.`); return readFileSync(file(n), 'utf8'); };
const other = (n) => (/^T\d{3}$/.test(n) ? read(`entries/${n}/final.json`).code : null);

const FINDER = `INTERFACE
Write one JavaScript function (no libraries), at most 16,000 characters:
  (x, y, near, H) => ...
  x      day numbers of the samples, ascending, uneven gaps (1-7 days, sometimes weeks)
  y      measured values, 0 or higher; multiplicative noise (often +-60% or more), partly shared by samples of the same 2 weeks, some outliers and detection limits
  near   { peers: [{ x, y }, ...], slopes }: up to 8 neighbouring sites in their own units; the list is EMPTY for most series, so the finder must work without it
  return a list of waves [{ peak: day }, ...] or of days, or a curve with one value per day from x[0] to the last x (its 2-fold peaks are then used)
A true wave is a peak of the true level that rises and falls at least 2-fold. Same input must give the same output: no Math.random or Date; use H.rng(seed) and H.gauss(rng). Nothing is kept between series. At most ${SLOW} ms per series on average.
H: waves(curve, firstDay, fold, minShareOfMaximum) -> [{ peak, on50, off50, height }], daily(a, b), median, quantile(list, p), rng(seed), gauss(rng), diffSd(x, z) (noise SD from near differences),
   offset(y, share) (constant to add before the logarithm), loess(x, z, at, { window | span, degree, clamp: false }).fit, whittaker(x, z, weights, firstDay, days, lambda).f (penalized spline, daily),
   remlFit(x, z, firstDay, days, minLambda).f, spline3(x, y) (the method to beat, as a daily curve; H.waves(H.spline3(x, y), x[0], 2) gives its waves)${me.round > 1 ? `
   and the Bayesian models of an earlier study: grow(x, y, { days, corr, slopes, weight }) and spline(x, y, { centre, spread }) -> { x0, draws: 100 daily curves }, peaksOf({ x0, draws }, fold), agree(peaks, p, days) -> [{ peak, p, lo, hi }]` : ''}

SCORE (lower is better)
Error = days per true wave: difference in peak date of each matched wave (within 42 d), plus 21 for each missed and each false wave. Reporting nothing scores 21.
Three groups count equally: ordinary (waves 90-210 d apart), close (70-100 d apart), regional (waves mostly shared with the neighbours in near, each site with its own small delay).
Waves within 28 d of the ends of a record or near gaps over 21 d are not scored.

COMMANDS
  try                 score a function on the practice series (counts as an attempt, at most ${LIMIT}). PowerShell:
      @'
      (x, y, near, H) => { const c = H.spline3(x, y); return H.waves(c, x[0], 1.8); }
      '@ | node analysis/evolution/tool.mjs ${id} try
  compare <a> <b>     ratio of the errors of two attempts with a 95% interval (0 = the method to beat${me.round > 1 ? '; parents by name, e.g. T012' : ''})
  worst <attempt>     the three series where an attempt loses most against the method to beat, drawn as text
  code <attempt>      print a stored attempt${me.round > 1 ? `
  parents             code and results of your two parents (free)` : ''}
  submit <attempt>    hand in an attempt, with your answers as JSON on one line:
      @'
      {"name":"short name of the finder","how":"how it works, at most 45 words","helped":"yes|partly|no, did ${me.round > 1 ? 'combining or altering the parents' : 'the starting idea'} help","switch":"yes|tie|no, is your finder worth switching to from the method to beat","limit":"noise|sampling|overlap|definition|method, what limits accuracy most","neighbours":"yes|conditions|no, should neighbouring sites inform the waves of a site","close":"yes|some|no, can waves less than 100 days apart be counted","confidence":0-100,"why":"your main argument for this finder, at most 45 words, with numbers","against":"the strongest argument against it, at most 40 words","unusual":"something you found that most analysts would miss or dispute, at most 40 words, with numbers"}
      '@ | node analysis/evolution/tool.mjs ${id} submit 7`;
const FORGER = `INTERFACE
Write one JavaScript function (no libraries), at most 16,000 characters. It is called once per record and must give a different record each time, using only the random numbers of r:
  (r, days, H) => ({ level, distort, neighbours })
  r           r() gives a random number from 0 to 1; H.gauss(r) a normal one
  days        length of the record; t below runs from 0 to days
  level       (t) => true level of virus on day t, above 0, any unit. A true wave is a peak of this level that rises and falls at least 2-fold.
  distort     optional, (t) => factor by which measurements are wrong without any change in infections (rain, snowmelt, a new laboratory method, a holiday crowd); 1 = correct
  neighbours  optional, up to 4 functions like level: the true levels at neighbouring sites, which finders may look at
The tool then takes samples on the dates of real sites and adds their real noise. You do not add noise yourself.
Example:
  (r, days, H) => { const w = []; for (let c = 40 * r(); c < days + 60; c += 80 + 60 * r()) w.push([c, Math.exp(0.4 * H.gauss(r))]); return { level: (t) => 0.2 + w.reduce((s, [c, h]) => s + h * Math.exp(-Math.abs(t - c) / 18), 0) }; }

GOAL
The highest error of the target (days per true wave: error in the date of each wave found, plus 21 for each missed and each false wave), while every realism check says ok. The error the target makes on ordinary waves is shown beside it. A generator that fails a check is not used. All that pass are used, so a plausible story is worth more than the last tenth of error.

COMMANDS
  try                 make 40 records, run the checks and the target (counts as an attempt, at most ${LIMIT}). PowerShell:
      @'
      (r, days, H) => ({ level: (t) => 1.2 + Math.sin(t / 15) })
      '@ | node analysis/evolution/tool.mjs ${id} try
  show <attempt>      draw two records of an attempt as text, with true and reported waves
  target              the target's code (free)
  code <attempt>      print a stored attempt
  submit <attempt>    hand in an attempt that passed all checks, with your answers as JSON on one line:
      @'
      {"name":"short name of the trick","how":"what the records do, at most 45 words","story":"what would cause this in a real sewer or population, at most 35 words","kind":"false|missed|dates, what the target mostly gets wrong","trust":"yes|conditions|no, can automatic wave counts be used without a human check","defence":"what a wave finder would need to resist this, at most 35 words","confidence":0-100,"why":"why the target fails here, at most 45 words, with numbers","against":"the strongest argument that this test is unfair, at most 40 words","unusual":"something you found that most analysts would miss or dispute, at most 40 words, with numbers"}
      '@ | node analysis/evolution/tool.mjs ${id} submit 7`;

const row = (s, r) => ({ error: f1(s.error, 2), 'ratio to method to beat (95%)': r ? `${f1(r.est, 3)} (${f1(r.ci[0], 2)}-${f1(r.ci[1], 2)})` : '1', ordinary: f1(s.ordinary), close: f1(s.close), regional: f1(s.regional), 'waves found %': pc(s.sens), 'reported waves that are real %': pc(s.ppv), 'peak date error d': `${f1(s.bias)} +- ${f1(s.sd)}`, 'ms per series': f1(s.ms, 0) });
async function rows(list) { // scores on the practice series are kept beside the code
  const out = [], miss = [];
  for (const n of list) { const f = n === '0' ? 'arena/reml-train.json' : /^T/.test(n) ? `entries/${n}/train.json` : `entries/${id}/try-${String(n).padStart(2, '0')}.json`, v = read(f); if (v) out.push([n, v]); else miss.push([n, f]); }
  if (miss.length) { const R = await run(TRAIN, miss.map(([n]) => (n === '0' ? { id: n, name: REML } : { id: n, code: other(n) ?? codeOf(n) }))); for (const [n, f] of miss) { const v = R.filter((r) => r.job === n).sort((a, b) => a.i - b.i); writeFileSync(join(HERE, f), JSON.stringify(v)); out.push([n, v]); } }
  return Object.fromEntries(out);
}
function draw(o, marks) { // one line per 8 days
  const lo = Math.log(Math.min(...o.y.filter((v) => v > 0))), hi = Math.log(Math.max(...o.y)), out = [];
  for (let d = o.x[0]; d <= Math.min(o.x.at(-1), o.x[0] + 800); d += 8) {
    const v = o.y.filter((_, i) => o.x[i] >= d && o.x[i] < d + 8), m = v.length ? Math.log(Math.max(H.median(v), 1e-12)) : null, hit = Object.entries(marks).map(([k, w]) => (w.some((p) => p >= d && p < d + 8) ? k : '')).filter(Boolean).join(' ');
    out.push(`${String(d - o.x[0]).padStart(5)} ${(m == null ? '' : `${' '.repeat(Math.max(0, Math.round((38 * (m - lo)) / (hi - lo || 1))))}*`).padEnd(42)}${hit}`);
  }
  return out.join('\n');
}
const target = () => (me.target === 'spline' ? { name: REML } : { code: read('rounds/champion.json').code });
async function forgeOne(code) {
  const [F] = await forge([{ code, stream: STREAM.forge, salt: Number(id.slice(1)), n: 40 }]), f = join(DIR, 'last.json');
  writeFileSync(f, JSON.stringify(F.series));
  const t = target(), R = await run(f, [{ id: 'target', ...t, keep: true }], { children: 2 });
  return { F, R };
}

// At most SLOTS agents score at the same time, two processes each, so that the computer stays usable.
const SLOTS = 6, LOCKS = join(HERE, 'entries', '.slots');
async function slot() {
  mkdirSync(LOCKS, { recursive: true });
  for (const end = Date.now() + 100e3; Date.now() < end; await new Promise((ok) => setTimeout(ok, 300 + 500 * Math.random()))) for (let k = 0; k < SLOTS; k++) {
    const d = join(LOCKS, String(k));
    try { mkdirSync(d); process.on('exit', () => rmSync(d, { recursive: true, force: true })); return; } catch { /* taken */ }
    try { if (Date.now() - statSync(d).mtimeMs > 330e3) rmSync(d, { recursive: true, force: true }); } catch { /* released */ }
  }
  throw new Error('The computer is busy. Run the same command again; this was not counted.');
}
async function main() {
  if (['try', 'show', 'compare', 'parents'].includes(cmd)) await slot();
  if (cmd === 'help') return console.log(me.task === 'forger' ? FORGER : FINDER);
  if (cmd === 'target' && me.task === 'forger') return console.log(me.target === 'spline' ? '(x, y, near, H) => H.waves(H.spline3(x, y), x[0], 2)   // spline3: penalized spline on the log scale, stiffness estimated from the record' : target().code);
  if (cmd === 'parents' && me.round > 1) {
    const p = parentsOf(me);
    for (const [q, n] of [['A', p.a], ['B', p.b]]) { const e = read(`entries/${n}/final.json`); console.log(`===== Parent ${q}: ${n}, "${e.answer.name}". ${e.answer.how}\nError ratio to the method to beat on unseen series: ${p.ratio[n]}. Argument for: ${e.answer.why} Against: ${e.answer.against}\n${e.code}\n`); }
    return console.table(Object.fromEntries(Object.entries(await rows(['0', p.a, p.b])).map(([k, v]) => [k, row(summary(v))])));
  }
  if (cmd === 'code') return console.log(codeOf(args[0]));
  if (existsSync(join(DIR, 'final.json')) && cmd === 'try') return console.log('You have already submitted. Finish with the line that submit printed.');
  if (cmd === 'try') {
    const n = tried() + 1;
    if (n > LIMIT) return console.log(`The limit of ${LIMIT} attempts is reached. Submit your best one now.`);
    const code = stdin();
    build(code)();
    writeFileSync(file(n), code);
    console.log(`Attempt ${n} of ${LIMIT}`);
    if (me.task === 'forger') {
      const { F, R } = await forgeOne(code), n0 = R.reduce((a, r) => a + r.n, 0), c = R.reduce((a, r) => a + r.cost, 0), miss = R.reduce((a, r) => a + r.miss, 0), extra = R.reduce((a, r) => a + r.extra, 0), t = target(), base = summary(t.name ? (await rows(['0']))['0'] : read('rounds/champion.json').train);
      writeFileSync(join(DIR, `try-${String(n).padStart(2, '0')}.json`), JSON.stringify({ ok: F.ok, error: c / n0, checks: F.checks }));
      for (const [what, v, ok] of F.checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}: ${v}`);
      return console.log(`Target on your records: error ${f1(c / n0)} d (${n0} true waves; ${pc((n0 - miss) / n0)}% found, ${extra} false). On ordinary waves its error is ${f1(base.ordinary)} d.${F.ok ? '' : ' NOT USABLE YET: a check failed.'}`);
    }
    const R = await rows(['0', String(n)]), s = summary(R[n]);
    console.table({ 'method to beat': row(summary(R[0])), [`attempt ${n}`]: row(s, ratio(R[n], R[0])) });
    if (s.failed) console.log(`The function failed on ${s.failed} of ${R[n].length} series (counted as no waves): ${s.note}`);
    if (s.ms > SLOW) console.log(`TOO SLOW: ${f1(s.ms, 0)} ms per series; ${SLOW} are allowed.`);
    return undefined;
  }
  if (cmd === 'compare') { const R = await rows(args.slice(0, 2)), r = ratio(R[args[0]], R[args[1]], { n: 1000 }); return console.log(`error ${f1(summary(R[args[0]]).error, 2)} against ${f1(summary(R[args[1]]).error, 2)}; ratio ${f1(r.est, 3)}, 95% interval ${f1(r.ci[0], 2)} to ${f1(r.ci[1], 2)}. Practice series only.`); }
  if (cmd === 'worst') {
    const R = await rows(['0', args[0]]), L = JSON.parse(readFileSync(TRAIN, 'utf8')), F = build(other(args[0]) ?? codeOf(args[0]));
    const w = R[args[0]].map((r, i) => [r.cost - R[0][i].cost, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    for (const [d, i] of w) { const o = L[i]; let mine = []; try { mine = waveList(F()(...copyOf(o), H), o.x); } catch { /* none */ } console.log(`\n${{ O: 'ordinary', W: 'close', R: 'regional' }[o.set[0]]} series, ${o.x.length} samples, ${o.peers.length} neighbours: ${f1(d, 0)} d worse than the method to beat. One line per 8 days, further right = higher (log scale), first 800 days`); console.log(draw(o, { TRUE: o.truth.map((v) => v.peak), yours: mine.map((v) => v.peak), beat: waves(H.spline3(o.x, o.y), o.x[0], 2).map((v) => v.peak) })); }
    return undefined;
  }
  if (cmd === 'show' && me.task === 'forger') { const { F, R } = await forgeOne(codeOf(args[0])); for (const i of [0, 1]) console.log(`\nRecord ${i + 1}, one line per 8 days, further right = higher (log scale), first 800 days`), console.log(draw(F.series[i], { TRUE: F.series[i].truth.map((v) => v.peak), target: R.find((r) => r.i === i).found })); return undefined; }
  if (cmd === 'submit') {
    const n = Number(args[0]), code = codeOf(n), t = stdin().replace(/[\r\n]+/g, ' ').trim(), need = me.task === 'forger' ? ['name', 'how', 'story', 'kind', 'trust', 'defence', 'why', 'against', 'unusual'] : ['name', 'how', 'helped', 'switch', 'limit', 'neighbours', 'close', 'why', 'against', 'unusual'];
    let answer;
    try { answer = JSON.parse(t); } catch (e) { throw new Error(`The answers are not valid JSON (${e.message}). Avoid double quotes inside texts.`); }
    const gone = need.filter((k) => typeof answer[k] !== 'string' || !answer[k].trim());
    if (gone.length) throw new Error(`Missing in the answers: ${gone.join(', ')}.`);
    const OK = { helped: 'yes|partly|no', switch: 'yes|tie|no', limit: 'noise|sampling|overlap|definition|method', neighbours: 'yes|conditions|no', close: 'yes|some|no', kind: 'false|missed|dates', trust: 'yes|conditions|no' };
    for (const [k, v] of Object.entries(OK)) if (need.includes(k) && !v.split('|').includes(answer[k])) throw new Error(`"${k}" must be one of ${v}.`);
    const v = read(`entries/${id}/try-${String(n).padStart(2, '0')}.json`);
    if (!v) throw new Error(`Attempt ${n} has no result.`);
    if (me.task === 'forger' && !v.ok) throw new Error(`Attempt ${n} failed a realism check, so it cannot be used.`);
    if (me.task !== 'forger') { const s = summary(v); if (s.ms > 1.5 * SLOW) throw new Error(`Attempt ${n} is too slow.`); if (s.failed > v.length / 20) throw new Error(`Attempt ${n} fails on ${s.failed} series.`); }
    writeFileSync(join(DIR, 'final.json'), JSON.stringify({ id, attempt: n, attempts: tried(), at: new Date().toISOString(), practice: me.task === 'forger' ? v.error : summary(v).error, answer, code }, null, 1));
    if (me.task !== 'forger') writeFileSync(join(DIR, 'train.json'), JSON.stringify(v));
    return console.log(`${id} submitted attempt ${n}: ${answer.name}`);
  }
  return console.log(`Unknown command "${cmd}". Run help.`);
}
try { await main(); } catch (e) { console.log(`Error: ${e.message}`); }
export { mean };
