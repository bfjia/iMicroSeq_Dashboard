// Assignment 36: growth-rate rule. Single-site detector. The curve is the 168-day LOESS on the log scale (kappa 0.03).
// Growth rate = slope of the log curve over +-H days. A regime (up or down) switches only when the slope passes
// +-T (hysteresis); regimes shorter than M days are merged into their neighbours. A peak is the top of an up run,
// a trough the bottom of a down run. A peak is kept when both sides fall by at least FOLD.
import { METHODS, offset } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.1, WIN = 168, H = 21, T = 0.001, M = 7, FOLD = 1.5;

// index of the minimum (or maximum) of g over lo..hi
function arg(g, lo, hi, max) {
  let b = lo;
  for (let i = lo; i <= hi; i++) if (max ? g[i] > g[b] : g[i] < g[b]) b = i;
  return b;
}

export function detect(x, y) {
  const f = METHODS.shared.fit(x, y, -2.5, KAPPA), c = offset(y, KAPPA), x0 = x[0], n = f.length;
  const g = Float64Array.from(f, (v) => Math.log(v + c));

  // Regime labels with hysteresis on the daily growth rate.
  const lab = new Int8Array(n);
  let cur = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - H), b = Math.min(n - 1, i + H), s = (g[b] - g[a]) / (b - a);
    if (s > T) cur = 1;
    else if (s < -T) cur = -1;
    lab[i] = cur;
  }

  // Runs of equal label (leading unlabelled days dropped).
  const runs = [];
  for (let i = 0; i < n; i++) {
    if (lab[i] === 0) continue;
    const last = runs[runs.length - 1];
    if (last && last.l === lab[i]) last.b = i;
    else runs.push({ l: lab[i], a: i, b: i });
  }

  // Merge runs shorter than M days into their neighbours (labels alternate after each merge).
  let k;
  while (runs.length > 1 && (k = runs.findIndex((r) => r.b - r.a + 1 < M)) >= 0) {
    const lo = k === 0 ? 0 : k - 1, hi = k + 1 < runs.length ? k + 1 : k;
    const merged = { l: k === 0 ? runs[1].l : runs[lo].l, a: runs[lo].a, b: runs[hi].b };
    runs.splice(lo, hi - lo + 1, merged);
  }

  // Alternating extrema: top of each up run, bottom of each down run.
  const E = runs.map((r) => ({ i: arg(g, r.a, r.b, r.l > 0), peak: r.l > 0 }));
  const out = [];
  for (let j = 0; j < E.length; j++) {
    if (!E[j].peak) continue;
    const p = E[j].i;
    const tl = j > 0 ? E[j - 1].i : arg(g, 0, p, false);
    const tr = j + 1 < E.length ? E[j + 1].i : arg(g, p, n - 1, false);
    if (tl === p || tr === p) continue;
    const foldL = Math.exp(g[p] - g[tl]), foldR = Math.exp(g[p] - g[tr]);
    if (Math.min(foldL, foldR) < FOLD) continue;

    // 50% points on the linear scale, as in lib.mjs waves().
    const top = f[p];
    const lvL = (top + f[tl]) / 2;
    let i = p;
    while (i > tl && f[i] > lvL) i--;
    const on = x0 + i + (lvL - f[i]) / (f[i + 1] - f[i]);
    const lvR = (top + f[tr]) / 2;
    let q = p;
    while (q < tr && f[q] > lvR) q++;
    const off = x0 + (q - 1) + (f[q - 1] - lvR) / (f[q - 1] - f[q]);
    out.push({ peak: x0 + p, on50: on, off50: off });
  }
  return out;
}
