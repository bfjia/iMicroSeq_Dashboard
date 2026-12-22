// Check 82: false waves per year in noise-only series, by method and fold threshold.
// Series: x = real sampling dates taken from data.json (simulated worlds, x only), y = flat level 1 with the
// observation noise of the bench (sigma 0.6, AR(1) 14-day part, 3% outliers). Any wave found is false.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const A = '../../../wave-characteristics/';
const { METHODS, waves } = await import(A + 'lib.mjs');
const { observe } = await import(A + 'sim.mjs');
const { rng } = await import('../../../loess-span/lib.mjs');

const here = fileURLToPath(new URL('..', import.meta.url));
const worlds = JSON.parse(readFileSync(join(here, 'data.json'), 'utf8'));
const xs = worlds.flat().map((s) => s.x).filter((x) => x.length >= 60 && x.at(-1) - x[0] >= 365);
const r = rng(8202);
const pick = [];
for (let i = 0; i < 400 && xs.length; i++) pick.push(xs[Math.floor(r() * xs.length)]);

const M = {
  CURRENT: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003),
  RETUNED: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03),
  SPLINE: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1),
};
const FOLDS = [1.2, 1.35, 1.5, 1.75, 2, 2.5, 3];
const t0 = Date.now();
const found = Object.fromEntries(Object.keys(M).map((k) => [k, FOLDS.map(() => 0)]));
let years = 0, n = 0;
for (const x of pick) {
  const y = observe(x, () => 1, { sigma: 0.6, share: 0 }, r);
  years += (x.at(-1) - x[0]) / 365.25;
  n++;
  for (const [k, fit] of Object.entries(M)) {
    const f = fit([...x], [...y]);
    FOLDS.forEach((p, i) => { found[k][i] += waves(f, x[0], p).length; });
  }
}
const out = {};
for (const k of Object.keys(M)) out[k] = Object.fromEntries(FOLDS.map((p, i) => [p, { waves: found[k][i], perYear: Number((found[k][i] / years).toFixed(3)) }]));
console.log(JSON.stringify({ check: 82, series: n, years: Number(years.toFixed(1)), out, seconds: Number(((Date.now() - t0) / 1000).toFixed(1)) }));
