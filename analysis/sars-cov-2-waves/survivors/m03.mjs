// Assignment 03: LOESS on log scale, window 168 days, kappa 0.03, Huber robustness weights (soft down-weighting).
import { loessPredict, median } from '../../loess-span/lib.mjs';
import { offset } from '../../wave-characteristics/lib.mjs';

const WIN = 168, KAPPA = 0.03, HUBER_C = 2.5, ITERS = 3;
const daily = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const back = (z, c) => Array.from(z, (v) => Math.max(0, Math.exp(Math.min(v, 700)) - c));

export const fit = (x, y) => {
  const c = offset(y, KAPPA);
  const z = Array.from(y, (v) => Math.log(v + c));
  let rw = null;
  for (let it = 0; it < ITERS; it++) {
    const f = loessPredict(x, z, x, { window: WIN, rw, clamp: false }).fit;
    const res = z.map((v, i) => v - f[i]);
    const s = 1.4826 * median(res.map((r) => Math.abs(r)));
    if (!(s > 1e-9)) break;
    rw = res.map((r) => {
      const a = Math.abs(r) / s;
      return a <= HUBER_C ? 1 : HUBER_C / a;
    });
  }
  const grid = daily(x[0], x[x.length - 1]);
  const g = loessPredict(x, z, grid, { window: WIN, rw, clamp: false }).fit;
  return back(g, c);
};
