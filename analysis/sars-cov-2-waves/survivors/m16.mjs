// Assignment 16: variance-adaptive penalty. Penalized spline on the log scale (as METHODS.shared, Student-t weights),
// with lambda = 10^K x (s / 0.6)^P, where s = the site's own noise SD from its successive differences (diffSd).
// K and P are shared by all sites. P = 2 with K = 4.556 reproduces METHODS.shared at log10 tau = -2.5.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const K = 4.556;      // log10 lambda at noise SD 0.6
const P = 2;          // exponent on the noise ratio
const KAPPA = 0.1;    // offset as a share of the 95th percentile, as in METHODS.shared
const FLOOR = 0.15;   // lowest noise SD used, as in METHODS.shared
const REF = 0.6;      // noise SD at which lambda = 10^K

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const s = Math.max(FLOOR, diffSd(x, z, (i) => y[i] > c) ?? 0.5);
  const lambda = 10 ** K * (s / REF) ** P;
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  // Student-t (4 df) reweighting, three rounds, as in robustWhittaker.
  let w = z.map(() => 1), r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(x, z, w, x0, m, lambda);
    w = z.map((v, i) => 5 / (4 + (v - r.f[x[i] - x0]) ** 2 / r.s2));
  }
  return Array.from(r.f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
