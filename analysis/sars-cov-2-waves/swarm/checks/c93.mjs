// Check 93: how many found waves match a true wave by chance? Found waves of each site are matched (42 d, as score.mjs)
// to (a) the site's own true waves, (b) the true waves of an unrelated site from another world (same time span only),
// (c) the own true waves shifted by +100 d, and (d) (b) at a 21 d cut-off. Methods: CURRENT, RETUNED, SPLINE.
import { readFileSync } from 'node:fs';
const A = '../../../wave-characteristics/';
const { METHODS, waves, match, covered } = await import(A + 'lib.mjs');
const worlds = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const M = [
  ['CURRENT', 2, (x, y) => METHODS.logwin.fit(x, y, 196, 0.003)],
  ['RETUNED', 1.5, (x, y) => METHODS.logwin.fit(x, y, 168, 0.03)],
  ['SPLINE', 1.75, (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1)],
];
const t0 = Date.now();
const acc = M.map(([name]) => ({ name, nF: 0, nT: 0, nU: 0, own: 0, unrel: 0, unrel21: 0, shift: 0, sets: {} }));
const inSpan = (x) => (p) => p >= x[0] && p <= x.at(-1);
const truthOf = (s) => s.truth.filter((w) => w.ok).map((w) => w.peak);
worlds.forEach((W, wi) => {
  const other = worlds[(wi + 1) % worlds.length];
  W.forEach((s, k) => {
    const x = s.x, y = s.y, ok = covered(x), inR = inSpan(x);
    const T = truthOf(s).filter(inR);
    const o = other[k % other.length];
    const U = truthOf(o).filter(inR);
    const S = truthOf(s).map((t) => t + 100).filter(inR);
    M.forEach(([, fold, fit], mi) => {
      const f = fit(x, y);
      if (f.length !== x.at(-1) - x[0] + 1) throw new Error('fit length');
      const F = waves(f, x[0], fold).filter((w) => ok(w.peak)).map((w) => w.peak);
      const a = acc[mi];
      const ownM = match(T, F, 42).length, unM = match(U, F, 42).length;
      a.nF += F.length; a.nT += T.length; a.nU += U.length;
      a.own += ownM; a.unrel += unM; a.unrel21 += match(U, F, 21).length; a.shift += match(S, F, 42).length;
      const st = (a.sets[s.set] ??= { nF: 0, own: 0, unrel: 0 });
      st.nF += F.length; st.own += ownM; st.unrel += unM;
    });
  });
});
const r = (v) => Number(v.toFixed(3));
const out = acc.map((a) => ({
  method: a.name,
  foundWaves: a.nF,
  trueWavesInSpan: a.nT,
  unrelatedTrueWavesInSpan: a.nU,
  precisionOwn: r(a.own / a.nF),
  chanceUnrelated42: r(a.unrel / a.nF),
  chanceUnrelated21: r(a.unrel21 / a.nF),
  chanceShift100_42: r(a.shift / a.nF),
  recallOwn: r(a.own / a.nT),
  netOwnMinusChance42: r((a.own - a.unrel) / a.nF),
  bySet: Object.fromEntries(Object.entries(a.sets).map(([k, v]) => [k, { nF: v.nF, own: r(v.own / v.nF), unrel: r(v.unrel / v.nF) }])),
}));
console.log(JSON.stringify({ worlds: worlds.length, seconds: r((Date.now() - t0) / 1000), out }, null, 1));
