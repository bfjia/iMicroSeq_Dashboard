// Assignment 22: twice-fitted spline. Fit the shared-penalty spline on log scale, drop samples whose log residual
// is far from the curve (robust MAD scale), then refit on the rest. First and last samples are always kept so the
// daily grid still runs from x[0] to x[last].
import { METHODS, offset } from '../../wave-characteristics/lib.mjs';

const TAU = -2.5, KAPPA = 0.03, K = 4;

const sharedFit = (x, y) => METHODS.shared.fit(x, y, TAU, KAPPA);

const median = (v) => {
  const s = [...v].sort((a, b) => a - b), n = s.length;
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2;
};

export function fit(x, y, peers) {
  const f1 = sharedFit(x, y);
  const c = offset(y, KAPPA), x0 = x[0];
  const r = x.map((t, i) => Math.log(y[i] + c) - Math.log(f1[t - x0] + c));
  const med = median(r);
  const sigma = 1.4826 * median(r.map((v) => Math.abs(v - med)));
  if (!(sigma > 1e-9)) return f1;
  const keep = x.map((_, i) => i === 0 || i === x.length - 1 || Math.abs(r[i] - med) <= K * sigma);
  if (keep.every(Boolean)) return f1;
  const xs = x.filter((_, i) => keep[i]), ys = y.filter((_, i) => keep[i]);
  return sharedFit(xs, ys);
}
