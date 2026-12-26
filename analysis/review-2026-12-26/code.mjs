// Compares the published code with the second implementation in own.mjs, on observed and simulated series.
// Usage: node analysis/review-2026-12-26/code.mjs
import { METHODS, waves, whittaker, offset, match, compare } from '../wave-characteristics/lib.mjs';
import { load, sims } from '../wave-panel/make.mjs';
import { loessLog, splineKalman, peakDays, gospa, random } from './own.mjs';

const D = load(), S = D.sites.filter((_, i) => i % 6 === 0), R = { loess: [], spline: [], lambda: [], peaks: [0, 0], cost: [0, 0, 0] };
const far = (a, b) => { let m = 0; for (let i = 0; i < a.length; i++) if (Number.isFinite(b[i])) m = Math.max(m, Math.abs(a[i] - b[i])); return m; };
for (const s of S) {
  const L = METHODS.logwin.fit(s.x, s.y, 196, 0.003);
  R.loess.push(far(L, loessLog(s.x, s.y, 196, 0.003)) / Math.max(...L));
  const c = offset(s.y, 0.02), z = s.y.map((v) => Math.log(v + c)), n = s.x.at(-1) - s.x[0] + 1, w = z.map(() => 1);
  for (const l of [3, 4.5]) R.spline.push(far(whittaker(s.x, z, w, s.x[0], n, 10 ** l).f, splineKalman(s.x, z, w, 10 ** l).f));
  // Penalty with the highest restricted likelihood on a fine grid, both ways.
  const G = Array.from({ length: 41 }, (_, i) => 1.5 + i * 0.125), arg = (f) => G.reduce((b, l) => { const v = f(l); return v < b[1] ? [l, v] : b; }, [0, Infinity])[0];
  R.lambda.push(Math.abs(arg((l) => whittaker(s.x, z, w, s.x[0], n, 10 ** l).reml) - arg((l) => splineKalman(s.x, z, w, 10 ** l).crit)));
  for (const f of [L, METHODS.reml.fit(s.x, s.y, 3, 0.02), METHODS.span.fit(s.x, s.y, 0.2)]) {
    for (const P of [1.5, 2, 3]) { R.peaks[0]++; if (waves(f, s.x[0], P).map((v) => v.peak).join() !== peakDays(f, s.x[0], P).join()) R.peaks[1]++; }
  }
  for (const o of sims(D, D.sites.indexOf(s), 2, 1)) {
    const F = waves(METHODS.logwin.fit(o.x, o.y, 196, 0.003), o.x[0], 2), a = compare(o.truth, F).cost, b = gospa(o.truth.map((v) => v.peak), F.map((v) => v.peak));
    R.cost[0]++;
    if (Math.abs(a - b) > 1e-9) R.cost[1]++;
  }
}
const r = random(3), list = () => Array.from({ length: Math.floor(r() * 7) }, () => Math.floor(r() * 400)).sort((a, b) => a - b);
for (let i = 0; i < 3000; i++) {
  const a = list(), b = list(), p = match(a, b), c = p.reduce((q, [i1, j]) => q + Math.abs(a[i1] - b[j]), 0) + 21 * (a.length + b.length - 2 * p.length);
  R.cost[2] = Math.max(R.cost[2], Math.abs(c - gospa(a, b)));
}
const top = (v) => Math.max(...v).toExponential(1);
console.log(`${S.length} observed series`);
console.log(`LOESS 196 d: largest difference, as a share of the highest point of the curve: ${top(R.loess)}`);
console.log(`Spline: largest difference on the log scale: ${top(R.spline)}`);
console.log(`Penalty chosen by REML: differs in ${R.lambda.filter((v) => v > 1e-9).length} series, by at most ${Math.max(...R.lambda)} (log10; grid step 0.125)`);
console.log(`Wave dates: ${R.peaks[1]} of ${R.peaks[0]} lists differ`);
console.log(`Score: ${R.cost[1]} of ${R.cost[0]} simulated series differ; 3,000 random lists: largest difference ${R.cost[2]}`);
