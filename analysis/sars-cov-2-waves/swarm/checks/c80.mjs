// Check 80: best LOESS window (logwin, log scale) for true folds >= 1.5 and >= 2, C1 only, windows 84-280.
// Uses data.json (the data half of the bench), never gate.json.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { METHODS, waves } = await import(A + 'lib.mjs');
const { judge } = await import(A + '../sars-cov-2-waves/world.mjs');
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const WINS = [84, 112, 140, 168, 196, 224, 252, 280];
const FOLDS = [1.5, 2];
const series = worlds.flat().filter((s) => s.set === 'C1');
const t0 = Date.now();
const out = [];
for (const W of WINS) {
  const acc = Object.fromEntries(FOLDS.map((F) => [F, { cost: 0, n: 0, miss: 0, extra: 0, dcost: 0, dn: 0, dmiss: 0, df: 0, dn2: 0 }]));
  for (const s of series) {
    const x = [...s.x], y = [...s.y];
    const f = METHODS.logwin.fit(x, y, W, 0.003);
    if (f.length !== s.x.at(-1) - s.x[0] + 1) throw new Error('length mismatch');
    for (const F of FOLDS) {
      const found = waves(f, s.x[0], F);
      const R = judge(s, found, false), Q = judge(s, found, true), a = acc[F];
      a.cost += R.cost; a.n += R.n; a.miss += R.miss; a.extra += R.extra;
      a.dcost += Q.cost; a.dn += Q.n; a.dmiss += Q.miss; a.df += Q.deepFound; a.dn2 += Q.deepN;
    }
  }
  for (const F of FOLDS) {
    const a = acc[F];
    out.push({
      window: W, detectFold: F,
      scoreAtLeast1_5: +(a.cost / a.n).toFixed(2), n15: a.n, sens15: +(1 - a.miss / a.n).toFixed(3), extra: a.extra,
      scoreAtLeast2: +(a.dcost / a.dn).toFixed(2), n2: a.dn2, sens2: +(a.df / a.dn2).toFixed(3),
    });
  }
}
console.log(`C1 series: ${series.length}, worlds: ${worlds.length}`);
console.table(out);
const best = (key, F) => out.filter((o) => o.detectFold === F).reduce((b, o) => (o[key] < b[key] ? o : b));
for (const F of FOLDS) {
  console.log(`detect fold ${F}: best window for folds >=1.5 = ${best('scoreAtLeast1_5', F).window} (${best('scoreAtLeast1_5', F).scoreAtLeast1_5}), for folds >=2 = ${best('scoreAtLeast2', F).window} (${best('scoreAtLeast2', F).scoreAtLeast2})`);
}
console.log(`seconds: ${((Date.now() - t0) / 1000).toFixed(1)}`);
