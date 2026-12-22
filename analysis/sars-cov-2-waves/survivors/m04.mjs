// Assignment 04: local linear Gaussian kernel on the log scale, with twicing (one bias-correction pass).
import { offset } from '../../wave-characteristics/lib.mjs';

const H = 21; // kernel SD in days (about a 84-day window at +-4 SD)
const KAPPA = 0.03; // offset as a share of the 95th percentile, as in the reference method
const CUT = 4; // weights beyond 4 SD are ignored

// Local linear estimate at day t from samples (xs, vs), Gaussian kernel with SD H.
function llAt(xs, vs, t) {
  let S0 = 0, S1 = 0, S2 = 0, T0 = 0, T1 = 0, near = 0, nd = Infinity;
  const r = CUT * H;
  for (let i = 0; i < xs.length; i++) {
    const d = xs[i] - t, ad = Math.abs(d);
    if (ad < nd) { nd = ad; near = vs[i]; }
    if (ad > r) continue;
    const w = Math.exp(-0.5 * (d / H) ** 2);
    S0 += w; S1 += w * d; S2 += w * d * d; T0 += w * vs[i]; T1 += w * d * vs[i];
  }
  if (!(S0 > 1e-300)) return near; // no sample within the cut-off: nearest sample
  const D = S0 * S2 - S1 * S1;
  if (D > 1e-9 * S0 * S2) return (S2 * T0 - S1 * T1) / D; // intercept of the weighted line at t
  return T0 / S0; // degenerate design: weighted mean
}

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  // Twicing: smooth the data, then smooth the residuals of that fit and add them back.
  const e = x.map((t, i) => z[i] - llAt(x, z, t));
  const n = x[x.length - 1] - x[0] + 1, out = new Array(n);
  for (let k = 0; k < n; k++) {
    const t = x[0] + k;
    const v = llAt(x, z, t) + llAt(x, e, t);
    out[k] = Math.max(0, Math.exp(Math.min(v, 700)) - c);
  }
  return out;
}
