// m33: posterior-probability wave detector. Spline on log scale (shared-variance Whittaker, Student-t weights),
// posterior draws of the curve, waves found in each draw, and kept where enough draws agree.
import { whittaker, draw, diffSd, offset, waves } from '../../wave-characteristics/lib.mjs';

const TAU = -2.5;   // log10 tau, as METHODS.shared
const KAPPA = 0.1;  // offset for the log transform, as METHODS.shared
const FOLD = 1.6; // rise-and-fall rule applied to each draw
const N = 200;      // posterior draws
const PI = 0.9;// share of draws a wave must appear in
const TOL = 21;     // days: peaks closer than this (chained) are one wave
const SEED = 33;

// Seeded standard normal (mulberry32 + Box-Muller). State reset at each detect call.
let seed = SEED, spare = null;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const gauss = () => {
  if (spare !== null) { const g = spare; spare = null; return g; }
  let u = 0;
  while (u === 0) u = rnd();
  const v = rnd(), r = Math.sqrt(-2 * Math.log(u));
  spare = r * Math.sin(2 * Math.PI * v);
  return r * Math.cos(2 * Math.PI * v);
};

// Robust Whittaker fit: Student-t weights (4 df), 3 rounds, as robustWhittaker in lib.mjs with unit base weights.
function robustFit(x, z, x0, m, lambda) {
  let w = z.map(() => 1), r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(x, z, w, x0, m, lambda);
    w = x.map((t, i) => 5 / (4 + (z[i] - r.f[t - x0]) ** 2 / r.s2));
  }
  return r;
}

export function detect(x, y, peers) {
  seed = SEED; spare = null;
  const c = offset(y, KAPPA), z = y.map((v) => Math.log(v + c));
  const s = diffSd(x, z, (i) => y[i] > c) ?? 0.5;
  const lambda = Math.max(0.15, s) ** 2 / 10 ** (2 * TAU);
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const fit = robustFit(x, z, x0, m, lambda);
  const back = (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c);

  // Waves in each posterior draw of the curve (original scale, fold on that scale).
  const all = [];
  for (let d = 0; d < N; d++) {
    const g = Array.from(draw(fit, gauss), back);
    for (const w of waves(g, x0, FOLD)) all.push({ ...w, d });
  }

  // Cluster peaks across draws by date, then keep clusters present in enough draws.
  all.sort((a, b) => a.peak - b.peak);
  const clusters = [];
  for (const w of all) {
    const last = clusters[clusters.length - 1];
    if (last && w.peak - last.at(-1).peak <= TOL) last.push(w);
    else clusters.push([w]);
  }
  const med = (v) => { const s2 = [...v].sort((p, q) => p - q), k = s2.length; return k % 2 ? s2[(k - 1) / 2] : (s2[k / 2 - 1] + s2[k / 2]) / 2; };
  const out = [];
  for (const cl of clusters) {
    const share = new Set(cl.map((w) => w.d)).size / N;
    if (share >= PI) out.push({ peak: med(cl.map((w) => w.peak)), on50: med(cl.map((w) => w.on50)), off50: med(cl.map((w) => w.off50)) });
  }
  return out;
}
