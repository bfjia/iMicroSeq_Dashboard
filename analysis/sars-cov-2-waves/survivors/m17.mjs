// Assignment 17: median (quantile, L1) smoothing spline on the log scale.
// Minimises sum |z - f| + lambda sum (second differences of f)^2 by iteratively reweighted least squares:
// each pass solves a weighted Whittaker smoother with weights 1 / |residual| (the standard IRLS form of L1 loss).
import { offset, whittaker, diffSd } from '../../wave-characteristics/lib.mjs';

const V = -2.25; // log10 tau; lambda = s / tau^2 (weighted form of the shared spline's s^2 / tau^2)
const KAPPA = 0.1; // offset as a share of the 95th percentile, as in the SPLINE reference
const ITER = 15; // IRLS passes
const DELTA = 2; // residuals below DELTA x noise SD get the weight of DELTA x noise SD (no infinite weights)

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const s = Math.max(0.15, diffSd(x, z, (i) => y[i] > c) ?? 0.5);
  const lam = s / 10 ** (2 * V);
  let w = new Array(x.length).fill(1);
  let r = whittaker(x, z, w, x0, m, lam);
  for (let k = 0; k < ITER; k++) {
    const f = r.f;
    w = x.map((t, i) => 1 / Math.max(Math.abs(z[i] - f[t - x0]), DELTA * s));
    r = whittaker(x, z, w, x0, m, lam);
  }
  return Array.from(r.f, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));
}
