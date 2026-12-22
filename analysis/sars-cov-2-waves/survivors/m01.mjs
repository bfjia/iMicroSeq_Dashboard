// m01: penalized spline on log scale (lib METHODS.shared), finer tau/kappa, with density weights.
// Density weight of a sample = days it stands for (gap to neighbours / 2, at most 10), so sparse
// stretches do not pull the spline less than dense ones.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const TAU = -2.5;      // log10 of the penalty scale (shared process variance), scanned in runs
const KAPPA = 0.1;     // offset as a fraction of the 95th percentile
const DENS = false;     // density weights on or off

const median = (v) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const gapWeights = (x) => x.map((t, i) => Math.min(10, ((x[i + 1] ?? t + (t - x[i - 1])) - (x[i - 1] ?? t - (x[i + 1] - t))) / 2));

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const s = diffSd(x, z, (i) => y[i] > c) ?? 0.5;
  const lambda = Math.max(0.15, s) ** 2 / 10 ** (2 * TAU);
  const w0 = DENS ? gapWeights(x) : z.map(() => 1);
  const med0 = median(w0);
  let w = w0, r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(x, z, w, x0, m, lambda);
    const s2 = r.s2 / med0;
    w = z.map((v, i) => (5 / (4 + (v - r.f[x[i] - x0]) ** 2 / s2)) * w0[i]); // Student t, 4 df
  }
  return Array.from(r.f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}










