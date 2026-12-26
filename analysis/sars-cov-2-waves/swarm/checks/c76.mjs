// Check 76: share of true waves found by CURRENT, RETUNED and SPLINE, by true fold class (data part only).
// world.mjs is read as text, its relative imports made absolute, and its truth records given a fold field
// (prominence ratio of the true peak, same rule as lib.mjs waves()). Nothing in the project folder is written.
import { readFileSync } from 'node:fs';
const B = decodeURIComponent(new URL('../../../wave-characteristics/', import.meta.url).pathname.slice(1));
const { METHODS, waves, match } = await import('file:///' + B + 'lib.mjs');

globalThis.FOLD = (curve, x0, peak) => {
  const f = curve, p = peak - x0;
  let top = 0;
  for (const v of f) if (v > top) top = v;
  const eps = 0.01 * top;
  let lo = f[p], hi = f[p];
  for (let k = p - 1; k >= 0 && f[k] <= f[p]; k--) if (f[k] < lo) lo = f[k];
  for (let k = p + 1; k < f.length && f[k] <= f[p]; k++) if (f[k] < hi) hi = f[k];
  return (f[p] + eps) / (Math.max(lo, hi) + eps);
};

const base = 'file:///' + B + '../sars-cov-2-waves/';
let src = readFileSync(B + '../sars-cov-2-waves/world.mjs', 'utf8');
src = src.replace(/from '(\.[^']+)'/g, (m, spec) => `from '${new URL(spec, base).href}'`);
src = src.replace('import.meta.dirname', JSON.stringify(B + '../sars-cov-2-waves'));
const before = src;
src = src.replace('truth: core.map((w) => ({ peak: w.peak,', 'truth: core.map((w) => ({ fold: globalThis.FOLD(curve, x[0], w.peak), peak: w.peak,');
if (src === before) throw new Error('truth line not found');
const W = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));

const D = W.load();
const worlds = [];
for (const set of W.SETS) for (const rep of [0, 1]) worlds.push(W.world(D, 'data', set, rep, 31e6));

// Sanity: same truth waves as the stored data.json (same seed, same code).
const stored = JSON.parse(readFileSync(new URL('../data.json', import.meta.url)));
const count = (ws) => ws.map((w) => w.reduce((a, s) => a + s.truth.length, 0));
console.log('truth waves per world, regenerated:', count(worlds).join(' '), '| data.json:', count(stored).join(' '));

const cls = (f) => (f < 2 ? 'fold 1.5-2' : f <= 3 ? 'fold 2-3' : 'fold over 3');
const M = {
  CURRENT: { fit: (x, y) => METHODS.logwin.fit(x, y, 196, 0.003), fold: 2 },
  RETUNED: { fit: (x, y) => METHODS.logwin.fit(x, y, 168, 0.03), fold: 1.5 },
  SPLINE: { fit: (x, y) => METHODS.shared.fit(x, y, -2.5, 0.1), fold: 1.75 },
};
const n = {}, hit = {};
for (const name of Object.keys(M)) { n[name] = {}; hit[name] = {}; }
const t0 = Date.now();
for (const world of worlds) for (const s of world) {
  if (!s.truth.some((w) => w.ok)) continue;
  for (const name of Object.keys(M)) {
    const f = M[name].fit([...s.x], [...s.y]);
    const found = waves(f, s.x[0], M[name].fold);
    const pairs = match(s.truth.map((w) => w.peak), found.map((w) => w.peak), 42);
    const matched = new Set(pairs.map((p) => p[0]));
    s.truth.forEach((w, i) => {
      if (!w.ok) return;
      const c = cls(w.fold);
      n[name][c] = (n[name][c] || 0) + 1;
      hit[name][c] = (hit[name][c] || 0) + (matched.has(i) ? 1 : 0);
    });
  }
}
const order = ['fold 1.5-2', 'fold 2-3', 'fold over 3'];
const result = {};
for (const name of Object.keys(M)) {
  const tot = order.reduce((a, c) => a + (n[name][c] || 0), 0), th = order.reduce((a, c) => a + (hit[name][c] || 0), 0);
  result[name] = Object.fromEntries([...order.map((c) => [c, `${((100 * (hit[name][c] || 0)) / (n[name][c] || 1)).toFixed(1)}% (n=${n[name][c] || 0})`]), ['all', `${((100 * th) / tot).toFixed(1)}% (n=${tot})`]]);
}
console.log(JSON.stringify(result, null, 1));
console.log('seconds', ((Date.now() - t0) / 1000).toFixed(1));
