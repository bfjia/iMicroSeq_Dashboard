// Check 81: best fold threshold per LOESS window (log scale, fixed window), data.json only.
// Same scoring as score.mjs: judge() per series, cost per set, mean over C1/C2/C3.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { METHODS, waves } = await import(A + 'lib.mjs');
const { judge, SETS, peersOf } = await import(A + '../sars-cov-2-waves/world.mjs');
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const WINDOWS = [112, 140, 168, 196];
const FOLDS = Array.from({ length: 20 }, (_, i) => Math.round((1.1 + 0.1 * i) * 100) / 100); // 1.1 .. 3.0
const t0 = Date.now();

// Fit once per window and series, then vary the fold.
const cells = {}; // window -> fold -> { sets: {C1:[cost,n],...}, miss, extra, n }
for (const W of WINDOWS) {
  const perFold = Object.fromEntries(FOLDS.map((f) => [f, { sets: Object.fromEntries(SETS.map((s) => [s, [0, 0]])), miss: 0, extra: 0, n: 0 }]));
  for (const world of worlds) for (const s of world) {
    const x = [...s.x], y = [...s.y], peers = peersOf(world, s);
    const f = METHODS.logwin.fit(x, y, W, 0.03);
    for (const fold of FOLDS) {
      const found = waves(f, s.x[0], fold);
      const R = judge(s, found), a = perFold[fold];
      a.sets[s.set][0] += R.cost; a.sets[s.set][1] += R.n;
      a.miss += R.miss; a.extra += R.extra; a.n += R.n;
    }
  }
  cells[W] = perFold;
  console.error(`window ${W} done at ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

const score = (a) => SETS.reduce((p, s) => p + a.sets[s][0] / a.sets[s][1], 0) / SETS.length;
const r2 = (v) => Math.round(v * 100) / 100;
const table = [];
for (const W of WINDOWS) {
  let best = null;
  for (const fold of FOLDS) {
    const a = cells[W][fold], sc = score(a);
    table.push({ window: W, fold, score: r2(sc), n: a.n, missShare: r2(a.miss / a.n), extra: a.extra });
    if (!best || sc < best.score) best = { fold, score: sc };
  }
  console.log(`window ${W}: best fold ${best.fold} score ${r2(best.score)}`);
}
const overall = table.reduce((b, r) => (r.score < b.score ? r : b));
console.log(JSON.stringify({ n: cells[168][1.1].n, bestOverall: overall, foldsTable: table.filter((r) => [1.1, 1.5, 2, 2.5, 3].includes(r.fold)), seconds: r2((Date.now() - t0) / 1000) }));
