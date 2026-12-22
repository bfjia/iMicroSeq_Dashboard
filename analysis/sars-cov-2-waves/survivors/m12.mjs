// Assignment 12: weekly geometric means, then a penalized spline on log scale with a shared penalty.
// Each 7-day bin is summarised by its mean log(y + c) (geometric mean) and its sample count. The bin means are
// fitted with a Whittaker smoother whose noise is the sample-level noise SD (the shared penalty of METHODS.shared),
// so a bin of n samples carries weight n. Student-t weights on the standardised bin residuals, 3 rounds.
import { whittaker, diffSd, offset } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.1, LOG_TAU = -2.5, BIN = 7, MIN_SD = 0.15;

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const s = Math.max(MIN_SD, diffSd(x, z, (i) => y[i] > c) ?? 0.5);
  const lambda = s * s / 10 ** (2 * LOG_TAU);

  // Weekly bins counted from the first sample: count, mean day, mean log value.
  const bins = new Map();
  x.forEach((t, i) => {
    const b = Math.floor((t - x0) / BIN);
    const e = bins.get(b) ?? { n: 0, sx: 0, sz: 0 };
    e.n++; e.sx += t; e.sz += z[i];
    bins.set(b, e);
  });
  const bx = [], bz = [], bn = [];
  for (const e of bins.values()) {
    bx.push(Math.round(e.sx / e.n));
    bz.push(e.sz / e.n);
    bn.push(e.n);
  }

  // Student-t (4 df) weights on residuals of bin means, whose SD is s / sqrt(n).
  let w = bn.slice(), r;
  for (let k = 0; k < 3; k++) {
    r = whittaker(bx, bz, w, x0, m, lambda);
    w = bn.map((n, i) => {
      const res = (bz[i] - r.f[bx[i] - x0]) * Math.sqrt(n) / s;
      return n * 5 / (4 + res * res);
    });
  }
  return Array.from(r.f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
