// Assignment 14: LOESS on log scale after subtracting a slow base level (running 10% quantile of the log series).
// Folds are then measured above the base: the output is the excess over the base, exp(smoothed residual) - 1, scaled.
import { loessPredict, median, quantile } from '../../loess-span/lib.mjs';
import { offset } from '../../wave-characteristics/lib.mjs';

const KAPPA = 0.003;      // same offset as the current method
const BASE_HALF = 240; // running quantile: samples within +-120 days, at least 8 samples
const BASE_Q = 0.1;   // low quantile taken as the base level
const BASE_WIN = 3000; // LOESS window that smooths the base
const WIN = 168;       // LOESS window on the base-subtracted log series

export function fit(x, y) {
  const c = offset(y, KAPPA);
  const z = y.map((v) => Math.log(v + c));
  const x0 = x[0], m = x[x.length - 1] - x0 + 1;
  const g = Array.from({ length: m }, (_, i) => x0 + i);

  // Running low quantile of the log series, widened until it holds at least 8 samples.
  const q = g.map((t) => {
    let d = BASE_HALF, sel = [];
    for (;;) {
      sel = [];
      for (let i = 0; i < x.length; i++) if (Math.abs(x[i] - t) <= d) sel.push(z[i]);
      if (sel.length >= 8 || d > 1e6) break;
      d += 30;
    }
    return quantile(sel, BASE_Q);
  });
  const base = loessPredict(g, q, g, { window: BASE_WIN, clamp: false }).fit;

  // Base-subtracted log series, smoothed by LOESS.
  const r = z.map((v, i) => v - base[x[i] - x0]);
  const s = loessPredict(x, r, g, { window: WIN, clamp: false }).fit;

  // Excess above the base on the level scale, in units of the base level.
  const scale = Math.max(1e-9, Math.exp(median(Array.from(base))) - c);
  return Float64Array.from(s, (v) => (Number.isFinite(v) ? scale * Math.max(0, Math.exp(v) - 1) : 0));
}
